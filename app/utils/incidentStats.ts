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
