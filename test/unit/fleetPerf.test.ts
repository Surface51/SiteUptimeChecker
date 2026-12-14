import { describe, expect, it } from 'vitest'
import type { FleetDailyPerformance, SiteSummary } from '#shared/types'
import { budgetStatus, groupCallouts, scoreComparison, vitalBand, windowComparison } from '../../app/utils/fleetPerf'

const site = (id: number, extra: Partial<SiteSummary> = {}) =>
  ({
    id,
    degradedMs: 5000,
    budgetP95Ms: null,
    budgetLighthouse: null,
    p50Ms24h: null,
    p95Ms24h: null,
    latestPerformance: null,
    latestPerformanceDesktop: null,
    ...extra,
  }) as SiteSummary

function series(siteId: number, p95: number, prevP95: number | null, prevDays = 7): FleetDailyPerformance {
  return {
    siteId,
    days: Array.from({ length: 7 }, (_, i) => ({ date: `d${i}`, p50Ms: p95 / 2, p95Ms: p95, avgMs: p95 / 2, checks: 10 })),
    prev: { p50Ms: prevP95 && prevP95 / 2, p95Ms: prevP95, avgMs: prevP95 && prevP95 / 2, checks: 70, daysWithData: prevDays },
    week: { currentP95Ms: p95, prevP95Ms: prevP95 },
  }
}

describe('windowComparison', () => {
  it('compares only sites with enough earlier data', () => {
    const { current, previous } = windowComparison(
      [series(1, 200, 100), series(2, 9000, null, 0), series(3, 8000, 100, 2)],
      [site(1), site(2), site(3)],
    )
    expect(current.p95).toBe(200)
    expect(previous.p95).toBe(100)
  })

  it('reports nothing when no site can be compared', () => {
    const { current } = windowComparison([series(1, 200, null, 0)], [site(1)])
    expect(current).toEqual({ p50: null, p95: null, avg: null, slow: null })
  })
})

describe('scoreComparison', () => {
  it('splits the series in half and skips sites missing either half', () => {
    const result = scoreComparison(
      [
        { siteId: 1, scores: [50, 60, 70, 80] },
        { siteId: 2, scores: [null, null, 10, 10] },
      ],
      [site(1), site(2)],
    )
    expect(result).toEqual({ previous: 55, current: 75 })
  })
})

describe('budgetStatus', () => {
  it('passes only when every measurable budget is met', () => {
    const s = site(1, { budgetP95Ms: 500, budgetLighthouse: 90, p95Ms24h: 500, latestPerformance: 80 })
    expect(budgetStatus(s, 'mobile')).toEqual({ p95: true, lighthouse: false, pass: false })
    expect(budgetStatus(s, 'desktop')).toEqual({ p95: true, lighthouse: null, pass: true })
    expect(budgetStatus(site(2), 'mobile').pass).toBeNull()
  })
})

describe('groupCallouts', () => {
  const group = (title: string, p95: number) => ({
    key: title,
    title,
    colorIndex: 0,
    sites: [site(1, { p95Ms24h: p95 })],
  })

  it('states the ratio between the slowest and fastest group, ignoring Unassigned', () => {
    const [p95] = groupCallouts([group('Vercel', 100), group('Pantheon', 210), group('Unassigned', 9000)], 'mobile')
    expect(p95).toMatchObject({ chip: '2.1×', text: 'Pantheon (1) is slower than Vercel (1) (median p95)' })
  })

  it('says so when the groups are close', () => {
    expect(groupCallouts([group('Vercel', 100), group('Pantheon', 110)], 'mobile')[0]!.chip).toBe('≈')
  })

  it('needs two groups to compare', () => {
    expect(groupCallouts([group('Vercel', 100)], 'mobile')).toEqual([])
  })
})

describe('vitalBand', () => {
  it('uses inclusive good and exclusive poor thresholds', () => {
    expect(vitalBand('lcp', 2500)).toBe('good')
    expect(vitalBand('lcp', 4000)).toBe('needs')
    expect(vitalBand('cls', 0.26)).toBe('poor')
  })
})
