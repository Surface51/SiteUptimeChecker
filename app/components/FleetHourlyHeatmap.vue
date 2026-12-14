<script setup lang="ts">
import type { FleetHourly, SiteSummary } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { formatMs, median } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/**
 * Weekday × hour grid of p95 (the median across sites), for spotting backup or cron windows and
 * busy neighbours on shared hosts. In UTC, like the daily charts.
 */
const props = defineProps<{ sites: SiteSummary[]; groups?: SiteGroup[]; days: number }>()

// Raw checks, which this is built from, are only kept about 30 days.
const range = computed(() => Math.min(props.days, 30))
const { data } = useFetch<{ days: number; sites: FleetHourly[] }>('/api/fleet/hourly', {
  query: computed(() => ({ days: range.value })),
  default: () => ({ days: 30, sites: [] }),
})

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const selected = ref('')
const options = computed(() => [
  { label: 'All sites', value: '' },
  ...(props.groups ?? []).map((g) => ({ label: g.title, value: g.key })),
])
/** Falls back to everything when the chosen group is filtered away or the grouping changes. */
const group = computed(() => props.groups?.find((g) => g.key === selected.value))

const cells = computed(() => {
  const ids = new Set((group.value?.sites ?? props.sites).map((s) => s.id))
  const values = new Map<number, number[]>()
  for (const site of data.value.sites) {
    if (!ids.has(site.siteId)) continue
    for (const c of site.cells) {
      const list = values.get(c.cell)
      if (list) list.push(c.p95Ms)
      else values.set(c.cell, [c.p95Ms])
    }
  }
  return [...values].map(([cell, v]) => [cell % 24, 6 - Math.floor(cell / 24), Math.round(median(v)!)] as const)
})

const option = computed<EChartsOption>(() => {
  const sorted = cells.value.map((c) => c[2]).sort((a, b) => a - b)
  // Clip the scale at the 95th percentile so one bad hour doesn't wash out the rest.
  const max = Math.max(1, sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 1)
  const rows = [...WEEKDAYS].reverse() // Sunday on top
  return {
    grid: { left: 8, right: 16, top: 8, bottom: 56, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const [hour, row, v] = p.data as [number, number, number]
        const who = escapeHtml(group.value?.title ?? 'All sites')
        return `<strong>${who}</strong><br/>${rows[row]} ${String(hour).padStart(2, '0')}:00 UTC · p95 ${formatMs(v)}`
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
      text: [formatMs(max) + '+', '0'],
      textStyle: { color: chartColors.text },
      inRange: { color: [...chartColors.seq] },
    },
    series: [
      {
        type: 'heatmap',
        data: cells.value,
        itemStyle: { borderColor: chartColors.surface, borderWidth: 2, borderRadius: 3 },
      },
    ],
  }
})
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-tertiary">p95 by UTC weekday and hour over the last {{ range }} days.</p>
      <div v-if="groups" class="w-48">
        <UiSelect :model-value="group?.key ?? ''" :options="options" @update:model-value="selected = String($event)" />
      </div>
    </div>
    <div v-if="cells.length" class="h-72">
      <BaseChart :option="option" />
    </div>
    <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No response-time data in range</div>
  </div>
</template>
