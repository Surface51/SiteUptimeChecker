import { beforeEach, describe, expect, it } from 'vitest'
import { makeSite, resetDb } from '../helpers/db'
import { getDb, getIncidentTimeline, insertMaintenanceWindow } from '../../server/utils/db'

beforeEach(resetDb)

const sqlAgo = (days: number) => new Date(Date.now() - days * 86400_000).toISOString().slice(0, 19).replace('T', ' ')

function incident(siteId: number, startDaysAgo: number, endDaysAgo: number | null) {
  getDb()
    .prepare('INSERT INTO incidents (site_id, started_at, ended_at, cause) VALUES (?, ?, ?, ?)')
    .run(siteId, sqlAgo(startDaysAgo), endDaysAgo === null ? null : sqlAgo(endDaysAgo), 'test')
}

describe('getIncidentTimeline', () => {
  it('includes incidents overlapping the window, open ones, and excludes older ones', () => {
    const site = makeSite()
    incident(site.id, 40, 39) // ended before the window
    incident(site.id, 35, 25) // started before, ended inside → overlaps
    incident(site.id, 3, 2.9)
    incident(site.id, 1, null) // open
    const t = getIncidentTimeline({}, 30)
    expect(t.incidents).toHaveLength(3)
    expect(t.incidents.some((i) => i.endedAt === null)).toBe(true)
    expect(t.from < t.to).toBe(true)
  })

  it('applies the list filters', () => {
    const a = makeSite()
    const b = makeSite()
    incident(a.id, 2, 1.9)
    incident(b.id, 2, null)
    expect(getIncidentTimeline({ siteId: a.id }, 30).incidents.map((i) => i.siteId)).toEqual([a.id])
    expect(getIncidentTimeline({ status: 'open' }, 30).incidents.map((i) => i.siteId)).toEqual([b.id])
  })

  it('returns maintenance windows overlapping the window but not future ones', () => {
    const site = makeSite()
    const iso = (days: number) => new Date(Date.now() - days * 86400_000).toISOString()
    insertMaintenanceWindow({ siteId: site.id, startsAt: iso(5), endsAt: iso(4.9), reason: 'deploy' })
    insertMaintenanceWindow({ siteId: site.id, startsAt: iso(60), endsAt: iso(59), reason: 'old' })
    insertMaintenanceWindow({ siteId: site.id, startsAt: iso(-1), endsAt: iso(-2), reason: 'future' })
    const t = getIncidentTimeline({}, 30)
    expect(t.maintenance.map((m) => m.reason)).toEqual(['deploy'])
  })

  it('uses an explicit window, keeping incidents that overlap it', () => {
    const site = makeSite()
    incident(site.id, 50, 49) // before
    incident(site.id, 41, 39) // runs into it
    incident(site.id, 35, 34)
    incident(site.id, 5, 4) // after
    const t = getIncidentTimeline({ from: sqlAgo(40), to: sqlAgo(30) }, 30)
    expect(t.incidents).toHaveLength(2)
    expect(t.to < sqlAgo(29)).toBe(true)
  })

  it('reaches back to the first incident for "all"', () => {
    const site = makeSite()
    incident(site.id, 400, 399)
    incident(site.id, 1, 0.9)
    const t = getIncidentTimeline({}, 'all')
    expect(t.incidents).toHaveLength(2)
    expect(t.from).toBe(t.incidents[1]!.startedAt)
  })
})
