import { beforeEach, describe, expect, it } from 'vitest'
import { makeSite, resetDb } from '../helpers/db'
import { addSiteTag, backfillTaxonomyFromTags, getDb, getSite, listHostings, getTagsForSite, listAllTagNames, updateSite } from '../../server/utils/db'
import { parseSiteSettings } from '../../server/utils/siteSettings'

beforeEach(resetDb)

describe('hosting / platform', () => {
  it('stores and returns them', () => {
    const site = makeSite({ url: 'https://a.test/' })
    expect(site.hosting).toBeNull()
    updateSite(site.id, { hosting: 'Pantheon', platform: 'Drupal' })
    expect(getSite(site.id)).toMatchObject({ hosting: 'Pantheon', platform: 'Drupal' })
  })

  it('backfills from tags, removing only the taxonomy tags', () => {
    const a = makeSite({ url: 'https://a.test/' })
    const b = makeSite({ url: 'https://b.test/' })
    for (const t of ['pantheon', 'WordPress', 'Other']) addSiteTag(a.id, t)
    addSiteTag(b.id, 'digital ocean')

    backfillTaxonomyFromTags(getDb())

    expect(getSite(a.id)).toMatchObject({ hosting: 'Pantheon', platform: 'WordPress', tags: ['Other'] })
    expect(getSite(b.id)).toMatchObject({ hosting: 'Digital Ocean', platform: null })
    expect(getTagsForSite(b.id)).toEqual([])
    expect(listAllTagNames()).toEqual(['Other'])
  })
})

describe('parseSiteSettings taxonomy', () => {
  it('normalizes case and clears empties', () => {
    expect(parseSiteSettings({ hosting: 'cpanel', platform: '' }, { partial: true })).toEqual({
      hosting: 'CPanel',
      platform: null,
    })
  })

  it('rejects unknown values', () => {
    expect(parseSiteSettings({ hosting: '  Fly   io ' }, { partial: true })).toEqual({ hosting: 'Fly io' })
    expect(() => parseSiteSettings({ hosting: 'x'.repeat(41) }, { partial: true })).toThrow()
    expect(() => parseSiteSettings({ hosting: 'unassigned' }, { partial: true })).toThrow()
    expect(() => parseSiteSettings({ platform: 'Rails' }, { partial: true })).toThrow()
  })
})

describe('added hosting names', () => {
  it('are offered once a site uses one, reuse its spelling, and go when unused', () => {
    const a = makeSite()
    const b = makeSite({ url: 'https://b.example.com' })
    updateSite(a.id, { hosting: 'Linode' })
    updateSite(b.id, { hosting: 'linode' })
    expect(getSite(b.id)!.hosting).toBe('Linode')
    expect(listHostings().filter((h) => h.toLowerCase() === 'linode')).toEqual(['Linode'])
    updateSite(a.id, { hosting: null })
    updateSite(b.id, { hosting: null })
    expect(listHostings()).not.toContain('Linode')
  })
})
