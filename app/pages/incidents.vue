<script setup lang="ts">
import { CAUSE_CATEGORIES, CAUSE_LABELS, type CauseCategory } from '#shared/incidentCause'
import type { IncidentListRow, IncidentSummary, IncidentTimeline } from '#shared/types'

useHead({ title: 'Incidents — Site Uptime' })

const { sites } = useSites()

const STATUS_OPTIONS = [
  { label: 'All', value: 'all' as const },
  { label: 'Open', value: 'open' as const },
  { label: 'Resolved', value: 'resolved' as const },
]

const DURATION_OPTIONS = [
  { label: 'Any duration', value: 0 },
  { label: '1 minute or longer', value: 60 },
  { label: '5 minutes or longer', value: 300 },
  { label: '15 minutes or longer', value: 900 },
  { label: '1 hour or longer', value: 3600 },
  { label: '6 hours or longer', value: 21_600 },
  { label: '24 hours or longer', value: 86_400 },
]

const RANGE_OPTIONS = [
  { label: '24h', value: '24h' as const },
  { label: '7d', value: '7d' as const },
  { label: '30d', value: '30d' as const },
  { label: '90d', value: '90d' as const },
  { label: 'All', value: 'all' as const },
  { label: 'Custom', value: 'custom' as const },
]

const CAUSE_OPTIONS = [
  { label: 'Any cause', value: '' },
  ...CAUSE_CATEGORIES.map((value) => ({ label: CAUSE_LABELS[value], value })),
]

const { siteId, status, minDuration, cause, range, customFrom, customTo, query: filterQuery } = useIncidentFilters()

const LIMIT = 50
const offset = ref(0)

watch(filterQuery, () => {
  offset.value = 0
})

const listQuery = computed(() => ({ ...filterQuery.value, limit: LIMIT, offset: offset.value }))

// Awaited so the server render has the data: `rows` below is filled by a watcher, which never
// re-runs on the server, so without this the client hydrates a populated list over an empty one.
const [
  { data: page, refresh },
  { data: totals, refresh: refreshTotals },
  { data: timeline, refresh: refreshTimeline },
] = await Promise.all([
  useFetch<IncidentListRow[]>('/api/incidents', { query: listQuery, default: () => [] }),
  useFetch<IncidentSummary>('/api/incidents/summary', {
    query: filterQuery,
    default: () => ({ count: 0, openCount: 0, mttrSeconds: null, totalDownSeconds: 0, previous: null }),
  }),
  useFetch<IncidentTimeline>('/api/incidents/timeline', { query: filterQuery }),
])
const inRange = computed(() => (timeline.value ? startedWithin(timeline.value) : []))

// Accumulates pages as "Load more" advances the offset; see the notifications page for why
// `immediate` matters and why the list resets only when the filters (not the offset) change.
const rows = ref<IncidentListRow[]>([])
watch(
  page,
  (value) => {
    rows.value = offset.value === 0 ? (value ?? []) : [...rows.value, ...(value ?? [])]
  },
  { immediate: true },
)
watch(listQuery, (next, prev) => {
  if (next.offset === prev.offset) rows.value = []
})

const hasMore = computed(() => rows.value.length < (totals.value?.count ?? 0))

function toggleCause(value: CauseCategory) {
  cause.value = cause.value === value ? '' : value
}

function loadMore() {
  offset.value += LIMIT
}

async function reload() {
  offset.value = 0
  await Promise.all([refresh(), refreshTotals(), refreshTimeline()])
}

// Polling only refreshes the first page; later pages stay as loaded.
usePoll(() => {
  if (offset.value === 0) reload()
  else {
    refreshTotals()
    refreshTimeline()
  }
})

