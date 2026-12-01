import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { createServer as createHttpsServer, type Server as HttpsServer } from 'node:https'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setTrustedRootsForTesting } from '../../server/utils/checks/aiaChain'
import { httpCheck } from '../../server/utils/checks/httpCheck'
import { createSeoFetch } from '../../server/utils/seo/fetch'
import { probeSubdomain } from '../../server/utils/subdomains'

/**
 * A server that sends only its leaf (no intermediate), with the intermediate downloadable
 * from the leaf's AIA "CA Issuers" URL — the kam.illinois.edu situation in miniature.
 */

let dir: string
let aiaServer: Server
let aiaPort: number
let aiaHits = 0
let serveWrongIssuer = false
let tlsServer: HttpsServer
let base: string

function openssl(...args: string[]) {
  execFileSync('openssl', args, { cwd: dir, stdio: 'pipe' })
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'aia-test-'))

  aiaServer = createServer((req, res) => {
    aiaHits += 1
    const file = serveWrongIssuer ? 'other.der' : 'int.der'
    res.writeHead(200, { 'content-type': 'application/pkix-cert' })
    res.end(readFileSync(join(dir, file)))
  })
  await new Promise<void>((resolve) => aiaServer.listen(0, '127.0.0.1', resolve))
  aiaPort = (aiaServer.address() as AddressInfo).port

  writeFileSync(
    join(dir, 'ext.cnf'),
    [
      '[ca]',
      'basicConstraints=critical,CA:TRUE',
      'keyUsage=critical,keyCertSign,cRLSign',
      '[leaf]',
      'basicConstraints=CA:FALSE',
      'subjectAltName=IP:127.0.0.1',
      `authorityInfoAccess=caIssuers;URI:http://127.0.0.1:${aiaPort}/int.der`,
      '',
    ].join('\n'),
  )
  const key = (name: string) => openssl('genpkey', '-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256', '-out', `${name}.key`)
  for (const n of ['root', 'int', 'other', 'leaf']) key(n)

  openssl('req', '-x509', '-new', '-key', 'root.key', '-subj', '/CN=Test Root', '-days', '3650', '-out', 'root.pem',
    '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign')
  for (const n of ['int', 'other']) {
    openssl('req', '-new', '-key', `${n}.key`, '-subj', '/CN=Test Intermediate', '-out', `${n}.csr`)
    // "other" claims the same name but is self-signed by its own key, so it can't link leaf → root.
    const signer = n === 'int' ? ['-CA', 'root.pem', '-CAkey', 'root.key'] : ['-signkey', `${n}.key`]
    openssl('x509', '-req', '-in', `${n}.csr`, ...signer, '-days', '3650', '-extfile', 'ext.cnf', '-extensions', 'ca',
      '-out', `${n}.pem`)
    openssl('x509', '-in', `${n}.pem`, '-outform', 'DER', '-out', `${n}.der`)
  }
  openssl('req', '-new', '-key', 'leaf.key', '-subj', '/CN=127.0.0.1', '-out', 'leaf.csr')
  openssl('x509', '-req', '-in', 'leaf.csr', '-CA', 'int.pem', '-CAkey', 'int.key', '-days', '3650',
    '-extfile', 'ext.cnf', '-extensions', 'leaf', '-out', 'leaf.pem')

  tlsServer = createHttpsServer(
    { key: readFileSync(join(dir, 'leaf.key')), cert: readFileSync(join(dir, 'leaf.pem')) }, // leaf only — no chain
    (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('<html><head><title>Chained</title></head></html>')
    },
  )
  await new Promise<void>((resolve) => tlsServer.listen(0, '127.0.0.1', resolve))
  base = `https://127.0.0.1:${(tlsServer.address() as AddressInfo).port}`
})

afterAll(async () => {
  setTrustedRootsForTesting(null)
  await new Promise<void>((resolve) => tlsServer.close(() => resolve()))
  await new Promise<void>((resolve) => aiaServer.close(() => resolve()))
  rmSync(dir, { recursive: true, force: true })
})

function resetTrust() {
  setTrustedRootsForTesting([readFileSync(join(dir, 'root.pem'), 'utf8')])
  aiaHits = 0
  serveWrongIssuer = false
}

describe('fetchMissingIntermediates', () => {
  it('fails on an incomplete chain when the option is off (default)', async () => {
    resetTrust()
    const result = await httpCheck(new URL(`${base}/`))
    expect(result.httpStatus).toBeNull()
    expect(result.error).toMatch(/unable to verify the first certificate/)
    expect(aiaHits).toBe(0)
  })

  it('downloads the intermediate via AIA, verifies, and succeeds when enabled', async () => {
    resetTrust()
    const result = await httpCheck(new URL(`${base}/`), { fetchMissingIntermediates: true })
    expect(result.error).toBeNull()
    expect(result.httpStatus).toBe(200)
    expect(result.pageTitle).toBe('Chained')
    expect(result.ssl?.valid).toBe(true)
    expect(aiaHits).toBe(1)

    // Cached per host: the next check neither fails first nor re-downloads.
    const again = await httpCheck(new URL(`${base}/`), { fetchMissingIntermediates: true })
    expect(again.httpStatus).toBe(200)
    expect(aiaHits).toBe(1)
  })

  it('keeps the original error when the fetched certificate does not chain to a trusted root', async () => {
    resetTrust()
    serveWrongIssuer = true
    const result = await httpCheck(new URL(`${base}/`), { fetchMissingIntermediates: true })
    expect(result.httpStatus).toBeNull()
    expect(result.error).toMatch(/unable to verify the first certificate/)
    expect(aiaHits).toBe(1)
  })
})

describe('fetchMissingIntermediates for the SEO crawler and subdomain scan', () => {
  it('SEO fetch fails by default and completes the chain when enabled', async () => {
    resetTrust()
    const off = await createSeoFetch()(`${base}/`)
    expect(off.status).toBe(0)
    expect(off.error).toMatch(/fetch failed/)

    const on = await createSeoFetch({ fetchMissingIntermediates: true })(`${base}/`)
    expect(on.error).toBeNull()
    expect(on.status).toBe(200)
    expect(on.body?.toString()).toContain('Chained')
    expect(aiaHits).toBe(1)
  })

  it('subdomain probe completes the chain when enabled', async () => {
    resetTrust()
    const host = new URL(base).host // 127.0.0.1:<port> — probe builds https://<host>/
    const transports = { resolve4: async () => ['127.0.0.1'], resolve6: async () => [], resolveCname: async () => [], sslCheck: async () => null }

    const off = await probeSubdomain(host, transports)
    expect(off.httpStatus).toBeNull()
    expect(off.error).toBeTruthy()

    const on = await probeSubdomain(host, transports, { fetchMissingIntermediates: true })
    expect(on.error).toBeNull()
    expect(on.httpStatus).toBe(200)
  })
})
