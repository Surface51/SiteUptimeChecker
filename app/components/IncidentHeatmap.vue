<script setup lang="ts">
import type { IncidentListRow } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { formatShortDuration } from '../utils/fleetStats'
import { startHeatmap } from '../utils/incidentStats'

/** Weekday × hour grid of when incidents start (UTC), for spotting cron, backup and traffic windows. */
const props = defineProps<{ incidents: IncidentListRow[] }>()

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const METRIC_OPTIONS = [
  { label: 'Starts', value: 'count' as const },
  { label: 'Downtime', value: 'downSeconds' as const },
]
const metric = ref<'count' | 'downSeconds'>('count')
const format = (v: number) => (metric.value === 'count' ? String(v) : formatShortDuration(v))

const cells = computed(() => startHeatmap(props.incidents))

const option = computed<EChartsOption>(() => {
  const sorted = cells.value.map((c) => c[metric.value]).sort((a, b) => a - b)
  // Clip the scale at the 95th percentile so one bad hour doesn't wash out the rest.
  const max = Math.max(1, sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 1)
  const rows = [...WEEKDAYS].reverse() // Sunday on top
  return {
    grid: { left: 8, right: 16, top: 8, bottom: 56, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const [hour, row] = p.data.value as [number, number]
        const c = p.data.cell
        return `${rows[row]} ${String(hour).padStart(2, '0')}:00 UTC<br/>${c.count} started · ${formatShortDuration(c.downSeconds)} down`
      },
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')),
      axisTick: { show: false },
    },
    yAxis: { type: 'category', data: rows, axisTick: { show: false }, axisLine: { show: false } },
    visualMap: {
      min: 0,
      max,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemHeight: 160,
      itemWidth: 10,
      text: [`${format(max)}+`, '0'],
      textStyle: { color: chartColors.text },
      inRange: { color: [...chartColors.seq] },
    },
    series: [
      {
        type: 'heatmap',
        data: cells.value.map((cell) => ({ value: [cell.hour, 6 - cell.weekday, cell[metric.value]], cell })),
        itemStyle: { borderColor: chartColors.surface, borderWidth: 2, borderRadius: 3 },
      },
    ],
  }
})
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-4">
      When incidents start
      <template #actions>
        <UiSegmentedControl v-model="metric" :options="METRIC_OPTIONS" />
      </template>
    </UiSectionHeading>
    <template v-if="cells.length">
      <div class="h-72">
        <BaseChart :option="option" />
      </div>
      <p class="mt-2 text-xs text-tertiary">UTC. Downtime counts toward the hour an incident began.</p>
    </template>
    <div v-else class="flex h-24 items-center justify-center text-sm text-tertiary">No incidents in this range</div>
  </UiCard>
</template>
