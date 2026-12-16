import type { Hosting, Platform } from './taxonomy'

export type CheckStatus = 'up' | 'degraded' | 'down'

export interface RedirectHop {
  url: string
  status: number
}

export interface SecurityHeaderResult {
  present: boolean
  value: string | null
}

export interface SecurityHeadersReport {
  headers: Record<string, SecurityHeaderResult>
  score: number
  maxScore: number
}

export interface DnsRecords {
  a: string[]
  aaaa: string[]
  resolveMs: number | null
  error: string | null
}

export interface WhoisRecord {
  id: number
  siteId: number
  checkedAt: string
  registrar: string | null
  createdDate: string | null
  updatedDate: string | null
  expiryDate: string | null
  nameServers: string[]
  statuses: string[]
  raw: string | null
  error: string | null
}

/** Fuller weekly DNS snapshot (NS/MX/TXT/CNAME/SOA/CAA), distinct from the per-check `DnsRecords` above. */
export interface DnsRecordSet {
  id: number
  siteId: number
  checkedAt: string
  a: string[]
  aaaa: string[]
  ns: string[]
  mx: string[]
  txt: string[]
  cname: string[]
  soa: string[]
  caa: string[]
  resolveMs: number | null
  error: string | null
}

/** Where a discovered subdomain came from — see server/utils/subdomains.ts. */
export type SubdomainSource = 'cert' | 'dns' | 'ct'

/**
 * One discovered subdomain of a site's root domain and its most recent status. A snapshot, not
 * a time series: `resolves`/`httpStatus`/`ssl*` reflect the last scan only, no `checks` rows are
 * written for it and no incidents/notifications are raised off it.
 */
export interface SubdomainRow {
  id: number
  siteId: number
  hostname: string
  sources: SubdomainSource[]
  firstSeenAt: string
  lastSeenAt: string
  checkedAt: string | null
  resolves: boolean
  addresses: string[]
  cname: string | null
  httpStatus: number | null
  finalUrl: string | null
  timeTotal: number | null
  sslValid: boolean | null
  sslIssuer: string | null
  sslExpiresAt: string | null
  sslDaysRemaining: number | null
  error: string | null
  ignored: boolean
}

/** When a site's subdomains were last scanned, and whether that scan found wildcard DNS (which
 * suppresses the wordlist source — see server/utils/subdomains.ts). */
export interface SubdomainScanState {
  scannedAt: string
  wildcard: boolean
}

export type BaselineMode = 'fixed' | 'adaptive'

export interface Site {
  id: number
  url: string
  name: string | null
  checkIntervalSeconds: number
  enabled: boolean
  createdAt: string
  screenshotUpdatedAt: string | null
  degradedMs: number
  expectedStatus: number | null
  tags: string[]
  /** Name of this site's folder under log-ingress/, or null if no logs are shipped for it. */
  logSlug: string | null
  /** Pinned sites float to the top of the directory dashboard. */
  pinned: boolean
  /** Hosting provider — the dashboard groups by this. */
  hosting: Hosting | null
  /** Site platform — the dashboard filters by this. */
  platform: Platform | null
  /** Performance budgets; null means none is set. */
  budgetP95Ms: number | null
  budgetLighthouse: number | null

  // --- Advanced request options (3.2) ---
  httpMethod: string
  requestHeaders: Record<string, string> | null
  requestBody: string | null
  authUser: string | null
  /** True when a stored password exists. The password itself never leaves the server. */
  hasAuthPass: boolean
  timeoutMs: number
  followRedirects: boolean
  /** Download intermediates the server omits (AIA chasing, like browsers) instead of failing TLS verification. */
  fetchMissingIntermediates: boolean
  /** Accepted-status expression, e.g. "200", "200,204", "200-299", "2xx,3xx". Null = default heuristic. */
  acceptedStatuses: string | null

  // --- Content assertions (3.1) ---
  contentExpect: string | null
  contentForbid: string | null
  contentRegex: string | null
  contentMinBytes: number | null

  // --- Adaptive response-time baseline (3.3) ---
  baselineMode: BaselineMode

  // --- Content-change watch (3.4) ---
  contentWatch: boolean
  contentWatchSensitivity: number

  // --- SLA (5) — percent target, e.g. 99.9. Null hides the SLA panel. ---
  slaTarget: number | null

  /** SEO guards on every check plus the weekly sitemap crawl (server/utils/seo/). */
  seoEnabled: boolean

