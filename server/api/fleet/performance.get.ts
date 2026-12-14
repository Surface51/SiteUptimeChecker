import { getFleetDailyPerformance } from '../../utils/db'
import { clampDays } from '../../utils/fleetQuery'

/**
 * Per-site daily p50/p95/avg response times for every enabled site, for the fleet performance
 * page. `?days=` is clamped to 7..90 (default 30). Tag/platform filtering happens client-side so
 * chip toggles don't refetch — the payload is small (sites × days).
 */
export default defineEventHandler((event) => {
  const days = clampDays(getQuery(event).days)
  return { days, sites: getFleetDailyPerformance(days) }
})
