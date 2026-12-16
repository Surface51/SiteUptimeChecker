/** The fleet endpoints' `?days=`: 7..max, defaulting to 30. */
export function clampDays(value: unknown, max = 90): number {
  const raw = Number(value)
  return Number.isFinite(raw) && raw > 0 ? Math.min(max, Math.max(7, Math.round(raw))) : 30
}

/** The fleet visitor and status endpoints' `?hours=`: 1..max, defaulting to 24. */
export function clampHours(value: unknown, max = 168): number {
  const raw = Number(value)
  return Number.isFinite(raw) && raw > 0 ? Math.min(max, Math.max(1, Math.round(raw))) : 24
}
