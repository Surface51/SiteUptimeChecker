import { describe, expect, it } from 'vitest'
import type { SiteSummary } from '#shared/types'
import { groupSites } from '../../app/utils/siteGroups'

const site = (id: number, hosting: string | null, platform: string | null = null) =>
  ({ id, hosting, platform }) as SiteSummary

describe('groupSites', () => {
  it('follows taxonomy order, puts Unassigned last and leaves out empty groups', () => {
    const groups = groupSites([site(1, null), site(2, 'Vercel'), site(3, 'ACES'), site(4, 'Vercel')], 'hosting')
    expect(groups.map((g) => g.key)).toEqual(['hosting:ACES', 'hosting:Vercel', 'hosting:Unassigned'])
    expect(groups[1]!.sites.map((s) => s.id)).toEqual([2, 4])
  })

  it('gives a group the same color whatever else is in the selection', () => {
    const all = groupSites([site(1, null, 'Drupal'), site(2, null, 'WordPress')], 'platform')
    const one = groupSites([site(2, null, 'WordPress')], 'platform')
    expect(one[0]!.colorIndex).toBe(all[1]!.colorIndex)
  })

  it('lists added hosting names after the built-ins, with their own colors', () => {
    const groups = groupSites([site(1, null), site(2, 'Linode'), site(3, 'Fly'), site(4, 'Vercel')], 'hosting')
    expect(groups.map((g) => g.title)).toEqual(['Vercel', 'Fly', 'Linode', 'Unassigned'])
    expect(new Set(groups.map((g) => g.colorIndex)).size).toBe(4)
  })

  it('returns a single group when not grouping', () => {
    expect(groupSites([site(1, 'ACES'), site(2, null)], 'none')).toMatchObject([{ key: 'all', title: 'All sites' }])
  })
})
