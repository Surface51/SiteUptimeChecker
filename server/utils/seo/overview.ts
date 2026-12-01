import type { SeoFunnel, SeoIssue, SeoIssueGroup, SeoOverview, SeoPage, Site } from '#shared/types'
import { getLatestSeoCrawl, getSeoState, listSeoCrawls, listSeoIssues, listSeoPages } from '../db'
import { getSeoCrawlJob } from './scheduler'

const SEVERITY_ORDER = { error: 0, warn: 1, info: 2 } as const

const stripSlash = (u: string) => u.replace(/\/+$/, '')

/**
 * Crawled → 200 OK → indexable (no noindex, canonical absent or self) → clean (no error/warn
 * issue on the page). Each stage is a subset of the previous one, so it reads as a funnel.
 */
export function buildSeoFunnel(sitemapUrls: number, pages: SeoPage[], issues: SeoIssue[]): SeoFunnel {
  const flagged = new Set(issues.filter((i) => i.severity !== 'info').map((i) => stripSlash(i.url)))
  const ok = pages.filter((p) => p.status === 200)
  const indexable = ok.filter(
    (p) => !/noindex/i.test(p.robots ?? '') && (!p.canonical || stripSlash(p.canonical) === stripSlash(p.url)),
  )
  const clean = indexable.filter((p) => !flagged.has(stripSlash(p.url)))
  return { sitemapUrls, crawled: pages.length, ok: ok.length, indexable: indexable.length, clean: clean.length }
}

/** Everything the SEO tab renders in one call. */
export function buildSeoOverview(site: Site): SeoOverview {
  const latestCrawl = getLatestSeoCrawl(site.id)
  const groups = new Map<string, SeoIssueGroup>()
  const issues = latestCrawl ? listSeoIssues(latestCrawl.id) : []
  if (latestCrawl) {
    for (const issue of issues) {
      const key = `${issue.severity}:${issue.code}`
      const g = groups.get(key) ?? { code: issue.code, severity: issue.severity, count: 0, issues: [] }
      g.count++
      g.issues.push(issue)
      groups.set(key, g)
    }
  }
  const sorted = [...groups.values()].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.count - a.count || a.code.localeCompare(b.code),
  )
  const trend = listSeoCrawls(site.id)
    .filter((c) => !c.error)
    .reverse()
    .map((c) => ({
      crawlId: c.id,
      startedAt: c.startedAt,
      error: c.issueCounts.error ?? 0,
      warn: c.issueCounts.warn ?? 0,
      info: c.issueCounts.info ?? 0,
    }))
  return {
    enabled: site.seoEnabled,
    state: getSeoState(site.id),
    latestCrawl,
    groups: sorted,
    trend,
    job: getSeoCrawlJob(site.id),
    funnel:
      latestCrawl && !latestCrawl.error
        ? buildSeoFunnel(latestCrawl.sitemapUrls, listSeoPages(latestCrawl.id), issues)
        : null,
  }
}
