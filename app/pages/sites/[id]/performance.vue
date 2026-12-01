<script setup lang="ts">
import type {
  HistoryPoint,
  IncidentRow,
  LighthouseFormFactor,
  LighthouseReport,
  MaintenanceWindowRow,
} from '#shared/types'

const route = useRoute()
const id = computed(() => Number(route.params.id))
const { site } = useInjectedSite()

const hoursOptions = [
  { label: '6h', value: 6 },
  { label: '24h', value: 24 },
  { label: '7d', value: 24 * 7 },
]
const selectedHours = ref(24)

const { data: history, refresh: refreshHistory } = await useFetch<HistoryPoint[]>(
  () => `/api/sites/${id.value}/history`,
  { query: computed(() => ({ hours: selectedHours.value })), default: () => [] },
)

const { data: incidents, refresh: refreshIncidents } = await useFetch<IncidentRow[]>(
  () => `/api/sites/${id.value}/incidents`,
  { default: () => [] },
)

const { data: maintenanceWindows, refresh: refreshMaintenance } = await useFetch<MaintenanceWindowRow[]>(
  () => `/api/sites/${id.value}/maintenance`,
  { default: () => [] },
)

const lhFormFactor = ref<LighthouseFormFactor>('mobile')

const { data: lighthouseHistory, refresh: refreshLighthouse } = await useFetch<LighthouseReport[]>(
  () => `/api/sites/${id.value}/lighthouse`,
  { query: computed(() => ({ formFactor: lhFormFactor.value, days: 30 })), default: () => [] },
)

// Response-time spread per hour (6h/24h ranges) or per UTC day (7d) for the boxplot.
const distributionGroups = computed(() => {
  const byDay = selectedHours.value > 24
  // Keyed on "YYYY-MM-DD" / "YYYY-MM-DD HH" so the same hour on two days stays two buckets and
  // keys sort chronologically as plain strings.
  const buckets = new Map<string, (number | null)[]>()
  for (const p of history.value ?? []) {
    const key = p.checkedAt.replace('T', ' ').slice(0, byDay ? 10 : 13)
    const list = buckets.get(key) ?? []
    list.push(p.timeTotal)
    buckets.set(key, list)
  }
  return [...buckets.keys()]
    .sort()
    .map((key) => ({ label: byDay ? key.slice(5) : `${key.slice(11)}:00`, values: buckets.get(key)! }))
})

usePoll(() => {
  refreshHistory()
  refreshIncidents()
  refreshMaintenance()
  refreshLighthouse()
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <UiCard>
      <UiSectionHeading as="h3" class="mb-4">
        Response time
        <template #actions>
          <UiSegmentedControl v-model="selectedHours" :options="hoursOptions" />
        </template>
      </UiSectionHeading>
      <ResponseTimeChart
        :points="history ?? []"
        :degraded-ms="site?.degradedMs ?? 0"
        :incidents="incidents ?? []"
        :maintenance-windows="maintenanceWindows ?? []"
      />
    </UiCard>

    <UiCard>
      <UiSectionHeading as="h3" class="mb-4">
        Response time distribution
        <template #actions>
          <span class="text-xs text-tertiary">per {{ selectedHours > 24 ? 'day' : 'hour' }} (UTC)</span>
        </template>
      </UiSectionHeading>
      <LatencyBoxplot :groups="distributionGroups" :height="240" />
    </UiCard>

    <UiCard>
      <UiSectionHeading as="h3" class="mb-4">Lighthouse</UiSectionHeading>
      <LighthouseReport
        :site-id="id"
        :form-factor="lhFormFactor"
        :history="lighthouseHistory ?? []"
        @update:form-factor="lhFormFactor = $event"
        @ran="() => refreshLighthouse()"
      />
      <div class="mt-6">
        <LighthousePerfChart :points="lighthouseHistory ?? []" />
      </div>
    </UiCard>
  </div>
</template>
