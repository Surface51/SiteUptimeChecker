import type { NotificationType } from '#shared/types'
import { insertNotification, listSites } from '../db'
import { claimAlert as claimAlertShared } from '../alertState'
import { rangeParams, serverIdsClause, resolveLogServers, type LogScope } from './apiHelpers'
import { queryLogs } from './logDb'
import { secretPathWhereClause } from './security'

// How long a given alert stays quiet after firing. An ongoing incident produces the same signal
// on every ingest run; without this the notification bell would fill up with duplicates of one
// problem rather than telling the operator about distinct ones.
const COOLDOWN_HOURS = 6

// The recent window an alert judges, and the baseline it is compared against.
const WINDOW_HOURS = 1
const BASELINE_HOURS = 6

// Floors that stop a quiet site from alerting on statistical noise: two errors where there was
// previously one is a 100% jump and means nothing.
const MIN_5XX = 20
const MIN_FATALS = 10
const SPIKE_FACTOR = 3

// An exposed file is a standing condition rather than an event: once a week is enough to keep
// it on the radar until fixed. Tiny bodies ("OK", an empty JSON object) are a stub, not a leak.
const EXPOSED_COOLDOWN_HOURS = 24 * 7
const MIN_EXPOSED_BYTES = 64

/** True when this alert hasn't fired within the cooldown, recording the firing if so. */
function claimAlert(siteId: number, type: NotificationType, fingerprint = '', cooldownHours = COOLDOWN_HOURS): boolean {
  return claimAlertShared(siteId, type, fingerprint, cooldownHours)
}

function scopeFor(serverIds: number[], hoursAgo: number, untilHoursAgo = 0): LogScope {
  const now = Date.now()
  return {
    serverIds,
    from: new Date(now - hoursAgo * 3_600_000),
    to: new Date(now - untilHoursAgo * 3_600_000),
  }
}

async function countRows(scope: LogScope, table: string, timeColumn: string, extra = ''): Promise<number> {
  const rows = await queryLogs(
    `SELECT count(*) AS n FROM ${table}
     WHERE server_id IN ${serverIdsClause(scope.serverIds)}
       AND ${timeColumn} BETWEEN $from AND $to ${extra}`,
    rangeParams(scope),
  )
  return Number(rows[0]?.n ?? 0)
}

/**
 * Compares the last hour against the preceding six. Returns the recent count when it both clears
 * the floor and stands well above the hourly baseline, otherwise null.
 */
function spike(recent: number, baseline: number, floor: number): number | null {
  if (recent < floor) return null
  const baselineHourly = baseline / BASELINE_HOURS
  // A site with no prior errors at all should still alert once it crosses the floor.
  if (baselineHourly === 0 || recent >= baselineHourly * SPIKE_FACTOR) return recent
  return null
}

