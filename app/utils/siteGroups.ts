import type { SiteSummary } from '#shared/types'
import { HOSTINGS, PLATFORMS } from '#shared/taxonomy'

export type GroupBy = 'none' | 'hosting' | 'platform'

export const UNASSIGNED = 'Unassigned'
/** How many colors `chartColors.categorical` holds. */
const COLOR_SLOTS = 7

export interface SiteGroup {
  key: string
  title: string
  sites: SiteSummary[]
  /**
   * Slot in `chartColors.categorical`. Built-in names keep theirs whatever is filtered; added
   * hosting names share the slots left over.
   */
  colorIndex: number
}

/**
 * Splits sites by hosting or platform, in taxonomy order, then added hosting names A–Z, with
 * Unassigned last, leaving out empty groups. The dashboard and the performance page both group through here so they always agree.
 */
export function groupSites(sites: SiteSummary[], by: GroupBy): SiteGroup[] {
  if (by === 'none') return [{ key: 'all', title: 'All sites', sites, colorIndex: 0 }]
  const builtIn: readonly string[] = by === 'hosting' ? HOSTINGS : PLATFORMS
  const added = [...new Set(sites.map((s) => s[by]).filter((v): v is string => !!v && !builtIn.includes(v)))]
  added.sort((a, b) => a.localeCompare(b))
  return [...builtIn, ...added, UNASSIGNED]
    .map((title) => ({
      key: `${by}:${title}`,
      title,
      colorIndex: added.includes(title)
        ? (builtIn.length + 1 + added.indexOf(title)) % COLOR_SLOTS
        : title === UNASSIGNED
          ? builtIn.length
          : builtIn.indexOf(title),
      sites: sites.filter((s) => (s[by] ?? UNASSIGNED) === title),
    }))
    .filter((g) => g.sites.length > 0)
}
