import { getFleetHourlyP95 } from '../../utils/db'
import { clampDays } from '../../utils/fleetQuery'

/** Per-site p95 by UTC weekday and hour. Raw checks are kept ~30 days, so `?days=` stops there. */
export default defineEventHandler((event) => {
  const days = clampDays(getQuery(event).days, 30)
  return { days, sites: getFleetHourlyP95(days) }
})
