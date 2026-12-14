import { getFleetEvents } from '../../utils/db'
import { clampDays } from '../../utils/fleetQuery'

/** Incidents, maintenance and content changes, for annotating the fleet latency trend. */
export default defineEventHandler((event) => {
  const days = clampDays(getQuery(event).days)
  return { days, events: getFleetEvents(days) }
})
