import { beforeEach, describe, expect, it } from 'vitest'
import { makeSite, resetDb } from '../helpers/db'
import { getDb, getFleetDailyPerformance, updateSite } from '../../server/utils/db'

beforeEach(resetDb)

function dayKey(offsetDays: number): string {
  return new Date(Date.now() - offsetDays * 86400 * 1000).toISOString().slice(0, 10)
}

function rawCheck(siteId: number, checkedAt: string, timeTotal: number | null) {
  getDb()
    .prepare("INSERT INTO checks (site_id, status, checked_at, time_total) VALUES (?, 'up', ?, ?)")
    .run(siteId, checkedAt, timeTotal)
}

function rollup(siteId: number, day: string, p50: number, p95: number, total = 10) {
  getDb()
    .prepare(
      `INSERT INTO daily_uptime (site_id, day, total_checks, up_checks, degraded_checks, down_checks, avg_ms, p50_ms, p95_ms, max_ms)
       VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`,
    )
    .run(siteId, day, total, total, p50, p50, p95, p95)
}

describe('getFleetDailyPerformance', () => {
  it('returns one entry per day, oldest first, with empty days nulled', () => {
    const site = makeSite()
    const [row] = getFleetDailyPerformance(7)
    expect(row!.siteId).toBe(site.id)
    expect(row!.days).toHaveLength(7)
    expect(row!.days[0]!.date).toBe(dayKey(6))
    expect(row!.days[6]!.date).toBe(dayKey(0))
    expect(row!.days.every((d) => d.p95Ms === null && d.checks === 0)).toBe(true)
  })

  it('prefers the rollup over raw checks for the same day', () => {
    const site = makeSite()
    const day = dayKey(2)
    rollup(site.id, day, 111, 222, 42)
    rawCheck(site.id, `${day} 10:00:00`, 9999)
    const d = getFleetDailyPerformance(7)[0]!.days.find((x) => x.date === day)!
    expect(d.p50Ms).toBe(111)
    expect(d.p95Ms).toBe(222)
    expect(d.checks).toBe(42)
  })

  it('computes today live from raw checks when no rollup exists', () => {
    const site = makeSite()
    const today = dayKey(0)
    for (const [i, ms] of [100, 200, 300, 400].entries()) rawCheck(site.id, `${today} 0${i}:00:00`, ms)
    rawCheck(site.id, `${today} 05:00:00`, null)
    const d = getFleetDailyPerformance(7)[0]!.days.at(-1)!
    expect(d.date).toBe(today)
    expect(d.checks).toBe(5)
    expect(d.p50Ms).toBe(200)
    expect(d.p95Ms).toBe(400)
    expect(d.avgMs).toBe(250)
  })

  it('ignores data outside the range and skips disabled sites', () => {
    const site = makeSite()
    const off = makeSite()
    updateSite(off.id, { enabled: false })
    rollup(site.id, dayKey(10), 50, 60)
    const rows = getFleetDailyPerformance(7)
    expect(rows.map((r) => r.siteId)).toEqual([site.id])
    expect(rows[0]!.days.every((d) => d.checks === 0)).toBe(true)
  })
})
