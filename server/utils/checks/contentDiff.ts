import { createHash } from 'node:crypto'
import { parse as parseHtml, type HTMLElement } from 'node-html-parser'
import type { ContentChangeSummary, InjectionSignal } from '#shared/types'

/**
 * Content-change detection for the defacement watch. A whole-body hash is useless on a real site
 * (a CMS changes bytes every request), so instead the normalised body is cut into fixed chunks,
 * each hashed, and the change ratio is the fraction of chunks that differ from a stored
 * reference. Only a ratio above the site's sensitivity raises an alert.
 *
 * Pure — the caller owns reading and writing the stored reference.
 */

const CHUNK_BYTES = 1024
const HASH_PREFIX = 8

/** Lowercase, drop HTML comments, collapse whitespace runs — removes the churn that isn't content. */
export function normaliseBody(body: string): string {
  return body
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Short hex digest of the whole normalised body — stored per check so the log can show it changed. */
export function bodyHashOf(body: string): string {
  return createHash('sha256').update(normaliseBody(body)).digest('hex').slice(0, 16)
}

/** Per-chunk hash list of the normalised body — the content-watch reference. */
export function chunkHashes(body: string): string[] {
  const norm = normaliseBody(body)
  const out: string[] = []
  for (let i = 0; i < norm.length; i += CHUNK_BYTES) {
    out.push(
      createHash('sha256').update(norm.slice(i, i + CHUNK_BYTES)).digest('hex').slice(0, HASH_PREFIX),
    )
  }
  return out
}

export interface ContentChange {
  /** 0..1 — share of chunks that differ, length change included. */
  ratio: number
  /** ratio as a rounded percentage, for messages. */
  percent: number
}

/** Compare a fresh chunk list against the reference. */
export function compareChunks(reference: string[], current: string[]): ContentChange {
  const max = Math.max(reference.length, current.length)
  if (max === 0) return { ratio: 0, percent: 0 }
  let differing = 0
  for (let i = 0; i < max; i++) {
    if (reference[i] !== current[i]) differing++
  }
  const ratio = differing / max
  return { ratio, percent: Math.round(ratio * 100) }
}

// ---------- diff snapshots ----------

/** The most diff-ready HTML kept per site / per alert; matches the deep body scan. */
export const SNAPSHOT_MAX_BYTES = 262_144

/**
 * HTML reshaped for a readable line diff: comments dropped, one tag per line, lines trimmed and
 * blank ones removed. Case is kept (unlike `normaliseBody`) because the diff is for people.
 * Minified HTML would otherwise be one enormous line that always "changes".
 */
export function htmlForDiff(body: string): string {
  return body
    .slice(0, SNAPSHOT_MAX_BYTES)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s*</g, '>\n<')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

interface PageFeatures {
  scriptSrcs: Set<string>
  inlineScripts: Map<string, string>
  iframes: Set<string>
  linkHosts: Set<string>
  hiddenLinkBlocks: Map<string, string>
  metaRefresh: Set<string>
  words: number
}

const HIDDEN_STYLE = /(display\s*:\s*none|visibility\s*:\s*hidden|left\s*:\s*-\d{3,}px|font-size\s*:\s*0)/i
const OBFUSCATION = /\b(eval\s*\(|atob\s*\(|document\.write\s*\(|String\.fromCharCode|unescape\s*\()/

function shortHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 10)
}

function hostOf(url: string, pageHost: string | null): string | null {
  try {
    const host = new URL(url, pageHost ? `https://${pageHost}/` : undefined).hostname.toLowerCase()
    return host || null
  } catch {
    return null
  }
}

function bareHost(host: string): string {
  return host.replace(/^www\./, '')
}

function features(html: string, pageHost: string | null): PageFeatures {
  const root = parseHtml(html, { comment: false, blockTextElements: { script: true, style: true } })
  const out: PageFeatures = {
    scriptSrcs: new Set(),
    inlineScripts: new Map(),
    iframes: new Set(),
    linkHosts: new Set(),
    hiddenLinkBlocks: new Map(),
    metaRefresh: new Set(),
    words: 0,
  }

  for (const el of root.querySelectorAll('script')) {
    const src = el.getAttribute('src')
    if (src) out.scriptSrcs.add(src.trim())
    else {
      const code = el.text.trim()
      if (code) out.inlineScripts.set(shortHash(code), code)
    }
  }
  for (const el of root.querySelectorAll('iframe')) {
    const src = el.getAttribute('src')
    if (src) out.iframes.add(src.trim())
  }
  for (const el of root.querySelectorAll('a[href]')) {
    const host = hostOf(el.getAttribute('href') || '', pageHost)
    if (host && (!pageHost || bareHost(host) !== bareHost(pageHost))) out.linkHosts.add(host)
  }
  for (const el of root.querySelectorAll('[style]')) {
    if (!HIDDEN_STYLE.test(el.getAttribute('style') || '')) continue
    const links = (el as HTMLElement).querySelectorAll('a[href]')
    if (links.length === 0) continue
    const sample = links.map((a) => a.getAttribute('href')).slice(0, 3).join(', ')
    out.hiddenLinkBlocks.set(shortHash(el.toString()), `${links.length} link(s): ${sample}`)
  }
  for (const el of root.querySelectorAll('meta')) {
    if ((el.getAttribute('http-equiv') || '').toLowerCase() === 'refresh') {
      out.metaRefresh.add(el.getAttribute('content') || '')
    }
  }
  const body = root.querySelector('body') ?? root
  for (const el of body.querySelectorAll('script, style, noscript')) el.remove()
  out.words = body.structuredText.split(/\s+/).filter(Boolean).length
  return out
}

function added<T>(before: Set<T> | Map<T, unknown>, after: Set<T> | Map<T, unknown>): T[] {
  return [...after.keys()].filter((k) => !before.has(k))
}

function lineDelta(before: string, after: string): { added: number; removed: number } {
  // Multiset difference — order-insensitive, which is close enough for a headline count and cheap.
  const counts = new Map<string, number>()
  for (const line of before.split('\n')) counts.set(line, (counts.get(line) ?? 0) + 1)
  let addedCount = 0
  for (const line of after.split('\n')) {
    const n = counts.get(line) ?? 0
    if (n > 0) counts.set(line, n - 1)
    else addedCount++
  }
  let removed = 0
  for (const n of counts.values()) removed += n
  return { added: addedCount, removed }
}

function truncate(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ')
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

/**
 * What an attacker typically adds when defacing or SEO-spamming a page: new third-party scripts,
 * iframes, outbound link domains, links hidden with CSS, meta refreshes and obfuscated inline JS.
 * Only additions count — something present in `before` was already accepted as normal.
 */
export function summariseContentChange(before: string, after: string, siteUrl: string): ContentChangeSummary {
  const pageHost = hostOf(siteUrl, null)
  const a = features(before, pageHost)
  const b = features(after, pageHost)
  const signals: InjectionSignal[] = []

  for (const src of added(a.scriptSrcs, b.scriptSrcs)) {
    const host = hostOf(src, pageHost)
    const external = !!host && !!pageHost && bareHost(host) !== bareHost(pageHost)
    signals.push({
      severity: external ? 'red' : 'amber',
      kind: 'script_src',
      label: external ? `New third-party script from ${host}` : 'New first-party script',
      detail: src,
    })
  }
  for (const key of added(a.inlineScripts, b.inlineScripts)) {
    const code = b.inlineScripts.get(key)!
    const obfuscated = OBFUSCATION.test(code)
    signals.push({
      severity: obfuscated ? 'red' : 'amber',
      kind: obfuscated ? 'obfuscation' : 'inline_script',
      label: obfuscated ? 'New inline script using eval/atob/document.write' : 'New inline script',
      detail: truncate(code),
    })
  }
  for (const src of added(a.iframes, b.iframes)) {
    signals.push({ severity: 'red', kind: 'iframe', label: `New iframe (${hostOf(src, pageHost) ?? 'unknown host'})`, detail: src })
  }
  for (const host of added(a.linkHosts, b.linkHosts)) {
    signals.push({ severity: 'amber', kind: 'external_link', label: 'Links to a new external domain', detail: host })
  }
  for (const key of added(a.hiddenLinkBlocks, b.hiddenLinkBlocks)) {
    signals.push({ severity: 'red', kind: 'hidden_links', label: 'Links hidden with CSS', detail: b.hiddenLinkBlocks.get(key)! })
  }
  for (const content of added(a.metaRefresh, b.metaRefresh)) {
    signals.push({ severity: 'red', kind: 'meta_refresh', label: 'New meta refresh redirect', detail: content || '(empty)' })
  }

  signals.sort((x, y) => (x.severity === y.severity ? 0 : x.severity === 'red' ? -1 : 1))
  const lines = lineDelta(before, after)
  return {
    linesAdded: lines.added,
    linesRemoved: lines.removed,
    wordsBefore: a.words,
    wordsAfter: b.words,
    bytesBefore: Buffer.byteLength(before),
    bytesAfter: Buffer.byteLength(after),
    signals,
  }
}
