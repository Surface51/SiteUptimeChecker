<script setup lang="ts">
import { chartColors } from '../utils/echarts'
import { median } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/** Spread of the sites' trailing-24h p95 within each group, with the group's median budget. */
const props = defineProps<{ groups: SiteGroup[] }>()

const boxes = computed(() =>
  props.groups.map((g) => ({
    label: g.title,
    values: g.sites.map((s) => s.p95Ms24h),
    color: chartColors.categorical[g.colorIndex],
    budget: median(g.sites.map((s) => s.budgetP95Ms)),
  })),
)
</script>

<template>
  <LatencyBoxplot :groups="boxes" unit="sites" />
</template>
