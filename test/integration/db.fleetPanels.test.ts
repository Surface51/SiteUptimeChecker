import { beforeEach, describe, expect, it } from 'vitest'
import { makeSite, resetDb } from '../helpers/db'
import {
  getDb,
  getFleetDailyPerformance,
  getFleetEvents,
  getFleetHourlyP95,
  getFleetLighthouse,
  getFleetPhaseAverages,
  getFleetStatusHours,
  getSite,
  updateSite,
} from '../../server/utils/db'
import { parseSiteSettings } from '../../server/utils/siteSettings'

beforeEach(resetDb)

const dayKey = (offset: number) => new Date(Date.now() - offset * 86400 * 1000).toISOString().slice(0, 10)

describe('getFleetDailyPerformance comparisons', () => {
  it('summarises the window before the range and the last two weeks', () => {
    const site = makeSite()
    const add = getDb().prepare(
      `INSERT INTO daily_uptime (site_id, day, total_checks, up_checks, degraded_checks, down_checks, avg_ms, p50_ms, p95_ms, max_ms)
       VALUES (?, ?, 10, 10, 0, 0, ?, ?, ?, ?)`,
    )
    add.run(site.id, dayKey(8), 100, 100, 300, 300)
    add.run(site.id, dayKey(1), 200, 200, 600, 600)
    const [row] = getFleetDailyPerformance(7)
    expect(row!.days).toHaveLength(7)
    expect(row!.prev).toMatchObject({ p95Ms: 300, avgMs: 100, daysWithData: 1 })
    expect(row!.week).toEqual({ currentP95Ms: 600, prevP95Ms: 300 })
  })
})

describe('getFleetPhaseAverages', () => {
  it('turns cumulative timings into phases and skips failed checks', () => {
    const site = makeSite()
    const add = getDb().prepare(
      `INSERT INTO checks (site_id, status, time_dns, time_tcp, time_tls, time_ttfb, time_total) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    add.run(site.id, 'up', 10, 30, 60, 200, 250)
    add.run(site.id, 'down', 999, 999, 999, 999, 999)
    expect(getFleetPhaseAverages(7)).toEqual([
      { siteId: site.id, checks: 1, dns: 10, tcp: 20, tls: 30, wait: 140, transfer: 50 },
    ])
  })

  it('counts no TLS time for plain HTTP', () => {
    const site = makeSite()
    getDb()
      .prepare(`INSERT INTO checks (site_id, status, time_dns, time_tcp, time_ttfb, time_total) VALUES (?, 'up', 5, 15, 100, 100)`)
      .run(site.id)
    expect(getFleetPhaseAverages(7)[0]).toMatchObject({ tls: 0, wait: 85, transfer: 0 })
  })
})

describe('getFleetLighthouse', () => {
  it('carries the latest score forward, including one from before the range', () => {
    const site = makeSite()
    const add = getDb().prepare(
      `INSERT INTO lighthouse_reports (site_id, measured_at, form_factor, performance, lcp, error) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    add.run(site.id, `${dayKey(30)} 10:00:00`, 'mobile', 40, 5000, null)
    add.run(site.id, `${dayKey(1)} 10:00:00`, 'mobile', 90, 2000, null)
    add.run(site.id, `${dayKey(0)} 00:00:00`, 'mobile', null, null, 'timed out')
    add.run(site.id, `${dayKey(0)} 00:00:00`, 'desktop', 10, 100, null)
    const [row] = getFleetLighthouse(7, 'mobile').sites
    expect(row!.scores).toEqual([40, 40, 40, 40, 40, 90, 90])
    expect(row!.vitals!.lcp).toBe(2000)
  })
})

describe('getFleetHourlyP95', () => {
  it('buckets by UTC weekday and hour', () => {
    const site = makeSite()
    const day = dayKey(1)
    const add = getDb().prepare(`INSERT INTO checks (site_id, status, checked_at, time_total) VALUES (?, 'up', ?, ?)`)
    add.run(site.id, `${day} 03:00:00`, 100)
    add.run(site.id, `${day} 03:30:00`, 400)
    add.run(site.id, `${day} 04:00:00`, 50)
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
    expect(getFleetHourlyP95(7)).toEqual([
      {
        siteId: site.id,
        cells: [
          { cell: weekday * 24 + 3, p95Ms: 400 },
          { cell: weekday * 24 + 4, p95Ms: 50 },
        ],
      },
    ])
  })
})

describe('getFleetEvents', () => {
  it('returns incidents and maintenance in range, clipped to its first day', () => {
    const site = makeSite()
    const incident = getDb().prepare('INSERT INTO incidents (site_id, started_at, ended_at, cause) VALUES (?, ?, ?, ?)')
    incident.run(site.id, `${dayKey(20)} 00:00:00`, null, 'still down')
    incident.run(site.id, `${dayKey(20)} 00:00:00`, `${dayKey(19)} 00:00:00`, 'long gone')
    getDb()
      .prepare('INSERT INTO maintenance_windows (site_id, starts_at, ends_at, reason) VALUES (?, ?, ?, ?)')
      .run(site.id, `${dayKey(2)}T01:00:00.000Z`, `${dayKey(2)}T02:00:00.000Z`, 'upgrade')
    expect(getFleetEvents(7)).toEqual([
      { siteId: site.id, type: 'incident', date: dayKey(6), label: 'still down' },
      { siteId: site.id, type: 'maintenance', date: dayKey(2), label: 'upgrade' },
    ])
  })
})

describe('performance budgets', () => {
  it('saves, clears and validates them', () => {
    const site = makeSite()
    updateSite(site.id, parseSiteSettings({ budgetP95Ms: 800, budgetLighthouse: '90' }, { partial: true }))
    expect(getSite(site.id)).toMatchObject({ budgetP95Ms: 800, budgetLighthouse: 90 })
    updateSite(site.id, parseSiteSettings({ budgetP95Ms: null }, { partial: true }))
    expect(getSite(site.id)).toMatchObject({ budgetP95Ms: null, budgetLighthouse: 90 })
    expect(() => parseSiteSettings({ budgetLighthouse: 101 }, { partial: true })).toThrow()
  })
})

describe('getFleetStatusHours', () => {
  it('keeps the worst status per site and hour, within the window', () => {
    const site = makeSite()
    const add = getDb().prepare(`INSERT INTO checks (site_id, status, checked_at) VALUES (?, ?, datetime('now', ?))`)
    add.run(site.id, 'up', '-0 seconds')
    add.run(site.id, 'down', '-0 seconds')
    add.run(site.id, 'degraded', '-0 seconds')
    add.run(site.id, 'down', '-30 hours')
    const cells = getFleetStatusHours(24)
    expect(cells).toHaveLength(1)
    expect(cells[0]).toMatchObject({ siteId: site.id, status: 'down' })
  })
})