  /** Per-site deviations from the global notification settings; null = follow the global ones. */
  notificationOverrides: NotificationOverrides | null
}

export interface CheckRow {
  id: number
  siteId: number
  checkedAt: string
  status: CheckStatus
  httpStatus: number | null
  error: string | null

  timeDns: number | null
  timeTcp: number | null
  timeTls: number | null
  timeTtfb: number | null
  timeTotal: number | null

  sslValid: boolean | null
  sslIssuer: string | null
  sslExpiresAt: string | null
  sslDaysRemaining: number | null

  pageTitle: string | null
  contentLength: number | null
  contentType: string | null

  redirectChain: RedirectHop[]
  securityHeaders: SecurityHeadersReport | null
  dnsRecords: DnsRecords | null
  responseHeaders: Record<string, string>

  /** A configured content assertion failed on this check — forces status 'down'. */
  assertionFailed: boolean
  /** Human description of the failed assertion, e.g. 'missing expected text "Add to cart"'. */
  assertionDetail: string | null
  /** Hash of the normalised response body — lets the check log show that content differed. */
  bodyHash: string | null
  /** The degraded threshold (ms) actually applied — fixed value, or the adaptive one. */
  degradedThresholdMs: number | null
}

export interface StatusTick {
  checkedAt: string
  status: CheckStatus
}

/** Human traffic from one country to one monitored site over the requested window. */
export interface FleetVisitorRow {
  siteId: number
  /** ISO 3166-1 alpha-2, or null when the client IP couldn't be located. */
  country: string | null
  requests: number
  visitors: number
}

export interface FleetVisitors {
  hours: number
  /** False when the log database can't be read (not set up, or detached for an ingest). */
  available: boolean
  rows: FleetVisitorRow[]
}

/** The worst check status each site had in one UTC hour. */
export interface FleetStatusHour {
  siteId: number
  /** "YYYY-MM-DD HH:00:00", UTC. */
  hour: string
  status: CheckStatus
}

export interface SiteSummary extends Site {
  latestCheck: CheckRow | null
  uptime24h: number | null
  uptime7d: number | null
  sparkline: number[]
  statusTicks: StatusTick[]
  openIncident: IncidentRow | null
  inMaintenance: boolean
  latestPerformance: number | null
  latestPerformanceDesktop: number | null

  // --- Trailing-24h response stats — see server/utils/db.ts getResponseStats. ---
  avgMs24h: number | null
  p50Ms24h: number | null
  p95Ms24h: number | null
  checkCount24h: number

  // --- Trailing-30d incident recovery — see server/utils/db.ts getIncidentSummary. ---
  incidents30d: { total: number; closed: number; recoverySeconds: number }

  // --- Domain (registrar) expiry, from the latest WHOIS snapshot. ---
  domainExpiresAt: string | null
  domainDaysRemaining: number | null
}

export interface HistoryPoint {
  checkedAt: string
  status: CheckStatus
  httpStatus: number | null
  timeTotal: number | null
  timeTtfb: number | null
  timeDns: number | null
  timeTcp: number | null
  timeTls: number | null
}

export interface IncidentRow {
  id: number
  siteId: number
  startedAt: string
  endedAt: string | null
  cause: string | null
  durationSeconds: number | null
}

/** An incident joined with its site, for the fleet-wide incidents page. */
export interface IncidentListRow extends IncidentRow {
  siteName: string | null
  siteUrl: string
  logSlug: string | null
}

export interface IncidentTotals {
  count: number
  openCount: number
  /** Mean duration of resolved incidents, seconds; null when none have resolved. */
  mttrSeconds: number | null
  totalDownSeconds: number
}

/** Totals for the filtered incidents, plus the equally long window before the chosen range. */
export interface IncidentSummary extends IncidentTotals {
  /** Null when the range is unbounded, so there is nothing to compare with. */
  previous: IncidentTotals | null
}

/** Incident and maintenance spans overlapping a time window, for the fleet incident timeline. */
export interface IncidentTimeline {
  from: string
  to: string
  incidents: IncidentListRow[]
  maintenance: (MaintenanceWindowRow & { siteName: string | null; siteUrl: string })[]
}

export interface MaintenanceWindowRow {
  id: number
  siteId: number
  startsAt: string
  endsAt: string
  reason: string | null
}

