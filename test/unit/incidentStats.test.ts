import { describe, expect, it } from 'vitest'
import type { IncidentListRow } from '../../shared/types'
import { bySite, correlated, startHeatmap } from '../../app/utils/incidentStats'

let id = 0
/** Times are minutes after 2026-01-01 00:00 UTC (a Thursday). */
const at = (minutes: number) => new Date(Date.UTC(2026, 0, 1) + minutes * 60_000).toISOString().slice(0, 19).replace('T', ' ')

function incident(siteId: number, start: number, end: number | null): IncidentListRow {
  return {
    id: ++id,
    siteId,
    startedAt: at(start),
    endedAt: end === null ? null : at(end),
    cause: 'HTTP 500',
    durationSeconds: ((end ?? start + 60) - start) * 60,
    siteName: null,
    siteUrl: `https://site${siteId}.test/`,
    logSlug: null,
  }
}

describe('bySite', () => {
  it('ranks by downtime and takes MTTR over resolved incidents only', () => {
    const [first, second] = bySite([incident(1, 0, 5), incident(2, 0, 10), incident(2, 500, null)])
    expect(first).toMatchObject({ siteId: 2, count: 2, mttrSeconds: 600, longestSeconds: 3600, downSeconds: 4200 })
    expect(second!.siteId).toBe(1)
  })

  it('counts a flap only within 30 minutes of the previous recovery', () => {
    const [site] = bySite([incident(1, 0, 1), incident(1, 30, 31), incident(1, 62, 63)])
    expect(site).toMatchObject({ flaps: 1, flapping: false })
  })

  it('marks a site flapping at two flaps, in any input order', () => {
    const [site] = bySite([incident(1, 20, 21), incident(1, 0, 1), incident(1, 40, 41)])
    expect(site).toMatchObject({ flaps: 2, flapping: true })
  })
})

describe('startHeatmap', () => {
  it('buckets starts by UTC weekday and hour', () => {
    const cells = startHeatmap([
      incident(1, 0, 1),
      incident(2, 59, 61),
      incident(1, 60, 61),
      incident(1, 3 * 1440 + 23 * 60, 3 * 1440 + 23 * 60 + 1),
    ])
    expect(cells).toEqual([
      { weekday: 4, hour: 0, count: 2, downSeconds: 180 },
      { weekday: 4, hour: 1, count: 1, downSeconds: 60 },
      { weekday: 0, hour: 23, count: 1, downSeconds: 60 },
    ])
  })
})

describe('correlated', () => {
  it('groups different sites starting within 5 minutes, newest first', () => {
    const clusters = correlated([incident(1, 0, 1), incident(2, 4, 9), incident(1, 100, 101), incident(3, 105, 106)])
    expect(clusters.map((c) => c.siteIds)).toEqual([[1, 3], [1, 2]])
    expect(clusters[1]!.longestSeconds).toBe(300)
  })

  it('measures from the first start, so a 6 minute gap splits', () => {
    expect(correlated([incident(1, 0, 1), incident(2, 6, 7)])).toEqual([])
  })

  it('ignores repeat incidents on one site', () => {
    expect(correlated([incident(1, 0, 1), incident(1, 2, 3)])).toEqual([])
  })
})
