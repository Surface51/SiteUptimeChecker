import { classifyCause, type CauseCategory } from '#shared/incidentCause'
import type { IncidentListRow, IncidentTimeline } from '#shared/types'
import { parseDbTime } from './echarts'

/**
 * The timeline also carries incidents that began before the range and ran into it. The panels count
 * the same incidents as the list and tiles do: those that started inside the range.
 */
export function startedWithin(timeline: IncidentTimeline): IncidentListRow[] {
  const from = parseDbTime(timeline.from)
  return timeline.incidents.filter((i) => parseDbTime(i.startedAt) >= from)
}

export interface CauseStats {
  category: CauseCategory
  count: number
  downSeconds: number
}

/** Incidents and downtime per cause category, most frequent first. */
export function byCause(incidents: IncidentListRow[]): CauseStats[] {
  const stats = new Map<CauseCategory, CauseStats>()
  for (const i of incidents) {
    const category = classifyCause(i.cause)
    let entry = stats.get(category)
    if (!entry) stats.set(category, (entry = { category, count: 0, downSeconds: 0 }))
    entry.count += 1
    entry.downSeconds += i.durationSeconds ?? 0
  }
  return [...stats.values()].sort((a, b) => b.count - a.count || b.downSeconds - a.downSeconds)
}

/** A new incident this soon after the same site recovered continues a run. */
export const FLAP_GAP_MINUTES = 30
/** A run of this many incidents marks a site as flapping. */
export const FLAPPING_MIN_RUN = 6

export interface SiteIncidentStats {
  siteId: number
  siteName: string | null
  siteUrl: string
  count: number
  downSeconds: number
  /** Mean over resolved incidents; null when none have resolved. */
  mttrSeconds: number | null
  longestSeconds: number
  /** Most incidents in a row, each starting soon after the previous recovery. */
  longestRun: number
  flapping: boolean
}

/** Per-site incident figures, most downtime first. */
export function bySite(incidents: IncidentListRow[]): SiteIncidentStats[] {
  const groups = new Map<number, IncidentListRow[]>()
  for (const i of incidents) {
    const list = groups.get(i.siteId)
    if (list) list.push(i)
    else groups.set(i.siteId, [i])
  }

  const stats = [...groups.values()].map((list) => {
    list.sort((a, b) => parseDbTime(a.startedAt) - parseDbTime(b.startedAt))
    const resolved = list.filter((i) => i.endedAt !== null)
    let run = 0
    let longestRun = 0
    list.forEach((i, n) => {
      const previousEnd = list[n - 1]?.endedAt
      const continues = !!previousEnd && parseDbTime(i.startedAt) - parseDbTime(previousEnd) <= FLAP_GAP_MINUTES * 60_000
      run = continues ? run + 1 : 1
      longestRun = Math.max(longestRun, run)
    })
    const seconds = (rows: IncidentListRow[]) => rows.reduce((sum, i) => sum + (i.durationSeconds ?? 0), 0)
    const { siteId, siteName, siteUrl } = list[0]!
    return {
      siteId,
      siteName,
      siteUrl,
      count: list.length,
      downSeconds: seconds(list),
      mttrSeconds: resolved.length ? Math.round(seconds(resolved) / resolved.length) : null,
      longestSeconds: Math.max(...list.map((i) => i.durationSeconds ?? 0)),
      longestRun,
      flapping: longestRun >= FLAPPING_MIN_RUN,
    }
  })
  return stats.sort((a, b) => b.downSeconds - a.downSeconds || b.count - a.count)
}

export interface HeatmapCell {
  /** 0 is Sunday. */
  weekday: number
  hour: number
  count: number
  /** Total duration of the incidents that started in this cell. */
  downSeconds: number
}

/** Incident starts by UTC weekday and hour; only cells with incidents. */
export function startHeatmap(incidents: IncidentListRow[]): HeatmapCell[] {
  const cells = new Map<number, HeatmapCell>()
  for (const i of incidents) {
    const start = new Date(parseDbTime(i.startedAt))
    const weekday = start.getUTCDay()
    const hour = start.getUTCHours()
    let cell = cells.get(weekday * 24 + hour)
    if (!cell) cells.set(weekday * 24 + hour, (cell = { weekday, hour, count: 0, downSeconds: 0 }))
    cell.count += 1
    cell.downSeconds += i.durationSeconds ?? 0
  }
  return [...cells.values()]
}

/** Incidents on different sites starting this close together are treated as one outage. */
export const CORRELATION_WINDOW_MINUTES = 5

export interface IncidentCluster {
  /** Start of the earliest incident. */
  startedAt: string
  incidents: IncidentListRow[]
  siteIds: number[]
  longestSeconds: number
}

/**
 * Groups incidents whose starts fall within the window of the group's first one, keeping groups that
 * span two or more sites. Newest first.
 */
export function correlated(incidents: IncidentListRow[], windowMinutes = CORRELATION_WINDOW_MINUTES): IncidentCluster[] {
  const sorted = [...incidents].sort((a, b) => parseDbTime(a.startedAt) - parseDbTime(b.startedAt))
  const groups: IncidentListRow[][] = []
  for (const i of sorted) {
    const group = groups.at(-1)
    if (group && parseDbTime(i.startedAt) - parseDbTime(group[0]!.startedAt) <= windowMinutes * 60_000) group.push(i)
    else groups.push([i])
  }
  return groups
    .map((group) => ({
      startedAt: group[0]!.startedAt,
      incidents: group,
      siteIds: [...new Set(group.map((i) => i.siteId))],
      longestSeconds: Math.max(...group.map((i) => i.durationSeconds ?? 0)),
    }))
    .filter((c) => c.siteIds.length >= 2)
    .reverse()
}
