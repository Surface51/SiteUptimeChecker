import { getIncidentTimeline } from '../../utils/db'
import { parseIncidentFilter } from '../../utils/incidentQuery'

/**
 * Incident + maintenance spans overlapping the requested range (`?range=` or `?from=&to=`, falling
 * back to the last `?days=` days: 7..90, default 30), honouring the same filters as the incident
 * list. Feeds the incidents page timeline and panels.
 */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const raw = Number(query.days)
  const days = Number.isFinite(raw) && raw > 0 ? Math.min(90, Math.max(7, Math.round(raw))) : 30
  return getIncidentTimeline(parseIncidentFilter(query), query.range === 'all' ? 'all' : days)
})
