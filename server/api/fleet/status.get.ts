import { getFleetStatusHours } from '../../utils/db'
import { clampHours } from '../../utils/fleetQuery'

/** Each site's worst status per hour. Raw checks are kept ~30 days; a week is plenty here. */
export default defineEventHandler((event) => {
  const hours = clampHours(getQuery(event).hours)
  return { hours, cells: getFleetStatusHours(hours) }
})