export interface DailyUptime {
  date: string
  uptime: number | null
  total: number
  /** Time-weighted downtime for the day, seconds. From incident intervals clipped to the day. */
  downSeconds: number
  /** p95 response time for the day, ms — feeds the adaptive baseline and the SLA panel. */
  p95Ms: number | null
}

/** One site-day of response-time stats for the fleet performance page. */
export interface FleetPerfDay {
  date: string
  p50Ms: number | null
  p95Ms: number | null
  avgMs: number | null
  checks: number
}

/** Per-site daily response-time series, oldest day first, one entry per day in the range. */
export interface FleetDailyPerformance {
  siteId: number
  days: FleetPerfDay[]
  /** The same figures summarised over the window of equal length just before `days`. */
  prev: PerfWindowStats
  /** Median daily p95 of the last 7 days and of the 7 before, whatever range was asked for. */
  week: { currentP95Ms: number | null; prevP95Ms: number | null }
}

/** One site's response times over a window: medians of the daily p50/p95, check-weighted average. */
export interface PerfWindowStats {
  p50Ms: number | null
  p95Ms: number | null
  avgMs: number | null
  checks: number
  /** Days in the window that had a p95. */
  daysWithData: number
}

/** Average time spent in each phase of a request, in ms. `wait` is connection ready → first byte. */
export interface FleetPhaseAverages {
  siteId: number
  checks: number
  dns: number
  tcp: number
  tls: number
  wait: number
  /** First byte → done, including any redirect hops. */
  transfer: number
}

export interface WebVitals {
  lcp: number | null
  cls: number | null
  tbt: number | null
  fcp: number | null
}

export interface FleetSiteLighthouse {
  siteId: number
  /** From the newest successful report, or null if there is none. */
  vitals: WebVitals | null
  /** Performance score as of the end of each day (latest report carried forward), oldest first. */
  scores: (number | null)[]
}

/** p95 response time per UTC weekday and hour. `cell` is weekday (0 = Sunday) * 24 + hour. */
export interface FleetHourly {
  siteId: number
  cells: { cell: number; p95Ms: number }[]
}

export type FleetEventType = 'incident' | 'maintenance' | 'content'

export interface FleetEvent {
  siteId: number
  type: FleetEventType
  /** UTC day (YYYY-MM-DD) the event started, clipped to the first day of the range. */
  date: string
  label: string
}

export interface ComparePhaseAverages {
  dns: number | null
  tcp: number | null
  tls: number | null
  ttfb: number | null
}

export interface CompareIncidentStats {
  count: number
  totalDownSeconds: number
}

export interface CompareLighthouseScores {
  performance: number | null
  accessibility: number | null
  bestPractices: number | null
  seo: number | null
}

export interface CompareRow {
  site: { id: number; name: string | null; url: string }
  uptime24h: number | null
  uptime7d: number | null
  uptime30d: number | null
  /** This month's achieved SLA %, or null when the site has no target set. */
  slaAchievedPct: number | null
  slaTarget: number | null
  avgMs: number | null
  p95Ms: number | null
  phases: ComparePhaseAverages
  incidents: CompareIncidentStats
  sslDaysRemaining: number | null
  lighthouse: CompareLighthouseScores
  series: HistoryPoint[]
}

export type NotificationType =
  | 'down'
  | 'up'
  | 'degraded'
  | 'ssl_expiring'
  | 'lighthouse_regression'
  // Domain/certificate watch — see server/utils/domainAlerts.ts and server/utils/notifications.ts.
  | 'domain_expiring'
  | 'nameservers_changed'
  | 'ssl_issuer_changed'
  | 'content_changed'
  // SEO guards and the weekly crawl — see server/utils/seo/.
  | 'seo_regression'
  // A site changing state too often to alert on each transition — see server/utils/statusAlerts.ts.
  | 'flapping'
  // Raised from ingested logs rather than from a check — see server/utils/logs/alerts.ts.
  | 'log_5xx_spike'
  | 'log_php_fatal'
  | 'log_threat_ip'

/**
 * Every `NotificationType`, kept in sync with the union above via `satisfies`: leaving a type out
 * of this array is a compile error, so the notification list API (which validates its `type` query
 * param against this array) can't silently start ignoring a new type again.
 */
