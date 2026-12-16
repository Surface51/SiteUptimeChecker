import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The map joins on the same ISO alpha-2 codes the access logs store.
describe('world map regions', () => {
  const map = JSON.parse(readFileSync(new URL('../../public/geo/world.json', import.meta.url), 'utf8'))
  const codes: string[] = map.features.map((f: { properties: { iso: string } }) => f.properties.iso)

  it('has one region per two-letter code', () => {
    expect(codes.every((c) => /^[A-Z]{2}$/.test(c))).toBe(true)
    expect(new Set(codes).size).toBe(codes.length)
  })

  it('includes places a coarse map would drop or leave uncoded', () => {
    expect(codes).toEqual(expect.arrayContaining(['US', 'FR', 'NO', 'SG', 'HK', 'TW']))
  })
})
