import type { FleetStatusHour, FleetVisitorRow } from '#shared/types'

export interface CountryTraffic {
  country: string
  requests: number
  visitors: number
  /** Busiest sites for this country, most requests first. */
  topSites: { siteId: number; requests: number }[]
}

export interface VisitorSummary {
  /** Busiest first. Only located traffic. */
  countries: CountryTraffic[]
  requestsBySite: Map<number, number>
  totalRequests: number
  totalVisitors: number
}

/**
 * Rolls the per-site rows up for the sites on screen. Visitors are summed across sites, so
 * someone who browses two sites counts once for each.
 */
export function summarizeVisitors(rows: FleetVisitorRow[], siteIds: Set<number>, topN = 3): VisitorSummary {
  const countries = new Map<string, CountryTraffic>()
  const requestsBySite = new Map<number, number>()
  let totalRequests = 0
  let totalVisitors = 0

  for (const row of rows) {
    if (!siteIds.has(row.siteId)) continue
    totalRequests += row.requests
    totalVisitors += row.visitors
    requestsBySite.set(row.siteId, (requestsBySite.get(row.siteId) ?? 0) + row.requests)
    if (!row.country) continue
    let entry = countries.get(row.country)
    if (!entry) {
      entry = { country: row.country, requests: 0, visitors: 0, topSites: [] }
      countries.set(row.country, entry)
    }
    entry.requests += row.requests
    entry.visitors += row.visitors
    entry.topSites.push({ siteId: row.siteId, requests: row.requests })
  }

  for (const entry of countries.values()) {
    entry.topSites = entry.topSites.sort((a, b) => b.requests - a.requests).slice(0, topN)
  }

  return {
    countries: [...countries.values()].sort((a, b) => b.requests - a.requests),
    requestsBySite,
    totalRequests,
    totalVisitors,
  }
}

export interface StatusHourCount {
  hour: string
  up: number
  degraded: number
  down: number
}

/** How many of the sites on screen were up, degraded or down in each hour. */
export function countStatusHours(cells: FleetStatusHour[], siteIds: Set<number>): StatusHourCount[] {
  const hours = new Map<string, StatusHourCount>()
  for (const cell of cells) {
    if (!siteIds.has(cell.siteId)) continue
    let entry = hours.get(cell.hour)
    if (!entry) {
      entry = { hour: cell.hour, up: 0, degraded: 0, down: 0 }
      hours.set(cell.hour, entry)
    }
    entry[cell.status]++
  }
  return [...hours.values()].sort((a, b) => a.hour.localeCompare(b.hour))
}
