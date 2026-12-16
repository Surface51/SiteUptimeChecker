import type { FleetVisitorRow, FleetVisitors } from '#shared/types'
import { listSites } from '../../utils/db'
import { clampHours } from '../../utils/fleetQuery'
import { fleetVisitorCountries } from '../../utils/logs/queries/visitors'

/** Visitors by site and country for the fleet map. Log folders with no monitored site are left
 * out, so the page can apply its site filters to what's left. */
export default defineEventHandler(async (event): Promise<FleetVisitors> => {
  const hours = clampHours(getQuery(event).hours)
  const to = new Date()
  const from = new Date(to.getTime() - hours * 3600_000)

  // A missing or detached log database must not take the page down with it.
  const logRows = await fleetVisitorCountries({ from, to }).catch((err) => {
    console.warn('[fleet/visitors] log query failed:', err)
    return null
  })
  if (!logRows) return { hours, available: false, rows: [] }

  // Two sites can point at one log folder; credit its traffic to the first only.
  const siteBySlug = new Map<string, number>()
  for (const site of listSites()) {
    if (site.logSlug && !siteBySlug.has(site.logSlug)) siteBySlug.set(site.logSlug, site.id)
  }

  const rows: FleetVisitorRow[] = []
  for (const { slug, ...row } of logRows) {
    const siteId = siteBySlug.get(slug)
    if (siteId !== undefined) rows.push({ siteId, ...row })
  }
  return { hours, available: true, rows }
})
