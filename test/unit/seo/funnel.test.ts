import { describe, expect, it } from 'vitest'
import { buildSeoFunnel } from '../../../server/utils/seo/overview'
import type { SeoIssue, SeoPage } from '#shared/types'

function page(url: string, over: Partial<SeoPage> = {}): SeoPage {
  return {
    url,
    status: 200,
    redirectHops: 0,
    responseMs: 100,
    title: 't',
    description: 'd',
    canonical: null,
    robots: null,
    h1Count: 1,
    inSitemap: true,
    depth: 1,
    ...over,
  }
}

const issue = (url: string, severity: SeoIssue['severity']): SeoIssue => ({
  url,
  code: 'title_missing',
  severity,
  detail: null,
  sourceUrl: null,
})

describe('buildSeoFunnel', () => {
  it('narrows crawled → 200 → indexable → clean', () => {
    const pages = [
      page('https://a.test/'),
      page('https://a.test/404', { status: 404 }),
      page('https://a.test/hidden', { robots: 'noindex, follow' }),
      page('https://a.test/dupe', { canonical: 'https://a.test/' }),
      page('https://a.test/self', { canonical: 'https://a.test/self/' }), // trailing slash = self
      page('https://a.test/warned'),
      page('https://a.test/info-only'),
    ]
    const issues = [issue('https://a.test/warned', 'warn'), issue('https://a.test/info-only', 'info')]
    expect(buildSeoFunnel(12, pages, issues)).toEqual({ sitemapUrls: 12, crawled: 7, ok: 6, indexable: 4, clean: 3 })
  })
})
