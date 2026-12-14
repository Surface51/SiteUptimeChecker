import type { FleetDailyPerformance, PerfWindowStats, SiteSummary, WebVitals } from '#shared/types'
import { median } from './fleetStats'
import { UNASSIGNED, type SiteGroup } from './siteGroups'

/** Pure figures behind the fleet performance panels. */

export type FormFactor = 'mobile' | 'desktop'

export function mean(values: (number | null | undefined)[]): number | null {
  const present = values.filter((v): v is number => v !== null && v !== undefined)
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

export const lighthouseScore = (site: SiteSummary, formFactor: FormFactor) =>
  formFactor === 'mobile' ? site.latestPerformance : site.latestPerformanceDesktop

// ---------- period over period ----------

export interface WindowFigures {
  p50: number | null
  p95: number | null
  avg: number | null
  slow: number | null
}

/** Summarises the current window of one site, matching the server's `prev` summary. */
export function currentWindow(series: FleetDailyPerformance): PerfWindowStats {
  const days = series.days
  const weighted = days.filter((d) => d.avgMs !== null && d.checks > 0)
  const weight = weighted.reduce((sum, d) => sum + d.checks, 0)
  return {
    p50Ms: median(days.map((d) => d.p50Ms)),
    p95Ms: median(days.map((d) => d.p95Ms)),
    avgMs: weight ? weighted.reduce((sum, d) => sum + d.avgMs! * d.checks, 0) / weight : null,
    checks: days.reduce((sum, d) => sum + d.checks, 0),
    daysWithData: days.filter((d) => d.p95Ms !== null).length,
  }
}

/**
 * This window against the one before, over the same sites in both: a site only counts once it has
 * data for at least half of the earlier window, so newly added sites don't read as a change.
 */
export function windowComparison(
  series: FleetDailyPerformance[],
  sites: SiteSummary[],
): { current: WindowFigures; previous: WindowFigures } {
  const byId = new Map(sites.map((s) => [s.id, s]))
  const pairs = series.flatMap((s) => {
    const site = byId.get(s.siteId)
    const current = currentWindow(s)
    const enough = s.prev.daysWithData >= Math.ceil(s.days.length / 2)
    return site && enough && current.daysWithData ? [{ site, current, previous: s.prev }] : []
  })

  const figures = (which: 'current' | 'previous'): WindowFigures => {
    const rows = pairs.map((p) => ({ site: p.site, w: p[which] }))
    const p95s = rows.flatMap((r) => (r.w.p95Ms === null ? [] : [r.w.p95Ms]))
    const weighted = rows.filter((r) => r.w.avgMs !== null && r.w.checks > 0)
    const weight = weighted.reduce((sum, r) => sum + r.w.checks, 0)
    return {
      p50: median(rows.map((r) => r.w.p50Ms)),
      p95: p95s.length ? Math.max(...p95s) : null,
      avg: weight ? weighted.reduce((sum, r) => sum + r.w.avgMs! * r.w.checks, 0) / weight : null,
      slow: rows.length
        ? rows.filter((r) => r.w.p95Ms !== null && r.site.degradedMs > 0 && r.w.p95Ms > r.site.degradedMs).length
        : null,
    }
  }
  return { current: figures('current'), previous: figures('previous') }
}

/** Mean Lighthouse score over the two halves of an as-of score series, for sites present in both. */
export function scoreComparison(
  scores: { siteId: number; scores: (number | null)[] }[],
  sites: SiteSummary[],
): { current: number | null; previous: number | null } {
  const ids = new Set(sites.map((s) => s.id))
  const pairs = scores.flatMap((s) => {
    const half = Math.floor(s.scores.length / 2)
    const previous = mean(s.scores.slice(0, half))
    const current = mean(s.scores.slice(half))
    return ids.has(s.siteId) && previous !== null && current !== null ? [{ previous, current }] : []
  })
  return { current: mean(pairs.map((p) => p.current)), previous: mean(pairs.map((p) => p.previous)) }
}

// ---------- budgets ----------

/** Pass/fail against a site's budgets; null where there is no budget or nothing to measure. */
export function budgetStatus(site: SiteSummary, formFactor: FormFactor) {
  const score = lighthouseScore(site, formFactor)
  const p95 = site.budgetP95Ms === null || site.p95Ms24h === null ? null : site.p95Ms24h <= site.budgetP95Ms
  const lighthouse = site.budgetLighthouse === null || score === null ? null : score >= site.budgetLighthouse
  const results = [p95, lighthouse].filter((r): r is boolean => r !== null)
  return { p95, lighthouse, pass: results.length ? results.every(Boolean) : null }
}

/** How many of the sites with a measurable budget are meeting it. */
export function budgetTally(sites: SiteSummary[], formFactor: FormFactor) {
  const results = sites.map((s) => budgetStatus(s, formFactor).pass).filter((r): r is boolean => r !== null)
  return { pass: results.filter(Boolean).length, total: results.length }
}

// ---------- group comparison sentences ----------

export interface GroupCallout {
  metric: string
  text: string
  /** Short figure for the chip, e.g. "2.1×" or "+12 pts". */
  chip: string
}

/** Gaps smaller than this aren't worth calling a difference. */
const NOTABLE_RATIO = 1.2
const NOTABLE_POINTS = 5

/** Plain sentences on how far apart the best and worst groups are. Unassigned is not a platform. */
export function groupCallouts(groups: SiteGroup[], formFactor: FormFactor): GroupCallout[] {
  const metrics = [
    { metric: 'median p95', value: (s: SiteSummary) => s.p95Ms24h, kind: 'latency' as const },
    { metric: 'median p50', value: (s: SiteSummary) => s.p50Ms24h, kind: 'latency' as const },
    { metric: `Lighthouse (${formFactor})`, value: (s: SiteSummary) => lighthouseScore(s, formFactor), kind: 'score' as const },
  ]
  return metrics.flatMap(({ metric, value, kind }) => {
    const ranked = groups
      .filter((g) => g.title !== UNASSIGNED)
      .flatMap((g) => {
        const values = g.sites.map(value).filter((v): v is number => v !== null)
        const v = median(values)
        return v === null ? [] : [{ name: `${g.title} (${values.length})`, v }]
      })
      .sort((a, b) => a.v - b.v)
    if (ranked.length < 2) return []
    const low = ranked[0]!
    const high = ranked.at(-1)!

    if (kind === 'score') {
      const points = Math.round(high.v - low.v)
      return points < NOTABLE_POINTS
        ? [{ metric, chip: '≈', text: `All groups are within ${NOTABLE_POINTS} points on ${metric}` }]
        : [{ metric, chip: `+${points} pts`, text: `${high.name} scores higher than ${low.name} on ${metric}` }]
    }
    const ratio = low.v > 0 ? high.v / low.v : 1
    return ratio < NOTABLE_RATIO
      ? [{ metric, chip: '≈', text: `All groups are within 20% on ${metric}` }]
      : [{ metric, chip: `${ratio.toFixed(1)}×`, text: `${high.name} is slower than ${low.name} (${metric})` }]
  })
}

// ---------- web vitals ----------

export type VitalKey = keyof WebVitals
export type VitalBand = 'good' | 'needs' | 'poor'

/** Google's thresholds; all milliseconds except CLS, which is unitless. */
export const VITALS: { key: VitalKey; label: string; good: number; poor: number }[] = [
  { key: 'lcp', label: 'LCP', good: 2500, poor: 4000 },
  { key: 'cls', label: 'CLS', good: 0.1, poor: 0.25 },
  { key: 'tbt', label: 'TBT', good: 200, poor: 600 },
  { key: 'fcp', label: 'FCP', good: 1800, poor: 3000 },
]

export function vitalBand(key: VitalKey, value: number): VitalBand {
  const v = VITALS.find((x) => x.key === key)!
  return value <= v.good ? 'good' : value > v.poor ? 'poor' : 'needs'
}
