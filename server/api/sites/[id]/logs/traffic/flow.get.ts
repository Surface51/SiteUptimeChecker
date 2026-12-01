import { trafficFlow } from '../../../../../utils/logs/queries/traffic'
import { resolveLogQueryForSite } from '../../../../../utils/logs/resolve'

export default defineEventHandler(async (event) => {
  const ctx = await resolveLogQueryForSite(event)
  return trafficFlow(ctx)
})
