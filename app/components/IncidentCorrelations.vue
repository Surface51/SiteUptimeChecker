<script setup lang="ts">
import { CAUSE_LABELS, classifyCause } from '#shared/incidentCause'
import type { IncidentListRow, SiteSummary } from '#shared/types'
import { parseDbTime } from '../utils/echarts'
import { formatShortDuration, siteHostname } from '../utils/fleetStats'
import { correlated, CORRELATION_WINDOW_MINUTES, type IncidentCluster } from '../utils/incidentStats'

/** Outages that hit several sites at once, which points at a shared host or upstream. */
const props = defineProps<{ incidents: IncidentListRow[]; sites: SiteSummary[] }>()

const PAGE = 8
const shown = ref(PAGE)

const sitesById = computed(() => new Map(props.sites.map((s) => [s.id, s])))

/** "hosting: X" when every site in the cluster has the same one, and likewise for platform. */
function shared(cluster: IncidentCluster): string[] {
  return (['hosting', 'platform'] as const).flatMap((key) => {
    const values = new Set(cluster.siteIds.map((id) => sitesById.value.get(id)?.[key] ?? null))
    const [value] = values
    return values.size === 1 && value ? [`Shared ${key}: ${value}`] : []
  })
}

const clusters = computed(() =>
  correlated(props.incidents).map((cluster) => ({
    ...cluster,
    key: cluster.incidents[0]!.id,
    shared: shared(cluster),
    sites: cluster.siteIds.map((id) => {
      const i = cluster.incidents.find((x) => x.siteId === id)!
      return { id, name: i.siteName || siteHostname({ url: i.siteUrl }) }
    }),
    causes: [...new Set(cluster.incidents.map((i) => CAUSE_LABELS[classifyCause(i.cause)]))].join(', '),
  })),
)

const formatTime = (s: string) => new Date(parseDbTime(s)).toLocaleString()
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-4">
      Correlated outages
      <template #actions>
        <span v-if="clusters.length" class="text-xs text-tertiary">{{ clusters.length }} found</span>
      </template>
    </UiSectionHeading>

    <p v-if="clusters.length" class="mb-2 text-xs text-tertiary">
      Sites that went down within {{ CORRELATION_WINDOW_MINUTES }} minutes of each other.
    </p>
    <ul v-if="clusters.length" class="flex max-h-72 flex-col divide-y divide-border-default overflow-y-auto text-sm">
      <li v-for="c in clusters.slice(0, shown)" :key="c.key" class="py-3">
        <div class="flex flex-wrap items-baseline justify-between gap-x-3">
          <span class="font-medium text-primary">{{ formatTime(c.startedAt) }} · {{ c.sites.length }} sites</span>
          <span class="text-xs text-tertiary">longest {{ formatShortDuration(c.longestSeconds) }}</span>
        </div>
        <div class="mt-1 flex flex-wrap gap-x-3 text-xs">
          <NuxtLink
            v-for="site in c.sites"
            :key="site.id"
            :to="`/sites/${site.id}/incidents`"
            class="text-accent no-underline hover:underline"
          >
            {{ site.name }}
          </NuxtLink>
        </div>
        <div class="mt-1 text-xs text-tertiary">{{ [c.causes, ...c.shared].join(' · ') }}</div>
      </li>
    </ul>
    <div v-else class="flex h-24 items-center justify-center text-sm text-tertiary">
      No correlated outages in this range
    </div>
    <div v-if="clusters.length > shown" class="mt-3 flex justify-center">
      <UiButton variant="ghost" @click="shown += PAGE">Show more</UiButton>
    </div>
  </UiCard>
</template>
