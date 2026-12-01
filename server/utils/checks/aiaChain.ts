import { X509Certificate } from 'node:crypto'
import https from 'node:https'
import { isIP } from 'node:net'
import { Readable } from 'node:stream'
import tls from 'node:tls'

/**
 * Browser-style "AIA chasing": when a server sends its leaf certificate without the
 * intermediate(s) linking it to a trusted root, browsers download the missing issuer from
 * the URL in the leaf's Authority Information Access extension ("CA Issuers"). Node, curl
 * and most other non-browser clients don't, so such sites look down to the monitor while
 * working fine in a browser. This module does the same chase, opt-in per site.
 *
 * Fetched certificates are only used after verifying, signature by signature, that they
 * link the leaf to a root that is already trusted — so a fetched certificate can complete a
 * chain but never add trust of its own.
 */

/** OpenSSL verify codes that mean "a certificate between the leaf and a trusted root is missing". */
const MISSING_ISSUER_CODES = new Set([
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
])

const MAX_CHAIN_DEPTH = 4
const MAX_CERT_BYTES = 64 * 1024
const ISSUER_CACHE_TTL_MS = 24 * 60 * 60 * 1000
/** Re-check per host periodically, so a renewed leaf or a fixed server is picked up. */
const HOST_CACHE_TTL_MS = 12 * 60 * 60 * 1000

let rootPemsOverride: string[] | null = null
let rootCertsCache: { pems: string[]; certs: X509Certificate[] } | null = null

const issuerByUrl = new Map<string, { cert: X509Certificate; at: number }>()
const intermediatesByHost = new Map<string, { pems: string[]; at: number }>()

/** Matches node:https errors directly and fetch()'s `TypeError('fetch failed', { cause })` wrapper. */
export function isMissingIntermediateError(err: unknown): boolean {
  for (let e = err as { code?: unknown; cause?: unknown } | null, i = 0; e && i < 3; e = e.cause as typeof e, i++) {
    if (typeof e.code === 'string' && MISSING_ISSUER_CODES.has(e.code)) return true
  }
  return false
}

/** The CA list Node would use by default (bundled roots plus NODE_EXTRA_CA_CERTS / system, as configured). */
export function trustedRootPems(): string[] {
  if (rootPemsOverride) return rootPemsOverride
  return typeof tls.getCACertificates === 'function' ? tls.getCACertificates('default') : [...tls.rootCertificates]
}

/** True only when tests have replaced the trust store — the request then has to pass `ca` explicitly. */
export function hasRootOverride(): boolean {
  return rootPemsOverride !== null
}

/** Test hook: trust exactly these roots instead of Node's default store. Pass null to restore. */
export function setTrustedRootsForTesting(pems: string[] | null): void {
  rootPemsOverride = pems
  rootCertsCache = null
  issuerByUrl.clear()
  intermediatesByHost.clear()
}

function trustedRoots(): X509Certificate[] {
  const pems = trustedRootPems()
  if (rootCertsCache?.pems === pems) return rootCertsCache.certs
  const certs: X509Certificate[] = []
  for (const pem of pems) {
    try {
      certs.push(new X509Certificate(pem))
    } catch {
      // skip anything unparseable in the store
    }
  }
  rootCertsCache = { pems, certs }
  return certs
}

function isIssuedBy(cert: X509Certificate, issuer: X509Certificate): boolean {
  try {
    return cert.checkIssued(issuer) && cert.verify(issuer.publicKey)
  } catch {
    return false
  }
}

/** First "CA Issuers" http(s) URL from the certificate's AIA extension, if any. */
export function caIssuersUrl(cert: X509Certificate): string | null {
  const info = cert.infoAccess
  if (!info) return null
  for (const line of info.split('\n')) {
    const match = /^CA Issuers - URI:(\S+)/.exec(line.trim())
    if (!match) continue
    try {
      const url = new URL(match[1]!)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString()
    } catch {
      // ignore malformed URI
    }
  }
  return null
}

async function downloadIssuer(url: string, timeoutMs: number): Promise<X509Certificate | null> {
  const cached = issuerByUrl.get(url)
  if (cached && Date.now() - cached.at < ISSUER_CACHE_TTL_MS) return cached.cert
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' })
    if (!res.ok) return null
    const declared = Number(res.headers.get('content-length') || 0)
    if (declared > MAX_CERT_BYTES) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length === 0 || buf.length > MAX_CERT_BYTES) return null
    // Accepts DER or PEM. PKCS#7 bundles (.p7c) are rare for CA Issuers and aren't handled.
    const cert = new X509Certificate(buf)
    issuerByUrl.set(url, { cert, at: Date.now() })
    return cert
  } catch {
    return null
  }
}

