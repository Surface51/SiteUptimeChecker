import { getFleetPhaseAverages } from '../../utils/db'
import { clampDays } from '../../utils/fleetQuery'

/** Per-site request-phase averages. Raw checks are kept ~30 days, so `?days=` stops there. */
export default defineEventHandler((event) => {
  const days = clampDays(getQuery(event).days, 30)
  return { days, sites: getFleetPhaseAverages(days) }
})
