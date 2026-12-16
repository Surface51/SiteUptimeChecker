<script setup lang="ts">
import { siteName, siteState, statusRank } from '~/utils/fleetStats'
import { countStatusHours } from '~/utils/fleetVisitors'

useHead({ title: 'Map First · Site Uptime' })
const fleet = await useLabFleet()

const counts = computed(() => countStatusHours(fleet.statusCells, fleet.siteIds))
const cards = computed(() =>
  [...fleet.sites].sort(
    (a, b) => statusRank(a.latestCheck?.status) - statusRank(b.latestCheck?.status) || siteName(a).localeCompare(siteName(b)),
  ),
)

// Full class strings so Tailwind can see them.
const DOT = { up: 'bg-up', degraded: 'bg-degraded', down: 'bg-down', maintenance: 'bg-maint', paused: 'bg-neutral', unknown: 'bg-neutral' }
</script>

<template>
  <LabShell :fleet="fleet">
    <FleetWorldMap
      :summary="fleet.visitors"
      :sites="fleet.sites"
      :available="fleet.visitorsAvailable"
      :loading="fleet.visitorsLoading"
      title="Fleet visitors"
      :height-class="fleet.kiosk ? 'h-[60vh]' : 'h-[460px]'"
      :list-count="8"
    />

    <div class="flex snap-x gap-3 overflow-x-auto pb-2">
      <NuxtLink
        v-for="site in cards"
        :key="site.id"
        :to="`/sites/${site.id}`"
        class="flex w-44 shrink-0 snap-start flex-col gap-2 rounded-md border border-border-default bg-raised p-3 no-underline hover:bg-sunken"
      >
        <span class="flex items-center gap-2 text-sm font-medium text-primary">
          <span class="h-2 w-2 shrink-0 rounded-full" :class="DOT[siteState(site)]" :title="siteState(site)" />
          <span class="truncate">{{ siteName(site) }}</span>
        </span>
        <Sparkline :points="site.sparkline" :width="148" :height="32" />
      </NuxtLink>
    </div>

    <FleetStatusArea :counts="counts" />
  </LabShell>
</template>
