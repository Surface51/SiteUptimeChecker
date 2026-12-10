import { beforeEach, describe, expect, it } from 'vitest'
import { makeSite, resetDb } from '../helpers/db'
import { htmlForDiff } from '../../server/utils/checks/contentDiff'
import {
  getDb,
  getNotification,
  getSiteSecrets,
  insertContentSnapshot,
  insertNotification,
  pruneContentSnapshots,
  setSiteBodyChunks,
} from '../../server/utils/db'
import { buildNotificationIncident } from '../../server/utils/notificationIncident'

beforeEach(resetDb)

const BEFORE = '<html><body><h1>Welcome</h1><p>Opening hours 9-5</p></body></html>'
const AFTER =
  '<html><head><script src="https://evil.example/x.js"></script></head><body><h1>Hacked</h1><p>Opening hours 9-5</p></body></html>'

function contentNotification(siteId: number, withSnapshot: boolean) {
  const id = insertNotification({
    siteId,
    type: 'content_changed',
    message: 'changed',
    context: { kind: 'content', percent: 60, bodyHash: 'abc' },
  })!
  if (withSnapshot) {
    insertContentSnapshot({
      notificationId: id,
      siteId,
      beforeHtml: htmlForDiff(BEFORE),
      afterHtml: htmlForDiff(AFTER),
      beforeCheckId: null,
      afterCheckId: null,
    })
  }
  return getNotification(id)!
}

describe('content-change evidence', () => {
  it('stores the snapshot alongside the reference chunks', () => {
    const site = makeSite()
    setSiteBodyChunks(site.id, ['aa', 'bb'], htmlForDiff(BEFORE))
    expect(getSiteSecrets(site.id)).toMatchObject({ bodyChunks: ['aa', 'bb'], bodySnapshot: htmlForDiff(BEFORE) })
  })

  it('returns a diff, red flags and history for an alert with a snapshot', async () => {
    const site = makeSite()
    const n = contentNotification(site.id, true)
    const { contentEvidence } = await buildNotificationIncident(n, { logSlug: null, url: site.url })

    expect(contentEvidence).not.toBeNull()
    expect(contentEvidence!.hasSnapshot).toBe(true)
    const lines = contentEvidence!.diff!.hunks.flatMap((h) => h.lines)
    expect(lines).toContain('-<h1>Welcome</h1>')
    expect(lines).toContain('+<h1>Hacked</h1>')
    expect(contentEvidence!.summary!.signals[0]).toMatchObject({ severity: 'red', kind: 'script_src' })
    expect(contentEvidence!.history.map((h) => h.id)).toEqual([n.id])
  })

  it('degrades to chart and history only for alerts from before snapshots', async () => {
    const site = makeSite()
    const n = contentNotification(site.id, false)
    const { contentEvidence } = await buildNotificationIncident(n, { logSlug: null, url: site.url })
    expect(contentEvidence).toMatchObject({ hasSnapshot: false, diff: null, summary: null })
    expect(contentEvidence!.screenshots.pending).toBe(false)
  })

  it('prunes old snapshots and reports which notifications they belonged to', () => {
    const site = makeSite()
    const n = contentNotification(site.id, true)
    getDb().prepare(`UPDATE content_snapshots SET created_at = datetime('now', '-100 days')`).run()
    expect(pruneContentSnapshots(90)).toEqual([n.id])
    expect(pruneContentSnapshots(90)).toEqual([])
  })
})
