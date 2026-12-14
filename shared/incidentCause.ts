/**
 * Sorts incident cause text (see runCheck: `HTTP <status>`, `assertion failed: …` or the request
 * error message) into categories. The JS and SQL forms are generated from one rule list so the
 * panels and the list filter always agree. The first matching rule wins; matching ignores case.
 */
export type CauseCategory =
  | 'assertion'
  | 'http5xx'
  | 'http4xx'
  | 'redirect'
  | 'dns'
  | 'timeout'
  | 'ssl'
  | 'connection'
  | 'other'

interface CauseRule {
  category: Exclude<CauseCategory, 'other'>
  /** Match the start of the cause rather than anywhere in it. */
  prefix?: boolean
  patterns: string[]
}

const RULES: CauseRule[] = [
  // Assertion and HTTP causes first: an assertion's text can mention anything.
  { category: 'assertion', prefix: true, patterns: ['assertion failed:'] },
  { category: 'http5xx', prefix: true, patterns: ['http 5'] },
  { category: 'http4xx', prefix: true, patterns: ['http 4'] },
  { category: 'redirect', patterns: ['too many redirects'] },
  { category: 'dns', patterns: ['enotfound', 'eai_again', 'getaddrinfo'] },
  { category: 'timeout', patterns: ['timed out', 'etimedout', 'timeout'] },
  { category: 'ssl', patterns: ['certificate', 'cert_', 'ssl', 'tls'] },
  {
    category: 'connection',
    patterns: ['econnrefused', 'econnreset', 'enetunreach', 'ehostunreach', 'epipe', 'socket hang up', 'aborted'],
  },
]

export const CAUSE_LABELS: Record<CauseCategory, string> = {
  timeout: 'Timeout',
  dns: 'DNS',
  ssl: 'SSL/TLS',
  connection: 'Connection',
  http5xx: 'HTTP 5xx',
  http4xx: 'HTTP 4xx',
  assertion: 'Content assertion',
  redirect: 'Redirect loop',
  other: 'Other',
}

export const CAUSE_CATEGORIES = Object.keys(CAUSE_LABELS) as CauseCategory[]

export function isCauseCategory(value: unknown): value is CauseCategory {
  return typeof value === 'string' && Object.hasOwn(CAUSE_LABELS, value)
}

export function classifyCause(cause: string | null): CauseCategory {
  const text = (cause ?? '').toLowerCase()
  const rule = RULES.find((r) => r.patterns.some((p) => (r.prefix ? text.startsWith(p) : text.includes(p))))
  return rule?.category ?? 'other'
}

/** A SQL `CASE` expression over `column` yielding the same category as `classifyCause`. */
export function causeCategorySql(column: string): string {
  const like = (pattern: string, prefix?: boolean) =>
    `${column} LIKE '${prefix ? '' : '%'}${pattern.replace(/[%_\\]/g, '\\$&')}%' ESCAPE '\\'`
  const whens = RULES.map((r) => `WHEN ${r.patterns.map((p) => like(p, r.prefix)).join(' OR ')} THEN '${r.category}'`)
  return `CASE ${whens.join(' ')} ELSE 'other' END`
}
