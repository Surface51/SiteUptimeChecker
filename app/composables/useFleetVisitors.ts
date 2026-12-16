import type { FleetVisitors, SiteSummary } from '#shared/types'
import { summarizeVisitors } from '~/utils/fleetVisitors'

/** Visitors by country for the sites on screen, over a 24h or 7d window. */
export function useFleetVisitors(sites: Ref<SiteSummary[]>) {
  const hours = useState('fleet-visitor-hours', () => 24)
  const request = useFetch<FleetVisitors>('/api/fleet/visitors', {
    query: { hours },
    default: () => ({ hours: 24, available: true, rows: [] }),
  })

  // Scanning a day of access logs is much heavier than listing sites, so poll it less often.
  usePoll(() => request.refresh(), 5 * 60_000)

  return {
    hours,
    summary: computed(() => summarizeVisitors(request.data.value.rows, new Set(sites.value.map((s) => s.id)))),
    available: computed(() => request.data.value.available),
    loading: request.pending,
  }
}
