<script setup lang="ts">
import type { FleetDailyPerformance, FleetEvent, FleetSiteLighthouse } from '#shared/types'
import { budgetTally, scoreComparison, windowComparison, type FormFactor } from '../utils/fleetPerf'
import { avgResponseMs, formatMs, meanLighthouse, medianP50Ms, slowSitesCount, worstP95Ms } from '../utils/fleetStats'
import { groupSites, type GroupBy } from '../utils/siteGroups'

useHead({ title: 'Fleet performance' })

const { sites, pending, error } = useSites()
const { allTags, selectedTags, toggleFilterTag, selectedPlatforms, togglePlatform, platformOptions, filteredSites } =
  useFleetFilter(sites)

// Hosting by default, like the dashboard; mirrored to ?group= so a view can be shared.
const route = useRoute()
const router = useRouter()
const groupOptions: { label: string; value: GroupBy }[] = [
  { label: 'None', value: 'none' },
  { label: 'Hosting', value: 'hosting' },
  { label: 'Platform', value: 'platform' },
]
const groupBy = ref<GroupBy>(groupOptions.find((o) => o.value === route.query.group)?.value ?? 'hosting')
watch(groupBy, (by) => {
  router.replace({ query: { ...route.query, group: by === 'hosting' ? undefined : by } })
})
/** Undefined when ungrouped, which is what the charts expect. */
const groups = computed(() =>
  groupBy.value === 'none' ? undefined : groupSites(filteredSites.value, groupBy.value),
)

const rangeOptions = [
  { label: '7d', value: 7 },
  { label: '30d', value: 30 },
  { label: '90d', value: 90 },
]
const days = ref(30)

const { data: perf, refresh: refreshPerf } = useFetch<{ days: number; sites: FleetDailyPerformance[] }>(
  '/api/fleet/performance',
  { query: computed(() => ({ days: days.value })), default: () => ({ days: 30, sites: [] }) },
)

const formFactor = ref<FormFactor>('mobile')
const formFactorOptions: { label: string; value: FormFactor }[] = [
  { label: 'Mobile', value: 'mobile' },
  { label: 'Desktop', value: 'desktop' },
]

const { data: lighthouse } = useFetch<{ days: number; dates: string[]; sites: FleetSiteLighthouse[] }>(
  '/api/fleet/lighthouse',
  {
    query: computed(() => ({ days: days.value, formFactor: formFactor.value })),
    default: () => ({ days: 30, dates: [], sites: [] }),
  },
)
const { data: fleetEvents, refresh: refreshEvents } = useFetch<{ days: number; events: FleetEvent[] }>(
  '/api/fleet/events',
  { query: computed(() => ({ days: days.value })), default: () => ({ days: 30, events: [] }) },
)
usePoll(() => Promise.all([refreshPerf(), refreshEvents()]))

const {
  hours: visitorHours,
  summary: visitors,
  available: visitorsAvailable,
  loading: visitorsLoading,
} = useFleetVisitors(filteredSites)
const visitorHourOptions = [
  { label: '24h', value: 24 },
  { label: '7d', value: 168 },
]

// The daily series covers every enabled site; narrow it to the current tag/platform selection.
const filteredSeries = computed(() => {
  const ids = new Set(filteredSites.value.map((s) => s.id))
  return perf.value.sites.filter((s) => ids.has(s.siteId))
})

const kpis = computed(() => {
  const s = filteredSites.value
  const lh = meanLighthouse(s, formFactor.value)
  const slow = slowSitesCount(s)
  const budget = budgetTally(s, formFactor.value)
  const { current, previous } = windowComparison(filteredSeries.value, s)
  const scores = scoreComparison(lighthouse.value.sites, s)
  return [
    {
      label: 'Median p50 (24h)',
      value: formatMs(medianP50Ms(s)),
      hint: 'typical site, typical request',
      delta: { current: current.p50, previous: previous.p50 },
    },
    {
      label: 'Worst p95 (24h)',
      value: formatMs(worstP95Ms(s)),
      hint: 'slowest site in the selection',
      delta: { current: current.p95, previous: previous.p95 },
    },
    {
      label: 'Avg response (24h)',
      value: formatMs(avgResponseMs(s)),
      hint: 'weighted by check count',
      delta: { current: current.avg, previous: previous.avg },
    },
    {
      label: `Lighthouse (${formFactor.value})`,
      value: lh === null ? '—' : Math.round(lh),
      hint: 'mean performance score',
      valueClass: lh === null ? undefined : lh >= 90 ? 'text-up' : lh >= 50 ? 'text-degraded' : 'text-down',
      delta: { ...scores, mode: 'points' as const, higherIsBetter: true },
    },
    {
      label: 'Over degraded threshold',
      value: slow,
      hint: `of ${s.length} ${s.length === 1 ? 'site' : 'sites'} (p95 vs own threshold)`,
      valueClass: slow ? 'text-degraded' : undefined,
      delta: { current: current.slow, previous: previous.slow, mode: 'count' as const },
    },
    ...(budget.total
      ? [
          {
            label: 'Within budget',
            value: `${budget.pass}/${budget.total}`,
            hint: 'sites meeting their budgets',
            valueClass: budget.pass < budget.total ? 'text-down' : 'text-up',
            delta: undefined,
          },
        ]
      : []),
  ]
})
</script>

