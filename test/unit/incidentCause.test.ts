import { describe, expect, it } from 'vitest'
import { classifyCause } from '../../shared/incidentCause'

describe('classifyCause', () => {
  it.each([
    ['Request timed out', 'timeout'],
    ['ETIMEDOUT: ETIMEDOUT, ENETUNREACH', 'timeout'],
    ['connect ECONNREFUSED 10.0.0.1:443', 'connection'],
    ['socket hang up', 'connection'],
    ['getaddrinfo ENOTFOUND tls.example.org', 'dns'],
    ["Hostname/IP does not match certificate's altnames: Host: a.test", 'ssl'],
    ['Client network socket disconnected before secure TLS connection was established', 'ssl'],
    ['HTTP 508', 'http5xx'],
    ['HTTP 404', 'http4xx'],
    ['assertion failed: missing expected text "HTTP 500 timeout"', 'assertion'],
    ['Too many redirects', 'redirect'],
    ['unreachable', 'other'],
    [null, 'other'],
  ])('%s → %s', (cause, category) => {
    expect(classifyCause(cause)).toBe(category)
  })
})
