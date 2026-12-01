import { trafficFlow } from '../../../../utils/logs/queries/traffic'
import { resolveLogQueryForSlug } from '../../../../utils/logs/resolve'

export default defineEventHandler(async (event) => {
  const ctx = await resolveLogQueryForSlug(event)
  return trafficFlow(ctx)
})
