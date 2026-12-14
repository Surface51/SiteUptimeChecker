import { isCauseCategory, type CauseCategory } from '#shared/incidentCause'
import { DEFAULT_INCIDENT_RANGE, isIncidentRange, type IncidentRange } from '#shared/incidentRange'

type Status = 'all' | 'open' | 'resolved'

/**
 * The incidents page filters, held in the URL so a view can be bookmarked or sent. Defaults are
 * left out of the query. Custom bounds are `datetime-local` values read as UTC.
 */
export function useIncidentFilters() {
  const route = useRoute()
  const router = useRouter()

  const read = (key: string) => (typeof route.query[key] === 'string' ? (route.query[key] as string) : '')

  function write(key: string, value: string) {
    const next = { ...route.query }
    if (value) next[key] = value
    else delete next[key]
    router.replace({ query: next })
  }

  const siteId = computed<number | ''>({
    get: () => (/^\d+$/.test(read('site')) ? Number(read('site')) : ''),
    set: (v) => write('site', String(v)),
  })
  const status = computed<Status>({
    get: () => (read('status') === 'open' || read('status') === 'resolved' ? (read('status') as Status) : 'all'),
    set: (v) => write('status', v === 'all' ? '' : v),
  })
  const minDuration = computed<number>({
    get: () => Number(read('min')) || 0,
    set: (v) => write('min', v ? String(v) : ''),
  })
  const cause = computed<CauseCategory | ''>({
    get: () => {
      const value = read('cause')
      return isCauseCategory(value) ? value : ''
    },
    set: (v) => write('cause', v),
  })
  const range = computed<IncidentRange>({
    get: () => {
      const value = read('range')
      return isIncidentRange(value) ? value : DEFAULT_INCIDENT_RANGE
    },
    set: (v) => write('range', v === DEFAULT_INCIDENT_RANGE ? '' : v),
  })
  const customFrom = computed<string>({ get: () => read('from'), set: (v) => write('from', v) })
  const customTo = computed<string>({ get: () => read('to'), set: (v) => write('to', v) })

  /** Query for the incident endpoints. */
  const query = computed(() => ({
    ...(siteId.value !== '' ? { siteId: siteId.value } : {}),
    ...(status.value !== 'all' ? { status: status.value } : {}),
    ...(minDuration.value ? { minDuration: minDuration.value } : {}),
    ...(cause.value ? { cause: cause.value } : {}),
    range: range.value,
    ...(range.value === 'custom' && customFrom.value ? { from: `${customFrom.value}Z` } : {}),
    ...(range.value === 'custom' && customTo.value ? { to: `${customTo.value}Z` } : {}),
  }))

  return { siteId, status, minDuration, cause, range, customFrom, customTo, query }
}