export const NOTIFICATION_TYPES = [
  'down',
  'up',
  'degraded',
  'ssl_expiring',
  'lighthouse_regression',
  'domain_expiring',
  'nameservers_changed',
  'ssl_issuer_changed',
  'content_changed',
  'seo_regression',
  'flapping',
  'log_5xx_spike',
  'log_php_fatal',
  'log_threat_ip',
] as const satisfies readonly NotificationType[]

/** An absolute (ISO 8601) time window a notification's evidence should be read from. */
export interface NotificationWindow {
  from: string
  to: string
}

/**
 * Structured facts captured at the moment a notification fires, so the incident view can show the
 * actual evidence instead of re-deriving it from the prose `message`. One `kind` per family of
 * alert (see the producer noted on each): `null` on older rows inserted before this existed.
 */
export type NotificationContext =
  // server/utils/logs/alerts.ts — a secret-looking file served with a real body. `path`/`bytes`
  // are set on these; rows without them predate it and record one address's burst of 404s.
  // `ip` is the address that fetched it most, `hits` the successful fetches (or the 404 count).
  | {
      kind: 'threat_ip'
      logSlug: string
      ip: string
      hits: number
      path?: string
      bytes?: number
      window: NotificationWindow
    }
  // server/utils/logs/alerts.ts — a spike in 5xx responses or PHP fatals vs. the recent baseline.
  | {
      kind: 'log_spike'
      logSlug: string
      metric: '5xx' | 'php_fatal'
      count: number
      baselinePerHour: number
      window: NotificationWindow
    }
  // server/utils/notifications.ts — an uptime-check status transition.
  | { kind: 'check'; httpStatus: number | null; reason: string | null }
  // server/utils/notifications.ts — SSL expiry or an issuer change.
  | { kind: 'ssl'; daysRemaining?: number | null; issuerFrom?: string; issuerTo?: string }
  // server/utils/domainAlerts.ts — domain/nameserver watch.
  | { kind: 'domain'; expiryDate?: string; days?: number; nsFrom?: string[]; nsTo?: string[] }
  // server/utils/checks/index.ts — the content-diff watch.
  | { kind: 'content'; percent: number; bodyHash: string }
  // server/utils/lighthouse.ts — a Performance-score regression.
  | { kind: 'lighthouse'; formFactor: LighthouseFormFactor; previous: number; current: number }
  // server/utils/seo/guards.ts and server/utils/seo/scheduler.ts — an indexability regression.
  | { kind: 'seo'; rule: SeoAlertRule; from?: string | null; to?: string | null; crawlId?: number; codes?: string[] }

// ---------- content_changed evidence (server/utils/notificationIncident.ts) ----------

export interface InjectionSignal {
  severity: 'red' | 'amber'
  kind: 'script_src' | 'inline_script' | 'iframe' | 'external_link' | 'hidden_links' | 'meta_refresh' | 'obfuscation'
  label: string
  detail: string
}

export interface ContentChangeSummary {
  linesAdded: number
  linesRemoved: number
  wordsBefore: number
  wordsAfter: number
  bytesBefore: number
  bytesAfter: number
  signals: InjectionSignal[]
}

export interface ContentDiffHunk {
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  /** jsdiff patch lines: each starts with ' ', '+' or '-'. */
  lines: string[]
}

export interface ContentEvidence {
  /** False for alerts raised before snapshots were kept: no diff, summary or screenshots. */
  hasSnapshot: boolean
  /** False when the alert fired against a reference that had no stored HTML yet. */
  hasBefore: boolean
  diff: { hunks: ContentDiffHunk[]; truncated: boolean } | null
  summary: ContentChangeSummary | null
  screenshots: {
    before: { url: string; takenAt: string } | null
    after: { url: string; takenAt: string } | null
    /** The "after" capture is queued and not finished yet (or failed recently). */
    pending: boolean
  }
  series: {
    checkedAt: string
    status: string
    httpStatus: number | null
    timeTotal: number | null
    contentLength: number | null
    bodyHash: string | null
  }[]
  /** First check that served the alerted body hash. */
  flipCheck: { checkedAt: string; status: string; httpStatus: number | null; timeTotal: number | null } | null
  history: { id: number; createdAt: string; percent: number | null; read: boolean }[]
}

export type LighthouseFormFactor = 'mobile' | 'desktop'

export interface LighthouseReport {
  id: number
  siteId: number
  measuredAt: string
  formFactor: LighthouseFormFactor
  performance: number | null
  accessibility: number | null
  bestPractices: number | null
  seo: number | null
  fcp: number | null
  lcp: number | null
  tbt: number | null
  cls: number | null
  speedIndex: number | null
  tti: number | null
  lighthouseVersion: string | null
  error: string | null
}

