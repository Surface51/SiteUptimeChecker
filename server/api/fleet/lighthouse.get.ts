import { getFleetLighthouse } from '../../utils/db'
import { clampDays } from '../../utils/fleetQuery'

/**
 * Latest web vitals and daily scores per site. Returns twice the requested `?days=` of scores so
 * the page can compare the range with the one before it.
 */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const days = clampDays(query.days)
  const formFactor = query.formFactor === 'desktop' ? 'desktop' : 'mobile'
  return { days, ...getFleetLighthouse(days * 2, formFactor) }
})
