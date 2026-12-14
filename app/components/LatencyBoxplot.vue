<script setup lang="ts">
import { boxStats } from '../utils/boxStats'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { formatMs } from '../utils/fleetStats'

/**
 * Response-time distribution per group (a site on /compare, a time bucket on a site's performance
 * tab): median, interquartile box, 1.5×IQR whiskers, outliers as dots. Shows jitter that average
 * and p95 bars hide — two sites with the same p95 can have very different spreads.
 */
const props = defineProps<{
  groups: { label: string; values: (number | null)[]; color?: string; budget?: number | null }[]
  height?: number
  /** What each value is, for the tooltip. */
  unit?: string
}>()

const stats = computed(() =>
  props.groups.map((g) => ({ ...g, stats: boxStats(g.values) })).filter((g) => g.stats !== null),
)

const option = computed<EChartsOption>(() => {
  const s = stats.value
  return {
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        if (p.seriesName === 'Budget') {
          const [i, v] = p.data.value as [number, number]
          return `<strong>${s[i]?.label ?? ''}</strong><br/>median budget ${formatMs(v)}`
        }
        if (p.seriesType === 'scatter') {
          const [i, v] = p.data.value as [number, number]
          return `<strong>${s[i]?.label ?? ''}</strong><br/>outlier ${formatMs(v)}`
        }
        const g = s[p.dataIndex]
        if (!g) return ''
        const [lo, q1, med, q3, hi] = g.stats!.box
        return [
          `<strong>${g.label}</strong> · ${g.stats!.count} ${props.unit ?? 'checks'}`,
          `max (whisker) ${formatMs(hi)}`,
          `Q3 ${formatMs(q3)}`,
          `median ${formatMs(med)}`,
          `Q1 ${formatMs(q1)}`,
          `min (whisker) ${formatMs(lo)}`,
        ].join('<br/>')
      },
    },
    xAxis: {
      type: 'category',
      data: s.map((g) => g.label),
      axisTick: { show: false },
      axisLabel: { interval: 0, hideOverlap: true },
    },
    yAxis: { type: 'value', min: 0, axisLabel: { formatter: (v: number) => formatMs(v) } },
    series: [
      {
        type: 'boxplot',
        boxWidth: [6, 28],
        data: s.map((g) => {
          const color = g.color ?? chartColors.primary
          return {
            value: g.stats!.box.map(Math.round),
            itemStyle: { color: chartColors.surface, borderColor: color, borderWidth: 2 },
          }
        }),
      },
      {
        type: 'scatter',
        symbolSize: 5,
        data: s.flatMap((g, i) =>
          g.stats!.outliers.map((v) => ({
            value: [i, Math.round(v)],
            itemStyle: { color: g.color ?? chartColors.primary, opacity: 0.5 },
          })),
        ),
      },
      {
        name: 'Budget',
        type: 'scatter',
        symbol: 'rect',
        symbolSize: [40, 2],
        data: s.flatMap((g, i) => (g.budget ? [{ value: [i, g.budget] }] : [])),
        itemStyle: { color: chartColors.accent },
      },
    ],
  }
})
</script>

<template>
  <div v-if="stats.length" :style="{ height: `${height ?? 288}px` }">
    <BaseChart :option="option" />
  </div>
  <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No response-time data</div>
</template>
