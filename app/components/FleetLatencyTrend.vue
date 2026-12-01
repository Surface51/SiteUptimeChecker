<script setup lang="ts">
import type { FleetDailyPerformance } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { formatMs, median } from '../utils/fleetStats'

/**
 * Fleet latency per day: the typical site's p50 and p95 (medians across sites, so one slow
 * outlier doesn't move the line) with the band between them shaded, plus the single worst site's
 * p95 dashed above. One y-axis, all in ms.
 */
const props = defineProps<{ series: FleetDailyPerformance[] }>()

const rows = computed(() => {
  const dates = props.series[0]?.days.map((d) => d.date) ?? []
  return dates.map((date, i) => {
    const day = props.series.map((s) => s.days[i]!)
    const p50 = median(day.map((d) => d.p50Ms))
    const p95 = median(day.map((d) => d.p95Ms))
    const worst = day.reduce<number | null>((m, d) => (d.p95Ms !== null && (m === null || d.p95Ms > m) ? d.p95Ms : m), null)
    return { date, p50, p95, worst }
  })
})

const hasData = computed(() => rows.value.some((r) => r.p50 !== null))

const option = computed<EChartsOption>(() => {
  const r = rows.value
  const round = (v: number | null) => (v === null ? null : Math.round(v))
  return {
    grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
    legend: {
      top: 0,
      left: 0,
      data: ['Median p50', 'Median p95', 'Worst site p95'],
      itemWidth: 14,
      itemHeight: 2,
    },
    tooltip: {
      trigger: 'axis',
      formatter: (params: any[]) => {
        const i = params[0]?.dataIndex ?? 0
        const row = r[i]!
        return [
          `<strong>${row.date}</strong>`,
          `Median p50: ${formatMs(row.p50)}`,
          `Median p95: ${formatMs(row.p95)}`,
          `Worst site p95: ${formatMs(row.worst)}`,
        ].join('<br/>')
      },
    },
    xAxis: { type: 'category', data: r.map((x) => x.date.slice(5)), boundaryGap: false },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => formatMs(v) } },
    dataZoom: [{ type: 'inside' }],
    series: [
      // Band: an invisible base at p50 and the p95−p50 gap stacked on top of it.
      {
        name: '_base',
        type: 'line',
        stack: 'band',
        data: r.map((x) => (x.p50 !== null && x.p95 !== null ? round(x.p50) : null)),
        lineStyle: { opacity: 0 },
        symbol: 'none',
        silent: true,
      },
      {
        name: '_band',
        type: 'line',
        stack: 'band',
        data: r.map((x) => (x.p50 !== null && x.p95 !== null ? round(x.p95 - x.p50) : null)),
        lineStyle: { opacity: 0 },
        areaStyle: { color: chartColors.primary, opacity: 0.08 },
        symbol: 'none',
        silent: true,
      },
      {
        name: 'Median p50',
        type: 'line',
        data: r.map((x) => round(x.p50)),
        lineStyle: { width: 2, color: chartColors.primary },
        itemStyle: { color: chartColors.primary },
        symbol: 'none',
        connectNulls: false,
      },
      {
        name: 'Median p95',
        type: 'line',
        data: r.map((x) => round(x.p95)),
        lineStyle: { width: 2, color: chartColors.extra1 },
        itemStyle: { color: chartColors.extra1 },
        symbol: 'none',
      },
      {
        name: 'Worst site p95',
        type: 'line',
        data: r.map((x) => round(x.worst)),
        lineStyle: { width: 2, type: 'dashed', color: chartColors.accent },
        itemStyle: { color: chartColors.accent },
        symbol: 'none',
      },
    ],
  }
})
</script>

<template>
  <div v-if="hasData" class="h-72">
    <BaseChart :option="option" />
  </div>
  <div v-else class="flex h-72 items-center justify-center text-sm text-tertiary">No response-time data in range</div>
</template>