function formatDuration(seconds: number | null) {
  if (seconds === null) return '—'
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`
  return `${(seconds / 3600).toFixed(2)}h`
}
</script>

<template>
  <div class="flex flex-col gap-9">
    <div>
      <h1 class="font-display text-4xl font-bold tracking-tight text-primary">Incidents</h1>
      <p class="mt-1.5 text-base text-secondary">Incident history across all monitored sites.</p>
    </div>

    <UiCard>
      <div class="flex flex-wrap items-end gap-4">
        <div class="w-52">
          <UiSelect
            v-model="siteId"
            label="Site"
            :options="[
              { label: 'All sites', value: '' },
              ...sites.map((s) => ({ label: s.name || s.url, value: s.id })),
            ]"
          />
        </div>
        <div class="w-52">
          <UiSelect v-model="cause" label="Cause" :options="CAUSE_OPTIONS" />
        </div>
        <div class="w-56">
          <UiSelect v-model="minDuration" label="Duration" :options="DURATION_OPTIONS" />
        </div>
        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-secondary">Status</span>
          <UiSegmentedControl v-model="status" :options="STATUS_OPTIONS" />
        </div>
        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-secondary">Range</span>
          <UiSegmentedControl v-model="range" :options="RANGE_OPTIONS" />
        </div>
        <template v-if="range === 'custom'">
          <div class="w-60">
            <UiInput v-model="customFrom" type="datetime-local" label="From (UTC)" />
          </div>
          <div class="w-60">
            <UiInput v-model="customTo" type="datetime-local" label="To (UTC)" />
          </div>
        </template>
        <div class="ml-auto">
          <UiButton variant="ghost" icon="refresh" @click="reload">Refresh</UiButton>
        </div>
      </div>
    </UiCard>

    <div class="grid grid-cols-2 gap-6 lg:grid-cols-4">
      <UiStatBlock label="Incidents" :value="totals?.count ?? 0">
        <FleetDelta v-if="totals?.previous" mode="count" :current="totals.count" :previous="totals.previous.count" />
      </UiStatBlock>
      <UiStatBlock
        label="Open now"
        :value="totals?.openCount ?? 0"
        :value-class="totals?.openCount ? 'text-down' : undefined"
      />
      <UiStatBlock label="MTTR" :value="formatDuration(totals?.mttrSeconds ?? null)">
        <FleetDelta v-if="totals?.previous" :current="totals.mttrSeconds" :previous="totals.previous.mttrSeconds" />
      </UiStatBlock>
      <UiStatBlock label="Total downtime" :value="formatDuration(totals?.totalDownSeconds ?? 0)">
        <FleetDelta
          v-if="totals?.previous"
          :current="totals.totalDownSeconds"
          :previous="totals.previous.totalDownSeconds"
        />
      </UiStatBlock>
    </div>

    <UiCard v-if="timeline">
      <UiSectionHeading as="h3" class="mb-4">Timeline</UiSectionHeading>
      <IncidentGantt :timeline="timeline" />
    </UiCard>

    <div class="grid gap-6 lg:grid-cols-2">
      <IncidentSiteRanking :incidents="inRange" @select="siteId = $event" />
      <IncidentCauseBreakdown :incidents="inRange" @select="toggleCause" />
    </div>

    <div class="grid gap-6 lg:grid-cols-2">
      <IncidentHeatmap :incidents="inRange" />
      <IncidentCorrelations :incidents="inRange" :sites="sites" />
    </div>

    <UiCard v-if="inRange.some((i) => i.endedAt !== null)">
      <UiSectionHeading as="h3" class="mb-4">Incident duration (MTTR trend)</UiSectionHeading>
      <IncidentDurationBar :incidents="inRange" :limit="0" />
    </UiCard>

    <IncidentList v-if="rows.length" :incidents="rows" :total="totals?.count" show-site />
    <UiEmptyState v-else icon="task_alt">No incidents match these filters.</UiEmptyState>

    <div v-if="hasMore" class="flex justify-center">
      <UiButton variant="secondary" @click="loadMore">Load more</UiButton>
    </div>
  </div>
</template>
