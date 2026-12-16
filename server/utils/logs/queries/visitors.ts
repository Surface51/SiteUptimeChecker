import { rangeParams, sanitizeLogRows, serverIdsClause, type LogScope, type LogTimeRange } from '../apiHelpers'
import { queryLogs } from '../logDb'

export async function visitorCountries(scope: LogScope) {
  const rows = await queryLogs(
    `SELECT country, count(*) AS requests, approx_count_distinct(client_ip) AS unique_visitors
     FROM access_log
     WHERE server_id IN ${serverIdsClause(scope.serverIds)} AND ts BETWEEN $from AND $to
       AND country IS NOT NULL
     GROUP BY country
     ORDER BY requests DESC
     LIMIT 100`,
    rangeParams(scope),
  )
  return sanitizeLogRows(rows)
}

/** Human requests per log slug and country across every ingested server, for the fleet map.
 * Rows with no country are kept (as null) so per-site request totals stay complete. */
export async function fleetVisitorCountries(range: LogTimeRange) {
  const rows = await queryLogs(
    `SELECT s.name AS slug, a.country AS country, count(*) AS requests,
            approx_count_distinct(a.client_ip) AS visitors
     FROM access_log a
     JOIN servers sv ON sv.server_id = a.server_id
     JOIN sites s ON s.site_id = sv.site_id
     WHERE a.ts BETWEEN $from AND $to AND NOT a.is_bot
     GROUP BY s.name, a.country`,
    rangeParams(range),
  )
  return sanitizeLogRows(rows) as { slug: string; country: string | null; requests: number; visitors: number }[]
}

// Bots are excluded from browser/OS breakdowns: they'd otherwise dominate, and a crawler's
// declared user agent says nothing about what humans are browsing with.
export async function visitorBrowsers(scope: LogScope) {
  const rows = await queryLogs(
    `SELECT ua_browser AS browser, count(*) AS requests
     FROM access_log
     WHERE server_id IN ${serverIdsClause(scope.serverIds)} AND ts BETWEEN $from AND $to
       AND ua_browser IS NOT NULL AND NOT is_bot
     GROUP BY ua_browser
     ORDER BY requests DESC
     LIMIT 20`,
    rangeParams(scope),
  )
  return sanitizeLogRows(rows)
}

export async function visitorOperatingSystems(scope: LogScope) {
  const rows = await queryLogs(
    `SELECT ua_os AS os, count(*) AS requests
     FROM access_log
     WHERE server_id IN ${serverIdsClause(scope.serverIds)} AND ts BETWEEN $from AND $to
       AND ua_os IS NOT NULL AND NOT is_bot
     GROUP BY ua_os
     ORDER BY requests DESC
     LIMIT 20`,
    rangeParams(scope),
  )
  return sanitizeLogRows(rows)
}

export interface VisitorNode {
  name: string
  value: number
  children?: VisitorNode[]
}

/** Keeps the `keep` largest nodes and folds the rest into one "Other" node. */
function topWithOther(nodes: VisitorNode[], keep: number): VisitorNode[] {
  const sorted = [...nodes].sort((a, b) => b.value - a.value)
  if (sorted.length <= keep + 1) return sorted
  const rest = sorted.slice(keep).reduce((sum, n) => sum + n.value, 0)
  return [...sorted.slice(0, keep), { name: 'Other', value: rest }]
}

/**
 * Human traffic as a device → OS → browser tree for the visitor sunburst. Bots are excluded for
 * the same reason as the flat browser/OS lists. ua-parser leaves device type null for desktops.
 */
export async function visitorHierarchy(scope: LogScope): Promise<VisitorNode[]> {
  const rows = await queryLogs(
    `SELECT coalesce(ua_device, 'desktop') AS device,
            coalesce(ua_os, 'Unknown') AS os,
            coalesce(ua_browser, 'Unknown') AS browser,
            count(*) AS requests
     FROM access_log
     WHERE server_id IN ${serverIdsClause(scope.serverIds)} AND ts BETWEEN $from AND $to
       AND NOT is_bot
     GROUP BY 1, 2, 3`,
    rangeParams(scope),
  )
  const tree = new Map<string, Map<string, Map<string, number>>>()
  for (const r of sanitizeLogRows(rows) as { device: string; os: string; browser: string; requests: number }[]) {
    const dev = tree.get(r.device) ?? new Map()
    tree.set(r.device, dev)
    const os = dev.get(r.os) ?? new Map()
    dev.set(r.os, os)
    os.set(r.browser, (os.get(r.browser) ?? 0) + Number(r.requests))
  }
  const sum = (nodes: VisitorNode[]) => nodes.reduce((a, n) => a + n.value, 0)
  return topWithOther(
    [...tree.entries()].map(([device, oses]) => {
      const osNodes = topWithOther(
        [...oses.entries()].map(([os, browsers]) => {
          const children = topWithOther(
            [...browsers.entries()].map(([name, value]) => ({ name, value })),
            5,
          )
          return { name: os, value: sum(children), children }
        }),
        6,
      )
      return { name: device.charAt(0).toUpperCase() + device.slice(1), value: sum(osNodes), children: osNodes }
    }),
    5,
  )
}
