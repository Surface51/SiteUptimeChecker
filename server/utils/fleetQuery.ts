/** The fleet endpoints' `?days=`: 7..max, defaulting to 30. */
export function clampDays(value: unknown, max = 90): number {
  const raw = Number(value)
  return Number.isFinite(raw) && raw > 0 ? Math.min(max, Math.max(7, Math.round(raw))) : 30
}
