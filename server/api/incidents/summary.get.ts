import type { IncidentSummary } from '#shared/types'
import { incidentTotals } from '../../utils/db'
import { parseIncidentFilter, previousWindow } from '../../utils/incidentQuery'

export default defineEventHandler((event): IncidentSummary => {
  const filter = parseIncidentFilter(getQuery(event))
  const window = previousWindow(filter)
  return { ...incidentTotals(filter), previous: window ? incidentTotals({ ...filter, ...window }) : null }
})
