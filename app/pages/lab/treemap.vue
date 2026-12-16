<script setup lang="ts">
import { formatMs, siteName } from '~/utils/fleetStats'
import { formatCount } from '~/utils/logFormat'

useHead({ title: 'Treemap Wall · Site Uptime' })
const fleet = await useLabFleet()

const slowest = computed(() =>
  fleet.sites.flatMap((s) => (s.p95Ms24h === null ? [] : [{ id: s.id, label: siteName(s), value: s.p95Ms24h }])),
)
const busiest = computed(() =>
  fleet.sites.flatMap((s) => {
    const value = fleet.visitors.requestsBySite.get(s.id)
    return value ? [{ id: s.id, label: siteName(s), value }] : []
  }),
)
</script>

<template>
  <LabShell :fleet="fleet">
    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <UiCard class="lg:col-span-8">
        <div :class="fleet.kiosk ? 'h-[75vh]' : 'h-[720px]'">
          <FleetTreemap :sites="fleet.sites" :requests-by-site="fleet.visitors.requestsBySite" />
        </div>
        <p class="mt-2 text-xs text-tertiary">
          Size is human requests. Colour is status; among healthy sites, darker means slower. Grey has no status.
        </p>
      </UiCard>

      <div class="flex flex-col gap-6 lg:col-span-4">
        <FleetWorldMap
          :summary="fleet.visitors"
          :sites="fleet.sites"
          :available="fleet.visitorsAvailable"
          :loading="fleet.visitorsLoading"
          height-class="h-52"
          :list-count="3"
        />
        <FleetRankBars title="Slowest (p95)" :items="slowest" :format="formatMs" />
        <FleetRankBars title="Busiest" :items="busiest" :format="formatCount" />
      </div>
    </div>
  </LabShell>
</template>
