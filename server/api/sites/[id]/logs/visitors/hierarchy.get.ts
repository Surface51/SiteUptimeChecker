import { visitorHierarchy } from '../../../../../utils/logs/queries/visitors'
import { resolveLogQueryForSite } from '../../../../../utils/logs/resolve'

export default defineEventHandler(async (event) => {
  const ctx = await resolveLogQueryForSite(event)
  return visitorHierarchy(ctx)
})
