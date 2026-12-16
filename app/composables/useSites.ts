import type { SiteSummary } from '#shared/types'

export function useSites() {
  const request = useFetch<SiteSummary[]>('/api/sites', {
    default: () => [],
  })
  const { data, error, pending, refresh } = request

  usePoll(() => refresh())

  async function addSite(input: { url: string; name?: string; checkIntervalSeconds?: number }) {
    await $fetch('/api/sites', { method: 'POST', body: input })
    await refresh()
  }

  async function removeSite(id: number) {
    await $fetch(`/api/sites/${id}`, { method: 'DELETE' })
    await refresh()
  }

  // `ready` is for pages that must have the sites before rendering on the server.
  return { sites: data, error, pending, refresh, addSite, removeSite, ready: Promise.resolve(request) }
}
