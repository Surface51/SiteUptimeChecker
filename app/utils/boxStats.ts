/**
 * Tukey box-plot summary: quartiles by linear interpolation, whiskers at the most extreme values
 * within 1.5×IQR of the box, and everything beyond them as outliers. Returns null for no data.
 */
export interface BoxStats {
  /** [lowWhisker, q1, median, q3, highWhisker] — the order ECharts' boxplot series expects. */
  box: [number, number, number, number, number]
  outliers: number[]
  count: number
}

function quantile(sorted: number[], p: number): number {
  const pos = (sorted.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo)
}

export function boxStats(values: (number | null | undefined)[]): BoxStats | null {
  const v = values.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return null
  const q1 = quantile(v, 0.25)
  const med = quantile(v, 0.5)
  const q3 = quantile(v, 0.75)
  const fence = 1.5 * (q3 - q1)
  const inside = v.filter((x) => x >= q1 - fence && x <= q3 + fence)
  const low = inside[0] ?? q1
  const high = inside.at(-1) ?? q3
  return { box: [low, q1, med, q3, high], outliers: v.filter((x) => x < low || x > high), count: v.length }
}
