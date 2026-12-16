import { describe, expect, it } from 'vitest'
import { countStatusHours, summarizeVisitors } from '../../app/utils/fleetVisitors'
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

describe('countStatusHours', () => {
  it('counts sites per status per hour, in time order', () => {
    const counts = countStatusHours(
      [
        { siteId: 1, hour: '2026-01-01 02:00:00', status: 'down' },
        { siteId: 1, hour: '2026-01-01 01:00:00', status: 'up' },
        { siteId: 2, hour: '2026-01-01 01:00:00', status: 'degraded' },
        { siteId: 9, hour: '2026-01-01 01:00:00', status: 'down' },
      ],
      new Set([1, 2]),
    )
    expect(counts).toEqual([
      { hour: '2026-01-01 01:00:00', up: 1, degraded: 1, down: 0 },
      { hour: '2026-01-01 02:00:00', up: 0, degraded: 0, down: 1 },
    ])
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