async function checkSite(siteId: number, slug: string, label: string): Promise<void> {
  const { serverIds } = await resolveLogServers(slug)
  if (serverIds.length === 0) return

  const recent = scopeFor(serverIds, WINDOW_HOURS)
  const baseline = scopeFor(serverIds, WINDOW_HOURS + BASELINE_HOURS, WINDOW_HOURS)

  const window = { from: recent.from.toISOString(), to: recent.to.toISOString() }

  // 5xx spike
  const recent5xx = await countRows(recent, 'access_log', 'ts', 'AND status >= 500')
  const baseline5xx = await countRows(baseline, 'access_log', 'ts', 'AND status >= 500')
  const spiked = spike(recent5xx, baseline5xx, MIN_5XX)
  if (spiked !== null && claimAlert(siteId, 'log_5xx_spike')) {
    insertNotification({
      siteId,
      type: 'log_5xx_spike',
      message: `${label} served ${spiked.toLocaleString()} 5xx responses in the last hour (${Math.round(baseline5xx / BASELINE_HOURS)}/hr before).`,
      context: {
        kind: 'log_spike',
        logSlug: slug,
        metric: '5xx',
        count: spiked,
        baselinePerHour: Math.round(baseline5xx / BASELINE_HOURS),
        window,
      },
    })
  }

  // PHP fatals
  const fatalFilter = `AND (error_type ILIKE '%fatal%' OR error_type ILIKE '%parse%')`
  const recentFatals = await countRows(recent, 'php_error', 'ts', fatalFilter)
  const baselineFatals = await countRows(baseline, 'php_error', 'ts', fatalFilter)
  const fatalSpike = spike(recentFatals, baselineFatals, MIN_FATALS)
  if (fatalSpike !== null && claimAlert(siteId, 'log_php_fatal')) {
    insertNotification({
      siteId,
      type: 'log_php_fatal',
      message: `${label} logged ${fatalSpike.toLocaleString()} PHP fatal errors in the last hour.`,
      context: {
        kind: 'log_spike',
        logSlug: slug,
        metric: 'php_fatal',
        count: fatalSpike,
        baselinePerHour: Math.round(baselineFatals / BASELINE_HOURS),
        window,
      },
    })
  }

  // Exposed files: a secret-looking path (.env, .git/, keys…) answered with a real 2xx body.
  // This replaced an alert on 404 bursts per address, which fired on internet background noise
  // (every site is probed all day, and a 404 means the probe failed) plus Outlook autodiscover,
  // crawlers and localhost — none of it actionable. Probing still shows on the Security log page.
  //
  // Catch-all routes (an SPA or framework returning the same page for any URL) would otherwise
  // trip this on every probe, so a response size seen across several distinct secret paths is
  // treated as that fallback page and ignored. Keyed by path, so each exposed file is reported
  // once and re-reported only while it stays exposed past the cooldown.
  const exposed = await queryLogs(
    `WITH hits AS (
       SELECT regexp_replace(path, '\\?.*', '') AS p, bytes, client_ip
       FROM access_log
       WHERE server_id IN ${serverIdsClause(serverIds)} AND ts BETWEEN $from AND $to
         AND status BETWEEN 200 AND 299 AND bytes >= ${MIN_EXPOSED_BYTES} AND ${secretPathWhereClause()}
     ),
     fallback AS (SELECT bytes FROM hits GROUP BY bytes HAVING count(DISTINCT p) >= 3)
     SELECT p AS path, count(*) AS hits, max(bytes) AS bytes, count(DISTINCT client_ip) AS ips,
            mode(client_ip) AS top_ip
     FROM hits
     WHERE bytes NOT IN (SELECT bytes FROM fallback)
     GROUP BY p
     ORDER BY hits DESC
     LIMIT 3`,
    rangeParams(recent),
  )

  for (const row of exposed) {
    const path = String(row.path)
    if (!claimAlert(siteId, 'log_threat_ip', path, EXPOSED_COOLDOWN_HOURS)) continue
    const hits = Number(row.hits)
    const ips = Number(row.ips)
    const bytes = Number(row.bytes)
    insertNotification({
      siteId,
      type: 'log_threat_ip',
      message: `${label} served ${path} (${bytes.toLocaleString()} bytes) to ${ips.toLocaleString()} address${ips === 1 ? '' : 'es'} in the last hour. It may be exposing secrets.`,
      context: { kind: 'threat_ip', logSlug: slug, ip: String(row.top_ip), hits, path, bytes, window },
    })
  }
}

/**
 * Turns freshly-ingested log rows into notifications, so log signals reach the same bell and
 * toasts as uptime events. Called at the end of every ingest run.
 *
 * Deliberately never throws into its caller: an alerting problem must not fail an ingest that
 * has already written its rows.
 */
export async function runLogAlerts(): Promise<void> {
  try {
    const linked = listSites().filter((site) => site.enabled && site.logSlug)

    for (const site of linked) {
      const label = site.name || site.url
      try {
        await checkSite(site.id, site.logSlug!, label)
      } catch (err) {
        console.error(`[logs] alert check failed for site ${site.id}:`, err)
      }
    }
  } catch (err) {
    console.error('[logs] alert pass failed:', err)
  }
}
