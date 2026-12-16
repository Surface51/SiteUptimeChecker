import type { FleetStatusHour, FleetVisitors } from '#shared/types'
import { summarizeVisitors } from '~/utils/fleetVisitors'

/**
 * The data behind every /lab homepage prototype, so the layouts are compared like for like:
 * sites, filters, kiosk mode, visitors by country and hourly status.
 */
export async function useLabFleet() {
  const { sites, error, refresh, ready } = useSites()
  const { kiosk, setKiosk, secondsAgo } = useKioskMode(sites, refresh)
  const filter = useFleetFilter(sites)

  const hours = useState('lab-visitor-hours', () => 24)
  const visitorRequest = useFetch<FleetVisitors>('/api/fleet/visitors', {
    query: { hours },
    default: () => ({ hours: 24, available: true, rows: [] }),
  })
  const statusRequest = useFetch<{ hours: number; cells: FleetStatusHour[] }>('/api/fleet/status', {
    default: () => ({ hours: 24, cells: [] }),
  })

  // Scanning a day of access logs is much heavier than listing sites, so poll it less often.
  usePoll(() => visitorRequest.refresh(), 5 * 60_000)
  usePoll(() => statusRequest.refresh(), 60_000)

  const siteIds = computed(() => new Set(filter.filteredSites.value.map((s) => s.id)))
  const visitors = computed(() => summarizeVisitors(visitorRequest.data.value.rows, siteIds.value))

  // Every composable is called above this line: Nuxt's instance context doesn't survive an await.
  await Promise.all([ready, visitorRequest, statusRequest])

  return reactive({
    ...filter,
    sites: filter.filteredSites,
    totalSites: computed(() => sites.value.length),
    siteIds,
    error,
    refresh,
    kiosk,
    setKiosk,
    secondsAgo,
    hours,
    visitors,
    visitorsAvailable: computed(() => visitorRequest.data.value.available),
    visitorsLoading: visitorRequest.pending,
    statusCells: computed(() => statusRequest.data.value.cells),
  })
}
