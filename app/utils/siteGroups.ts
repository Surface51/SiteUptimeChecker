import type { SiteSummary } from '#shared/types'
import { HOSTINGS, PLATFORMS } from '#shared/taxonomy'

export type GroupBy = 'none' | 'hosting' | 'platform'

export const UNASSIGNED = 'Unassigned'

export interface SiteGroup {
  key: string
  title: string
  sites: SiteSummary[]
  /** Slot in `chartColors.categorical`. Follows the taxonomy, so filtering never recolors a group. */
  colorIndex: number
}

/**
 * Splits sites by hosting or platform, in taxonomy order with Unassigned last, leaving out empty
 * groups. The dashboard and the performance page both group through here so they always agree.
 */
export function groupSites(sites: SiteSummary[], by: GroupBy): SiteGroup[] {
  if (by === 'none') return [{ key: 'all', title: 'All sites', sites, colorIndex: 0 }]
  const titles: string[] = [...(by === 'hosting' ? HOSTINGS : PLATFORMS), UNASSIGNED]
  return titles
    .map((title, colorIndex) => ({
      key: `${by}:${title}`,
      title,
      colorIndex,
      sites: sites.filter((s) => (s[by] ?? UNASSIGNED) === title),
    }))
    .filter((g) => g.sites.length > 0)
}
