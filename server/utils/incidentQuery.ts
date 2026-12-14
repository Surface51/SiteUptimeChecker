import { isCauseCategory } from '../../shared/incidentCause'
import { INCIDENT_RANGE_HOURS } from '../../shared/incidentRange'
import type { IncidentFilter } from './db'

/** A `Date` in the "YYYY-MM-DD HH:MM:SS" UTC shape incident times are stored in. */
export function toDbTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

function parseBound(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : toDbTime(date)
}

/** The start/end of the requested range: a relative `range` preset, or explicit ISO `from`/`to`. */
function parseWindow(query: Record<string, unknown>): Pick<IncidentFilter, 'from' | 'to'> {
  const range = query.range
  if (typeof range === 'string' && Object.hasOwn(INCIDENT_RANGE_HOURS, range)) {
    const hours = INCIDENT_RANGE_HOURS[range as keyof typeof INCIDENT_RANGE_HOURS]
    return { from: toDbTime(new Date(Date.now() - hours * 3_600_000)), to: undefined }
  }
  if (range === 'all') return { from: undefined, to: undefined }
  return { from: parseBound(query.from), to: parseBound(query.to) }
}

/** Parses the filter params shared by the incident list and summary endpoints. */
export function parseIncidentFilter(query: Record<string, unknown>): Omit<IncidentFilter, 'limit' | 'offset'> {
  const siteId = query.siteId !== undefined ? Number(query.siteId) : undefined
  const minDuration = Number(query.minDuration)
  return {
    ...parseWindow(query),
    cause: isCauseCategory(query.cause) ? query.cause : undefined,
    siteId: siteId !== undefined && Number.isInteger(siteId) ? siteId : undefined,
    status: query.status === 'open' || query.status === 'resolved' ? query.status : undefined,
    minDurationSeconds: Number.isFinite(minDuration) && minDuration > 0 ? Math.floor(minDuration) : undefined,
  }
}

/** The equally long window ending where the filter's range starts; null without a start. */
export function previousWindow(
  filter: Pick<IncidentFilter, 'from' | 'to'>,
  now = new Date(),
): { from: string; to: string } | null {
  if (!filter.from) return null
  const ms = (dbTime: string) => new Date(`${dbTime.replace(' ', 'T')}Z`).getTime()
  const from = ms(filter.from)
  const length = (filter.to ? ms(filter.to) : now.getTime()) - from
  if (length <= 0) return null
  return { from: toDbTime(new Date(from - length)), to: filter.from }
}
