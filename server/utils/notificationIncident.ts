import { structuredPatch } from 'diff'
import type { ContentEvidence, NotificationContext, NotificationRow } from '#shared/types'
import { summariseContentChange } from './checks/contentDiff'
import { getContentSeries, getContentSnapshot, listNotifications } from './db'
import { contentScreenshotInfo } from './contentScreenshots'
import { rangeParams, resolveLogServers, sanitizeLogRows, serverIdsClause, type LogScope } from './logs/apiHelpers'
import { queryLogs } from './logs/logDb'
import { incidentContext } from './logs/queries/incidentContext'
import { ipProfile } from './logs/queries/security'
import { SUSPICIOUS_PATH_PATTERNS } from './logs/security'

// How far either side of the alert's own window to widen the log query — the same convention
// server/utils/logs/queries/incidentContext.ts uses, so a burst that started just before the
// window closed (or is still tailing off after) still shows up in the chart.
const PAD_MINUTES = 15

/** Evidence gathered for one notification's incident view. `null` fields mean "not applicable
 * to this context kind" rather than "failed to load" — see `unavailable` for that. */
export interface NotificationIncident {
  notification: NotificationRow
  unavailable: string | null
  ipEvidence: {
    profile: Record<string, unknown> | null
    recentRequests: Record<string, unknown>[]
    topPaths: (Record<string, unknown> & { suspicious: boolean })[]
    requestsPerMinute: { bucket: string; status: string; count: number }[]
  } | null
  logContext: Awaited<ReturnType<typeof incidentContext>> | null
  contentEvidence: ContentEvidence | null
}

// Chart window around a content alert, and the most diff lines sent to the page.
const CONTENT_SERIES_BEFORE_HOURS = 48
const CONTENT_SERIES_AFTER_HOURS = 24
const MAX_DIFF_LINES = 2000
// How long the page keeps saying "capturing" for a missing "after" screenshot.
const SCREENSHOT_PENDING_MS = 3 * 60_000

function paddedScope(serverIds: number[], window: { from: string; to: string }): LogScope {
  const from = new Date(new Date(window.from).getTime() - PAD_MINUTES * 60_000)
  const to = new Date(new Date(window.to).getTime() + PAD_MINUTES * 60_000)
  return { serverIds, from, to }
}

function isSuspiciousPath(path: unknown): boolean {
  const value = String(path ?? '')
  return SUSPICIOUS_PATH_PATTERNS.some((p) => value.toLowerCase().includes(p.toLowerCase()))
}

async function requestsPerMinuteForIp(scope: LogScope, ip: string) {
  const rows = await queryLogs(
    `SELECT time_bucket(INTERVAL '1 minute', ts) AS bucket,
            CASE WHEN status >= 400 THEN 'error' ELSE 'ok' END AS status,
            count(*) AS count
     FROM access_log
     WHERE server_id IN ${serverIdsClause(scope.serverIds)} AND client_ip = $ip AND ts BETWEEN $from AND $to
     GROUP BY 1, 2
     ORDER BY 1`,
    { ...rangeParams(scope), ip },
  )
  return sanitizeLogRows(rows) as { bucket: string; status: string; count: number }[]
}

async function threatIpEvidence(
  context: Extract<NotificationContext, { kind: 'threat_ip' }>,
): Promise<Pick<NotificationIncident, 'ipEvidence' | 'unavailable'>> {
  try {
    const { serverIds } = await resolveLogServers(context.logSlug)
    if (serverIds.length === 0) {
      return { ipEvidence: null, unavailable: 'No log servers are linked to this site anymore.' }
    }
    const scope = paddedScope(serverIds, context.window)
    const [profile, requestsPerMinute] = await Promise.all([
      ipProfile(scope, context.ip),
      requestsPerMinuteForIp(scope, context.ip),
    ])

    return {
      ipEvidence: {
        profile: profile.profile,
        recentRequests: profile.recentRequests,
        topPaths: profile.topPaths.map((row) => ({ ...row, suspicious: isSuspiciousPath(row.path_pattern) })),
        requestsPerMinute,
      },
      unavailable: null,
    }
  } catch (err) {
    console.error('[notifications] threat_ip incident query failed:', err)
    return { ipEvidence: null, unavailable: 'Log data for this incident could not be loaded.' }
  }
}

async function logSpikeContext(
  logSlug: string,
  window: { from: string; to: string },
): Promise<Pick<NotificationIncident, 'logContext' | 'unavailable'>> {
  try {
    const { serverIds } = await resolveLogServers(logSlug)
    if (serverIds.length === 0) {
      return { logContext: null, unavailable: 'No log servers are linked to this site anymore.' }
    }
    const scope = paddedScope(serverIds, window)
    return { logContext: await incidentContext(scope), unavailable: null }
  } catch (err) {
    console.error('[notifications] log_spike incident query failed:', err)
    return { logContext: null, unavailable: 'Log data for this incident could not be loaded.' }
  }
}

/** Same log-context join, anchored to when the notification fired rather than a stored window —
 * an uptime check transition doesn't carry an explicit window the way a log-derived alert does. */
