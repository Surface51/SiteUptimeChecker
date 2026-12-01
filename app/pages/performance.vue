<script setup lang="ts">
import type { FleetDailyPerformance } from '#shared/types'
import { avgResponseMs, formatMs, meanLighthouse, medianP50Ms, slowSitesCount, worstP95Ms } from '../utils/fleetStats'

useHead({ title: 'Fleet performance' })

const { sites, pending, error } = useSites()
const { allTags, selectedTags, toggleFilterTag, selectedPlatforms, togglePlatform, platformOptions, filteredSites } =
  useFleetFilter(sites)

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
usePoll(() => refreshPerf())

// The daily series covers every enabled site; narrow it to the current tag/platform selection.
const filteredSeries = computed(() => {
  const ids = new Set(filteredSites.value.map((s) => s.id))
  return perf.value.sites.filter((s) => ids.has(s.siteId))
})

const formFactor = ref<'mobile' | 'desktop'>('mobile')

const kpis = computed(() => {
  const s = filteredSites.value
  const lh = meanLighthouse(s, formFactor.value)
  const slow = slowSitesCount(s)
  return [
    { label: 'Median p50 (24h)', value: formatMs(medianP50Ms(s)), hint: 'typical site, typical request' },
    { label: 'Worst p95 (24h)', value: formatMs(worstP95Ms(s)), hint: 'slowest site in the selection' },
    { label: 'Avg response (24h)', value: formatMs(avgResponseMs(s)), hint: 'weighted by check count' },
    {
      label: `Lighthouse (${formFactor.value})`,
      value: lh === null ? '—' : Math.round(lh),
      hint: 'mean performance score',
      valueClass: lh === null ? undefined : lh >= 90 ? 'text-up' : lh >= 50 ? 'text-degraded' : 'text-down',
    },
    {
      label: 'Over degraded threshold',
      value: slow,
      hint: `of ${s.length} ${s.length === 1 ? 'site' : 'sites'} (p95 vs own threshold)`,
      valueClass: slow ? 'text-degraded' : undefined,
    },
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
        <div class="grid grid-cols-2 gap-6 md:grid-cols-3 xl:grid-cols-5">
          <UiStatBlock
            v-for="k in kpis"
            :key="k.label"
            :label="k.label"
            :value="k.value"
            :hint="k.hint"
            :value-class="k.valueClass"
          />
        </div>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Fleet latency trend
            <template #actions>
              <UiSegmentedControl v-model="days" :options="rangeOptions" />
            </template>
          </UiSectionHeading>
          <FleetLatencyTrend :series="filteredSeries" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Daily p95 by site
            <template #actions>
              <UiSegmentedControl v-model="days" :options="rangeOptions" />
            </template>
          </UiSectionHeading>
          <FleetLatencyHeatmap :series="filteredSeries" :sites="filteredSites" />
        </UiCard>

        <UiCard>
          <UiSectionHeading as="h3" class="mb-4">
            Server latency vs Lighthouse
            <template #actions>
              <UiSegmentedControl
                v-model="formFactor"
                :options="[
                  { label: 'Mobile', value: 'mobile' },
                  { label: 'Desktop', value: 'desktop' },
                ]"
              />
            </template>
          </UiSectionHeading>
          <FleetPerfQuadrant :sites="filteredSites" :form-factor="formFactor" />
        </UiCard>
      </template>
    </template>
  </div>
</template>
