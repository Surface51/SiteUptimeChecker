<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import {
  fleetMttrSeconds,
  formatMs,
  formatPct,
  formatShortDuration,
  meanUptime24h,
  medianP50Ms,
  openIncidentsCount,
  statusCounts,
  worstP95Ms,
} from '../utils/fleetStats'
import { formatCount } from '../utils/logFormat'

const props = defineProps<{ sites: SiteSummary[]; visitors: number; hours: number }>()

const tiles = computed(() => {
  const counts = statusCounts(props.sites)
  const incidents = openIncidentsCount(props.sites)
  return [
    { label: 'Up', value: counts.up, valueClass: 'text-up' },
    { label: 'Degraded', value: counts.degraded, valueClass: counts.degraded ? 'text-degraded' : undefined },
    { label: 'Down', value: counts.down, valueClass: counts.down ? 'text-down' : undefined },
    { label: 'Uptime (24h)', value: formatPct(meanUptime24h(props.sites)) },
    { label: 'Median p50', value: formatMs(medianP50Ms(props.sites)), hint: `worst p95 ${formatMs(worstP95Ms(props.sites))}` },
    { label: 'Open incidents', value: incidents, valueClass: incidents ? 'text-down' : undefined },
    { label: 'MTTR (30d)', value: formatShortDuration(fleetMttrSeconds(props.sites)) },
    { label: `Visitors (${props.hours === 24 ? '24h' : '7d'})`, value: formatCount(props.visitors) },
  ]
})
</script>

<template>
  <UiCard>
    <div class="grid grid-cols-2 gap-6 sm:grid-cols-4">
      <UiStatBlock v-for="tile in tiles" :key="tile.label" v-bind="tile" />
    </div>
  </UiCard>
</template>
