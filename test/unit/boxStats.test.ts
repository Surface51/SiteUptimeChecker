import { describe, expect, it } from 'vitest'
import { boxStats } from '../../app/utils/boxStats'

describe('boxStats', () => {
  it('returns null with no usable values', () => {
    expect(boxStats([])).toBeNull()
    expect(boxStats([null, undefined, Number.NaN])).toBeNull()
  })

  it('computes interpolated quartiles', () => {
    const s = boxStats([1, 2, 3, 4, 5])!
    expect(s.box).toEqual([1, 2, 3, 4, 5])
    expect(s.outliers).toEqual([])
    expect(s.count).toBe(5)
  })

  it('pulls whiskers in to 1.5×IQR and reports the rest as outliers', () => {
    const s = boxStats([10, 11, 12, 13, 14, 15, 16, 100])!
    expect(s.box[4]).toBe(16)
    expect(s.outliers).toEqual([100])
  })

  it('ignores nulls and does not depend on input order', () => {
    expect(boxStats([5, null, 1, 3])!.box).toEqual(boxStats([1, 3, 5])!.box)
  })
})
