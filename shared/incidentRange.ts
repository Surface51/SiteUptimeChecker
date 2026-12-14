/** Relative ranges of the incidents page. The server resolves them, so a shared link stays relative. */
export const INCIDENT_RANGE_HOURS = { '24h': 24, '7d': 168, '30d': 720, '90d': 2160 } as const

export type IncidentRange = keyof typeof INCIDENT_RANGE_HOURS | 'all' | 'custom'

export const DEFAULT_INCIDENT_RANGE: IncidentRange = '30d'

export function isIncidentRange(value: unknown): value is IncidentRange {
  return value === 'all' || value === 'custom' || (typeof value === 'string' && Object.hasOwn(INCIDENT_RANGE_HOURS, value))
}