export interface NotificationRow {
  id: number
  siteId: number
  siteName: string | null
  siteUrl: string
  type: NotificationType
  message: string
  createdAt: string
  read: boolean
  dismissed: boolean
  context: NotificationContext | null
  /** How loudly the client should surface this one, resolved when it was raised. */
  delivery: NotificationDelivery
}

/** How a notification is surfaced: `off` is never stored, `feed` is list-only, then toast, then desktop. */
export type NotificationDelivery = 'off' | 'feed' | 'toast' | 'desktop'

export interface NotificationTypeSetting {
  delivery: NotificationDelivery
  /** Hours before the same alert may re-fire; null = the producer's built-in default. */
  cooldownHours: number | null
}

export interface NotificationSettings {
  types: Record<NotificationType, NotificationTypeSetting>
  /** Consecutive down checks before `down` is raised. */
  downConfirmations: number
  /** Consecutive non-down checks before `up` is raised (only after a `down` was sent). */
  recoveryConfirmations: number
  /** Consecutive degraded checks before `degraded` is raised. */
  degradedConfirmations: number
  /** `transitions` status changes within the last `window` checks mean the site is flapping. */
  flap: { window: number; transitions: number }
  /** Local-time window (HH:MM) in which delivery is capped at `allow`; down/flapping still get through. */
  quietHours: { enabled: boolean; start: string; end: string; allow: NotificationDelivery }
  /** More than this many toasts in one poll collapse into a single summary. */
  groupBurstsOver: number
}

/** What a site may override of the global settings. Absent keys follow the global value. */
export interface NotificationOverrides {
  types?: Partial<Record<NotificationType, NotificationDelivery>>
  downConfirmations?: number
  recoveryConfirmations?: number
  degradedConfirmations?: number
}

export type LighthouseJobStatus = 'queued' | 'running' | 'done' | 'error'

export interface LighthouseJob {
  id: string
  siteId: number
  siteLabel: string
  formFactor: LighthouseFormFactor
  status: LighthouseJobStatus
  phase: string | null
  queuedAt: string
  startedAt: string | null
  finishedAt: string | null
  error: string | null
}

/** One line of the ingest run's file-by-file log, grouped by folder — see `IngestStatus.log`. */
export type IngestLogEntry =
  | { kind: 'folder'; folder: string }
  | { kind: 'folder-skipped'; folder: string; count: number }
  | { kind: 'skip-tally'; count: number }
  | { kind: 'file'; file: string; ok: boolean }

/** Progress of the one-at-a-time log ingest run. A single global object, not per folder:
 * ingestion is serialized, so at most one run exists. Shared by the server, the SSE stream
 * (`/api/logs/ingest/events`) and the CLI's heartbeat relay. */
export interface IngestStatus {
  running: boolean
  /** Set once a stop has been asked for and the run hasn't wound down yet. */
  stopRequested: boolean
  /** Why the run is stopping — 'stop' (operator), 'detach' (CLI handoff), or null. */
  stoppedReason: 'stop' | 'detach' | null
  /** Which process is doing the work the status describes. */
  source: 'server' | 'cli'
  startedAt: string | null
  finishedAt: string | null
  filesTotal: number
  filesDone: number
  filesSkipped: number
  /** The site/log-folder (`log-ingress/<currentFolder>/...`) the current or most recently
   * touched file belongs to — lets the UI group its file-by-file log by folder. */
  currentFolder: string | null
  currentFile: string | null
  currentFileBytesTotal: number
  currentFileBytesDone: number
  errors: string[]
  /** File-by-file log, grouped by folder, committed as each folder finishes. Persists on the
   * server across the run so a page refresh (or a fresh connection) sees the full history, not
   * just the run's aggregate counts. */
  log: IngestLogEntry[]
}