function fetchLeaf(host: string, port: number, timeoutMs: number): Promise<X509Certificate | null> {
  return new Promise((resolve) => {
    let done = false
    const finish = (cert: X509Certificate | null) => {
      if (done) return
      done = true
      socket.destroy()
      resolve(cert)
    }
    const socket = tls.connect(
      { host, port, ...(isIP(host) ? {} : { servername: host }), rejectUnauthorized: false, timeout: timeoutMs },
      () =>
        finish(socket.getPeerX509Certificate() ?? null),
    )
    socket.on('error', () => finish(null))
    socket.on('timeout', () => finish(null))
  })
}

/**
 * Walk the leaf's AIA links up to a trusted root. Returns the fetched intermediates as PEM
 * (leaf-most first), or null when the chain can't be completed and verified.
 */
export async function resolveMissingIntermediates(
  host: string,
  port: number,
  timeoutMs: number,
): Promise<string[] | null> {
  const leaf = await fetchLeaf(host, port, timeoutMs)
  if (!leaf) return null
  const roots = trustedRoots()
  const chain: X509Certificate[] = []
  let current = leaf
  for (let depth = 0; depth < MAX_CHAIN_DEPTH; depth++) {
    if (roots.some((root) => isIssuedBy(current, root))) {
      return chain.length ? chain.map((c) => c.toString()) : null
    }
    const url = caIssuersUrl(current)
    if (!url) return null
    const issuer = await downloadIssuer(url, timeoutMs)
    if (!issuer || !issuer.ca || !isIssuedBy(current, issuer)) return null
    chain.push(issuer)
    current = issuer
  }
  return null
}

export function getCachedIntermediates(hostKey: string): string[] | null {
  const hit = intermediatesByHost.get(hostKey)
  if (!hit) return null
  if (Date.now() - hit.at >= HOST_CACHE_TTL_MS) {
    intermediatesByHost.delete(hostKey)
    return null
  }
  return hit.pems
}

export function rememberIntermediates(hostKey: string, pems: string[]): void {
  intermediatesByHost.set(hostKey, { pems, at: Date.now() })
}

/** Trust store plus any intermediates cached for this host, or undefined when nothing is cached. */
export function caWithCachedIntermediates(hostKey: string): string[] | undefined {
  const cached = getCachedIntermediates(hostKey)
  return cached ? [...trustedRootPems(), ...cached] : undefined
}

export function forgetIntermediates(hostKey: string): void {
  intermediatesByHost.delete(hostKey)
}

/**
 * Run `attempt` against `url`, completing a missing intermediate chain via AIA if it fails for
 * that reason. `attempt` receives the CA list to trust, or undefined for Node's defaults. Hosts
 * already known to need help start straight from the cached intermediates.
 */
export async function withMissingIntermediates<T>(
  url: URL,
  timeoutMs: number,
  attempt: (ca: string[] | undefined) => Promise<T>,
): Promise<T> {
  const baseCa = hasRootOverride() ? trustedRootPems() : undefined
  if (url.protocol !== 'https:') return attempt(undefined)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const port = url.port ? Number(url.port) : 443
  const key = `${host}:${port}`
  try {
    return await attempt(caWithCachedIntermediates(key) ?? baseCa)
  } catch (err) {
    if (!isMissingIntermediateError(err)) throw err
    forgetIntermediates(key)
    const intermediates = await resolveMissingIntermediates(host, port, timeoutMs).catch(() => null)
    if (!intermediates) throw err
    rememberIntermediates(key, intermediates)
    return attempt([...trustedRootPems(), ...intermediates])
  }
}

const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304])

/**
 * `fetch(url, init)` with redirects left manual, trusting `ca` when given. The global fetch can't
 * take a CA list without an undici dispatcher, so the `ca` path goes through node:https and wraps
 * the reply in a standard Response — callers treat both the same.
 */
export function fetchTrusting(
  url: string,
  init: { method?: string; headers?: Record<string, string>; signal?: AbortSignal },
  ca: string[] | undefined,
): Promise<Response> {
  if (!ca || !url.startsWith('https:')) return fetch(url, { ...init, redirect: 'manual' })
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: init.method ?? 'GET', headers: init.headers, ca, signal: init.signal }, (res) => {
      const headers = new Headers()
      for (const [k, v] of Object.entries(res.headers)) {
        if (Array.isArray(v)) for (const item of v) headers.append(k, item)
        else if (v !== undefined) headers.set(k, v)
      }
      const status = res.statusCode ?? 0
      if (NULL_BODY_STATUSES.has(status) || status < 200 || status > 599) {
        res.resume()
        resolve(new Response(null, { status: status >= 200 && status <= 599 ? status : 502, headers }))
        return
      }
      resolve(new Response(Readable.toWeb(res) as ReadableStream<Uint8Array>, { status, headers }))
    })
    req.on('error', reject)
    req.end()
  })
}
