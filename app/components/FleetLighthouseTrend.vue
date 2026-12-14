<script setup lang="ts">
import type { FleetSiteLighthouse, SiteSummary } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { mean } from '../utils/fleetPerf'
import { median } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/** Mean Lighthouse performance score per day, one line per group (or one for the whole fleet). */
const props = defineProps<{
  dates: string[]
  lighthouse: FleetSiteLighthouse[]
  sites: SiteSummary[]
  groups?: SiteGroup[]
  days: number
}>()

const lines = computed(() => {
  const sets = props.groups
    ? props.groups.map((g) => ({ name: g.title, sites: g.sites, color: chartColors.categorical[g.colorIndex] }))
    : [{ name: 'All sites', sites: props.sites, color: chartColors.primary }]
  return sets.flatMap(({ name, sites, color }) => {
    const ids = new Set(sites.map((s) => s.id))
    const members = props.lighthouse.filter((s) => ids.has(s.siteId))
    // The response carries twice the range (for the period comparison); plot the newer part.
    const data = props.dates.map((_, i) => {
      const v = mean(members.map((s) => s.scores[i]))
      return v === null ? null : Math.round(v)
    }).slice(-props.days)
    return data.some((v) => v !== null) ? [{ name, color, data }] : []
  })
})

const option = computed<EChartsOption>(() => {
  const budget = median(props.sites.map((s) => s.budgetLighthouse))
  return {
    grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
    legend: { top: 0, left: 0, itemWidth: 14 },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: props.dates.slice(-props.days).map((d) => d.slice(5)), boundaryGap: false },
    yAxis: { type: 'value', min: 0, max: 100 },
    series: lines.value.map((line, i) => ({
      name: line.name,
      type: 'line',
      symbol: 'none',
      data: line.data,
      lineStyle: { width: 2, color: line.color },
      itemStyle: { color: line.color },
      ...(i === 0 && budget
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: chartColors.accent, type: 'dashed', width: 1 },
              label: { color: chartColors.text, fontSize: 10, position: 'insideEndTop', formatter: `median budget ${budget}` },
              data: [{ yAxis: budget }],
            },
          }
        : {}),
    })),
  }
})
</script>

<template>
  <div v-if="lines.length" class="h-72">
    <BaseChart :option="option" />
  </div>
  <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No Lighthouse reports in range</div>
</template>
