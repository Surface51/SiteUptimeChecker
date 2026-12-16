<script setup lang="ts">
import { chartColors, parseDbTime, type EChartsOption } from '../utils/echarts'
import type { StatusHourCount } from '../utils/fleetVisitors'

/** Sites by their worst status in each hour, stacked. */
const props = defineProps<{ counts: StatusHourCount[] }>()

const option = computed<EChartsOption>(() => ({
  grid: { left: 8, right: 8, top: 32, bottom: 8, containLabel: true },
  legend: { top: 0, left: 0 },
  tooltip: { trigger: 'axis' },
  xAxis: { type: 'time' },
  yAxis: { type: 'value', minInterval: 1 },
  series: (['down', 'degraded', 'up'] as const).map((status) => ({
    name: status === 'up' ? 'Up' : status === 'down' ? 'Down' : 'Degraded',
    type: 'line',
    stack: 'sites',
    symbol: 'none',
    lineStyle: { width: 0 },
    itemStyle: { color: chartColors[status] },
    areaStyle: { color: chartColors[status], opacity: 0.85 },
    data: props.counts.map((c) => [parseDbTime(c.hour), c[status]]),
  })),
}))
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-3">Fleet status, last 24 hours</UiSectionHeading>
    <div class="h-48"><BaseChart :option="option" /></div>
  </UiCard>
</template>
