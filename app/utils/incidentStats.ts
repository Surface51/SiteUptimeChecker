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