async function checkIncidentContext(
  logSlug: string,
  createdAt: string,
): Promise<Pick<NotificationIncident, 'logContext' | 'unavailable'>> {
  // `createdAt` comes from SQLite as "YYYY-MM-DD HH:MM:SS" (space, no zone, implicitly UTC) — the
  // same shape app/utils/notificationDisplay.ts parses, and the same fix-up it applies.
  const instant = new Date(`${createdAt.replace(' ', 'T')}Z`).toISOString()
  return logSpikeContext(logSlug, { from: instant, to: instant })
}

/** SQLite "YYYY-MM-DD HH:MM:SS" (UTC) shifted by `hours`, in the same shape. */
function shiftDbTime(dbTime: string, hours: number): string {
  const ms = new Date(`${dbTime.replace(' ', 'T')}Z`).getTime() + hours * 3_600_000
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ')
}

function contentDiff(before: string, after: string): NonNullable<ContentEvidence['diff']> {
  const patch = structuredPatch('before', 'after', before, after, '', '', { context: 3 })
  const hunks: NonNullable<ContentEvidence['diff']>['hunks'] = []
  let budget = MAX_DIFF_LINES
  for (const h of patch.hunks) {
    if (budget <= 0) return { hunks, truncated: true }
    const lines = h.lines.filter((l) => !l.startsWith('\\')).slice(0, budget)
    budget -= lines.length
    hunks.push({ oldStart: h.oldStart, oldLines: h.oldLines, newStart: h.newStart, newLines: h.newLines, lines })
    if (lines.length < h.lines.length) return { hunks, truncated: true }
  }
  return { hunks, truncated: false }
}

/** Diff, red flags, screenshots, size/hash timeline and alert history for a content_changed alert. */
export function contentEvidence(
  notification: NotificationRow,
  context: Extract<NotificationContext, { kind: 'content' }>,
  siteUrl: string,
): ContentEvidence {
  const snapshot = getContentSnapshot(notification.id)
  const before = snapshot?.beforeHtml ?? null

  const series = getContentSeries(
    notification.siteId,
    shiftDbTime(notification.createdAt, -CONTENT_SERIES_BEFORE_HOURS),
    shiftDbTime(notification.createdAt, CONTENT_SERIES_AFTER_HOURS),
  )
  const flip = series.find((c) => c.body_hash === context.bodyHash) ?? null

  const after = contentScreenshotInfo(notification.id, 'after')
  const ageMs = snapshot ? Date.now() - new Date(`${snapshot.createdAt.replace(' ', 'T')}Z`).getTime() : Infinity

  const history = listNotifications({
    siteId: notification.siteId,
    type: 'content_changed',
    includeDismissed: true,
    limit: 20,
  }).map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    percent: row.context?.kind === 'content' ? row.context.percent : null,
    read: row.read,
  }))

  return {
    hasSnapshot: !!snapshot,
    hasBefore: before !== null,
    diff: snapshot && before !== null ? contentDiff(before, snapshot.afterHtml) : null,
    summary: snapshot && before !== null ? summariseContentChange(before, snapshot.afterHtml, siteUrl) : null,
    screenshots: {
      before: contentScreenshotInfo(notification.id, 'before'),
      after,
      pending: !!snapshot && !after && ageMs < SCREENSHOT_PENDING_MS,
    },
    series: series.map((c) => ({
      checkedAt: c.checked_at,
      status: c.status,
      httpStatus: c.http_status,
      timeTotal: c.time_total,
      contentLength: c.content_length,
      bodyHash: c.body_hash,
    })),
    flipCheck: flip
      ? { checkedAt: flip.checked_at, status: flip.status, httpStatus: flip.http_status, timeTotal: flip.time_total }
      : null,
    history,
  }
}

/**
 * Builds the evidence panel for one notification, dispatching on its stored context. Notifications
 * from before `context` existed (or whose context kind carries no log query) get `ipEvidence` and
 * `logContext` both `null` with no `unavailable` message — the page falls back to the stored facts.
 */
export async function buildNotificationIncident(
  notification: NotificationRow,
  site: { logSlug: string | null; url?: string },
): Promise<NotificationIncident> {
  const base: NotificationIncident = {
    notification,
    unavailable: null,
    ipEvidence: null,
    logContext: null,
    contentEvidence: null,
  }

  const context = notification.context
  if (!context) return base

  switch (context.kind) {
    case 'threat_ip': {
      const { ipEvidence, unavailable } = await threatIpEvidence(context)
      return { ...base, ipEvidence, unavailable }
    }
    case 'log_spike': {
      const { logContext, unavailable } = await logSpikeContext(context.logSlug, context.window)
      return { ...base, logContext, unavailable }
    }
    case 'check': {
      if (!site.logSlug) return base
      const { logContext, unavailable } = await checkIncidentContext(site.logSlug, notification.createdAt)
      return { ...base, logContext, unavailable }
    }
    case 'content':
      return { ...base, contentEvidence: contentEvidence(notification, context, site.url ?? notification.siteUrl) }
    default:
      // ssl / domain / lighthouse / seo — the stored context fields are the whole story;
      // no log query applies.
      return base
  }
}
