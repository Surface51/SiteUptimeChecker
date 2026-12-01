import { getFleetDailyPerformance } from '../../utils/db'

/**
 * Per-site daily p50/p95/avg response times for every enabled site, for the fleet performance
 * page. `?days=` is clamped to 7..90 (default 30). Tag/platform filtering happens client-side so
 * chip toggles don't refetch — the payload is small (sites × days).
 */
export default defineEventHandler((event) => {
  const raw = Number(getQuery(event).days)
  const days = Number.isFinite(raw) && raw > 0 ? Math.min(90, Math.max(7, Math.round(raw))) : 30
  return { days, sites: getFleetDailyPerformance(days) }
})
