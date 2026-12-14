import { describe, expect, it } from 'vitest'
import { parseIncidentFilter, previousWindow } from '../../server/utils/incidentQuery'

describe('parseIncidentFilter window', () => {
  it('reads explicit bounds and ignores junk', () => {
    const filter = parseIncidentFilter({ range: 'custom', from: '2026-01-02T03:04Z', to: 'nope' })
    expect(filter.from).toBe('2026-01-02 03:04:00')
    expect(filter.to).toBeUndefined()
  })

  it('leaves "all" unbounded even with stray bounds', () => {
    expect(parseIncidentFilter({ range: 'all', from: '2026-01-01T00:00Z' }).from).toBeUndefined()
  })
})

describe('previousWindow', () => {
  it('is the equally long window before the range', () => {
    expect(previousWindow({ from: '2026-01-08 00:00:00', to: '2026-01-15 00:00:00' })).toEqual({
      from: '2026-01-01 00:00:00',
      to: '2026-01-08 00:00:00',
    })
  })

  it('measures an open-ended range up to now', () => {
    expect(previousWindow({ from: '2026-01-08 00:00:00' }, new Date('2026-01-09T00:00:00Z'))?.from).toBe(
      '2026-01-07 00:00:00',
    )
  })

  it('is null for an unbounded or empty range', () => {
    expect(previousWindow({})).toBeNull()
    expect(previousWindow({ from: '2026-01-08 00:00:00', to: '2026-01-07 00:00:00' })).toBeNull()
  })
})
