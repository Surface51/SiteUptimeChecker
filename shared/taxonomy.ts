/**
 * The two site taxonomies. Hosting groups the dashboard; platform filters it. Platforms are a fixed
 * list; hosting starts with these providers and takes any other name a site is saved with.
 */
export const HOSTINGS = ['ACES', 'CPanel', 'Digital Ocean', 'Pantheon', 'Vercel'] as const
export const PLATFORMS = ['Drupal', 'Nuxt', 'Static', 'WordPress'] as const

export type Hosting = string
export const HOSTING_MAX_LENGTH = 40
export type Platform = (typeof PLATFORMS)[number]

function matcher<T extends string>(values: readonly T[]) {
  return (name: unknown): T | null => {
    if (typeof name !== 'string') return null
    const key = name.trim().toLowerCase()
    return values.find((v) => v.toLowerCase() === key) ?? null
  }
}

/** Case-insensitive lookup returning the canonical value, or null if it isn't in the taxonomy. */
export const matchHosting = matcher(HOSTINGS)
export const matchPlatform = matcher(PLATFORMS)

/**
 * Tidies a typed hosting name, reusing the spelling of a built-in or already-used one so "linode"
 * and "Linode" don't become two groups. Null if it's empty, too long, or a reserved word.
 */
export function normalizeHosting(name: unknown, used: readonly string[] = []): Hosting | null {
  if (typeof name !== 'string') return null
  const tidy = name.trim().replace(/\s+/g, ' ')
  if (!tidy || tidy.length > HOSTING_MAX_LENGTH || ['unassigned', 'none'].includes(tidy.toLowerCase())) return null
  return matcher<string>([...HOSTINGS, ...used])(tidy) ?? tidy
}