<template>
  <div class="flex flex-col gap-9">
    <div>
      <h1 class="font-display text-4xl font-bold tracking-tight text-primary">Performance</h1>
      <p class="mt-1.5 text-base text-secondary">Response times and Lighthouse scores across the fleet.</p>
    </div>

    <div v-if="error" class="rounded-lg border border-down bg-down-tint p-4 text-sm text-down">
      Failed to load sites: {{ error.message }}
    </div>
    <div v-else-if="pending && !sites.length" class="text-tertiary">Loading…</div>
    <UiEmptyState v-else-if="!sites.length" icon="monitor_heart">No sites yet.</UiEmptyState>

    <template v-else>
      <div class="flex flex-wrap items-center gap-3">
        <span class="text-xs tracking-wide text-tertiary uppercase">Group by</span>
        <UiSegmentedControl v-model="groupBy" :options="groupOptions" />
      </div>

      <FleetFilterBar
        :all-tags="allTags"
        :selected-tags="selectedTags"
        :platform-options="platformOptions"
        :selected-platforms="selectedPlatforms"
        @toggle-tag="toggleFilterTag"
        @toggle-platform="togglePlatform"
        @clear-tags="selectedTags = []"
        @clear-platforms="selectedPlatforms = []"
      />

      <UiEmptyState v-if="!filteredSites.length" icon="filter_alt_off">No sites match.</UiEmptyState>

      <template v-else>
        <div class="flex flex-col gap-3">
          <div class="grid grid-cols-2 gap-6 md:grid-cols-3" :class="kpis.length > 5 ? 'xl:grid-cols-6' : 'xl:grid-cols-5'">
            <div v-for="k in kpis" :key="k.label" class="flex flex-col gap-1">
              <UiStatBlock :label="k.label" :value="k.value" :hint="k.hint" :value-class="k.valueClass" />
              <FleetDelta v-if="k.delta" v-bind="k.delta" />
            </div>
          </div>
          <p class="text-xs text-tertiary">
            Arrows compare the last {{ days }} days with the {{ days }} days before, for sites with data in both.
          </p>
        </div>

        <UiCard v-if="groups">
          <UiSectionHeading as="h3" class="mb-4">By {{ groupBy }}</UiSectionHeading>
          <div class="flex flex-col gap-5">
            <FleetCallouts :groups="groups" :form-factor="formFactor" />
            <FleetGroupTable
              :groups="groups"
              :series="filteredSeries"
              :scores="lighthouse.sites"
              :form-factor="formFactor"
            />
          </div>
        </UiCard>

        <FleetHealthScatter :sites="filteredSites" :requests-by-site="visitors.requestsBySite" />

        <FleetWorldMap
          title="Fleet visitors"
          :summary="visitors"
          :sites="filteredSites"
          :available="visitorsAvailable"
          :loading="visitorsLoading"
          height-class="h-[420px]"
          :list-count="8"
        >
          <template #actions>
            <UiSegmentedControl v-model="visitorHours" :options="visitorHourOptions" />
          </template>
        </FleetWorldMap>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Fleet latency trend
            <template #actions>
              <UiSegmentedControl v-model="days" :options="rangeOptions" />
            </template>
          </UiSectionHeading>
          <FleetLatencyTrend :series="filteredSeries" :sites="filteredSites" :events="fleetEvents.events" :groups="groups" />
        </UiCard>

        <UiCard v-if="groups">
          <UiSectionHeading as="h3" class="mb-4">p95 spread by {{ groupBy }} (24h)</UiSectionHeading>
          <FleetGroupBoxplot :groups="groups" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Where the time goes
            <template #actions>
              <UiSegmentedControl v-model="days" :options="rangeOptions" />
            </template>
          </UiSectionHeading>
          <FleetPhaseBreakdown :sites="filteredSites" :groups="groups" :days="days" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Daily p95 by site
            <template #actions>
              <UiSegmentedControl v-model="days" :options="rangeOptions" />
            </template>
          </UiSectionHeading>
          <FleetLatencyHeatmap :series="filteredSeries" :sites="filteredSites" :groups="groups" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">Time of day</UiSectionHeading>
          <FleetHourlyHeatmap :sites="filteredSites" :groups="groups" :days="days" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">Needs attention</UiSectionHeading>
          <FleetLeaderboard :sites="filteredSites" :series="filteredSeries" :form-factor="formFactor" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Server latency vs Lighthouse
            <template #actions>
              <UiSegmentedControl v-model="formFactor" :options="formFactorOptions" />
            </template>
          </UiSectionHeading>
          <FleetPerfQuadrant :sites="filteredSites" :form-factor="formFactor" :groups="groups" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Core Web Vitals
            <template #actions>
              <UiSegmentedControl v-model="formFactor" :options="formFactorOptions" />
            </template>
          </UiSectionHeading>
          <FleetVitalsPanel :lighthouse="lighthouse.sites" :sites="filteredSites" :groups="groups" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Lighthouse score trend
            <template #actions>
              <UiSegmentedControl v-model="formFactor" :options="formFactorOptions" />
              <UiSegmentedControl v-model="days" :options="rangeOptions" />
            </template>
          </UiSectionHeading>
          <FleetLighthouseTrend
            :dates="lighthouse.dates"
            :lighthouse="lighthouse.sites"
            :sites="filteredSites"
            :groups="groups"
            :days="days"
          />
        </UiCard>
      </template>
    </template>
  </div>
</template>