/** Monthly SLA / error-budget figures for one site — see server/utils/db.ts getSlaReport. */
export interface SlaReport {
  /** Month in YYYY-MM. */
  month: string
  /** Percent target, e.g. 99.9. */
  target: number
  /** Achieved availability for the month so far, percent, time-weighted. */
  achievedPct: number
  /** Total time-weighted downtime this month, seconds. */
  downSeconds: number
  /** Downtime the target permits over the elapsed part of the month, seconds. */
  allowedDownSeconds: number
  /** 100 * downSeconds / allowedDownSeconds. Over 100 means the budget is blown. */
  budgetUsedPct: number
  /** Seconds elapsed in the month so far (to now for the current month, to month-end otherwise). */
  elapsedSeconds: number
  incidentCount: number
  /** Mean time to recovery over closed incidents this month, seconds. */
  mttrSeconds: number | null
  /** Mean time between incident starts this month, seconds. */
  mtbfSeconds: number | null
  /** Per-month uptime for the trailing 12 months, oldest first. */
  trailing12: { month: string; uptimePct: number | null }[]
}

export type TriageSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info'

/** One actionable row on the /triage page — see server/api/triage.get.ts. */
export interface TriageItem {
  id: string
  severity: TriageSeverity
  siteId: number
  siteName: string
  siteUrl: string
  /** Short category label, e.g. 'Incident', 'Cert expiring', 'Stale', 'Log alerts'. */
  kind: string
  /** Human sentence describing the problem. */
  detail: string
  /** ISO timestamp the underlying condition started / was last seen, for an age display. */
  since: string | null
  /** Where the row links — usually the site page, sometimes a log tab. */
  to: string
}

// ---------- SEO health monitor (server/utils/seo/) ----------

/** What a `seo_regression` notification is about. */
export type SeoAlertRule = 'noindex' | 'robots_blocked' | 'robots_unreachable' | 'canonical_changed' | 'crawl_errors'

export type SeoSeverity = 'error' | 'warn' | 'info'

export type SeoIssueCode =
  | 'http_error'
  | 'broken_link'
  | 'redirect_chain'
  | 'redirect_loop'
  | 'title_missing'
  | 'title_length'
  | 'title_duplicate'
  | 'description_missing'
  | 'description_length'
  | 'description_duplicate'
  | 'h1_missing'
  | 'h1_multiple'
  | 'sitemap_non_200'
  | 'sitemap_noindex'
  | 'sitemap_canonicalised'
  | 'sitemap_blocked'
  | 'sitemap_missing'
  | 'canonical_broken'
  | 'canonical_offsite'
  | 'hreflang_no_return'
  | 'jsonld_invalid'
  | 'mixed_content'
  | 'noindex'

/** Per-site snapshot the every-check guards compare against. */
export interface SeoState {
  siteId: number
  /** HTTP status of /robots.txt at the last fetch; 0 = network error / timeout. */
  robotsStatus: number | null
  robotsHash: string | null
  robotsBlocked: boolean
  robotsCheckedAt: string | null
  /** Effective robots directives for the homepage (meta robots + X-Robots-Tag), lowercased. */
  homepageRobots: string | null
  homepageCanonical: string | null
  homepageTitle: string | null
  updatedAt: string
}

export interface SeoCrawl {
  id: number
  siteId: number
  startedAt: string
  finishedAt: string | null
  pagesCrawled: number
  sitemapUrls: number
  error: string | null
  issueCounts: Partial<Record<SeoSeverity, number>>
}

export interface SeoIssue {
  url: string
  code: SeoIssueCode
  severity: SeoSeverity
  detail: string | null
  sourceUrl: string | null
}

export interface SeoPage {
  url: string
  status: number | null
  redirectHops: number
  responseMs: number | null
  title: string | null
  description: string | null
  canonical: string | null
  robots: string | null
  h1Count: number
  inSitemap: boolean
  depth: number
}

export interface SeoIssueGroup {
  code: SeoIssueCode
  severity: SeoSeverity
  count: number
  issues: SeoIssue[]
}

export interface SeoCrawlJob {
  siteId: number
  status: 'queued' | 'running' | 'done' | 'error'
  pagesCrawled: number
  queuedAt: string
  startedAt: string | null
  finishedAt: string | null
  error: string | null
}

export interface SeoOverview {
  enabled: boolean
  state: SeoState | null
  latestCrawl: SeoCrawl | null
  groups: SeoIssueGroup[]
  trend: { crawlId: number; startedAt: string; error: number; warn: number; info: number }[]
  job: SeoCrawlJob | null
  /** Latest crawl's page funnel (each stage a subset of the one before); null before any crawl. */
  funnel: SeoFunnel | null
}

export interface SeoFunnel {
  sitemapUrls: number
  crawled: number
  ok: number
  indexable: number
  clean: number
}
