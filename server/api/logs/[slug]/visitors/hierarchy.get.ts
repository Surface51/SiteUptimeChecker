import { visitorHierarchy } from '../../../../utils/logs/queries/visitors'
import { resolveLogQueryForSlug } from '../../../../utils/logs/resolve'

export default defineEventHandler(async (event) => {
  const ctx = await resolveLogQueryForSlug(event)
  return visitorHierarchy(ctx)
})
