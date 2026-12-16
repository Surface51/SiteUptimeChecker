import { describe, expect, it } from 'vitest'
import { expiryLevel, expiryWatch } from '../../app/utils/fleetStats'
import { summarizeVisitors } from '../../app/utils/fleetVisitors'
import type { SiteSummary } from '../../shared/types'
import { clampHours } from '../../server/utils/fleetQuery'

describe('summarizeVisitors', () => {
  const rows = [
    { siteId: 1, country: 'US', requests: 10, visitors: 2 },
    { siteId: 2, country: 'US', requests: 30, visitors: 5 },
    { siteId: 2, country: 'CA', requests: 5, visitors: 1 },
    { siteId: 1, country: null, requests: 4, visitors: 1 },
    { siteId: 3, country: 'FR', requests: 99, visitors: 9 },
  ]

  it('rolls up only the sites on screen, busiest country first', () => {
    const summary = summarizeVisitors(rows, new Set([1, 2]))
    expect(summary.countries.map((c) => c.country)).toEqual(['US', 'CA'])
    expect(summary.countries[0]).toMatchObject({ requests: 40, visitors: 7 })
    expect(summary.countries[0]!.topSites.map((s) => s.siteId)).toEqual([2, 1])
  })

  it('counts unlocated traffic in the totals but not on the map', () => {
    const summary = summarizeVisitors(rows, new Set([1]))
    expect(summary.totalRequests).toBe(14)
    expect(summary.requestsBySite.get(1)).toBe(14)
    expect(summary.countries).toHaveLength(1)
  })
})

describe('clampHours', () => {
  it('defaults to a day and stays within 1..168', () => {
    expect(clampHours(undefined)).toBe(24)
    expect(clampHours('abc')).toBe(24)
    expect(clampHours('0.2')).toBe(1)
    expect(clampHours('9999')).toBe(168)
  })
})

describe('expiryWatch', () => {
  const site = (id: number, sslDaysRemaining: number | null, domainDaysRemaining: number | null) =>
    ({ id, latestCheck: { sslDaysRemaining }, domainDaysRemaining }) as unknown as SiteSummary
  const sites = [site(1, 40, 5), site(2, null, 400), site(3, -2, null)]

  it('lists known certificate or domain expiries soonest first', () => {
    expect(expiryWatch(sites, 'ssl').map((w) => w.site.id)).toEqual([3, 1])
    expect(expiryWatch(sites, 'domain').map((w) => w.site.id)).toEqual([1, 2])
  })

  it('grades by the week and warning thresholds', () => {
    expect([6, 7, 29, 30].map(expiryLevel)).toEqual(['down', 'degraded', 'degraded', 'up'])
  })
})
