<script setup lang="ts">
import { CAUSE_LABELS, type CauseCategory } from '#shared/incidentCause'
import type { IncidentListRow } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { formatShortDuration } from '../utils/fleetStats'
import { byCause } from '../utils/incidentStats'

/** Incident count or downtime per cause category. Click a bar to filter the page to it. */
const props = defineProps<{ incidents: IncidentListRow[] }>()
const emit = defineEmits<{ select: [category: CauseCategory] }>()

const METRIC_OPTIONS = [
  { label: 'Count', value: 'count' as const },
  { label: 'Downtime', value: 'downSeconds' as const },
]
const metric = ref<'count' | 'downSeconds'>('count')

// Ascending, because ECharts puts category 0 at the bottom.
const rows = computed(() => byCause(props.incidents).sort((a, b) => a[metric.value] - b[metric.value]))
const format = (v: number) => (metric.value === 'count' ? String(v) : formatShortDuration(v))

const option = computed<EChartsOption>(() => ({
  grid: { left: 8, right: 64, top: 8, bottom: 8, containLabel: true },
  tooltip: {
    trigger: 'item',
    formatter: (p: any) => {
      const r = rows.value[p.dataIndex]!
      return `<strong>${CAUSE_LABELS[r.category]}</strong><br/>${r.count} incidents · ${formatShortDuration(r.downSeconds)} down`
    },
  },
  xAxis: { type: 'value', show: false },
  yAxis: {
    type: 'category',
    data: rows.value.map((r) => CAUSE_LABELS[r.category]),
    axisTick: { show: false },
    axisLine: { show: false },
  },
  series: [
    {
      type: 'bar',
      barMaxWidth: 16,
      itemStyle: { color: chartColors.down, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: chartColors.textStrong, formatter: (p: any) => format(p.value) },
      data: rows.value.map((r) => r[metric.value]),
    },
  ],
}))

const height = computed(() => Math.max(120, rows.value.length * 32 + 16))

function onClick(params: any) {
  const row = rows.value[params?.dataIndex]
  if (row) emit('select', row.category)
}
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-4">
      Causes
      <template #actions>
        <UiSegmentedControl v-model="metric" :options="METRIC_OPTIONS" />
      </template>
    </UiSectionHeading>
    <div v-if="rows.length" :style="{ height: `${height}px` }">
      <BaseChart :option="option" class="cursor-pointer" @click="onClick" />
    </div>
    <div v-else class="flex h-24 items-center justify-center text-sm text-tertiary">No incidents in this range</div>
  </UiCard>
</template>
