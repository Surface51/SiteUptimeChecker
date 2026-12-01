<script setup lang="ts">
import type { SlaReport } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'

/**
 * Error-budget dial: how much of this month's allowed downtime is spent. Bands follow the
 * SlaPanel thresholds (≤75% fine, ≤100% at risk, beyond that blown). The thin pointer-less tick
 * marks how far through the month we are — needle past the tick means the budget is burning
 * faster than the month is elapsing.
 */
const props = defineProps<{ sla: SlaReport }>()

const MAX = 150

const monthElapsedPct = computed(() => {
  const [y, m] = props.sla.month.split('-').map(Number)
  const monthSeconds = new Date(Date.UTC(y!, m!, 1)).getTime() / 1000 - new Date(Date.UTC(y!, m! - 1, 1)).getTime() / 1000
  return Math.min(100, (100 * props.sla.elapsedSeconds) / monthSeconds)
})

const option = computed<EChartsOption>(() => {
  const used = props.sla.budgetUsedPct
  const shown = Math.min(MAX, used)
  const color = used > 100 ? chartColors.down : used > 75 ? chartColors.degraded : chartColors.up
  const common = { type: 'gauge', min: 0, max: MAX, startAngle: 210, endAngle: -30, radius: '96%', center: ['50%', '56%'] }
  return {
    series: [
      {
        ...common,
        axisLine: {
          lineStyle: {
            width: 10,
            color: [
              [75 / MAX, chartColors.splitLine],
              [100 / MAX, chartColors.extra2],
              [1, chartColors.axisLine],
            ],
          },
        },
        progress: { show: true, width: 10, roundCap: true, itemStyle: { color } },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: { show: true, offsetCenter: [0, '28%'], color: chartColors.text, fontSize: 11 },
        detail: {
          valueAnimation: false,
          offsetCenter: [0, '-4%'],
          fontSize: 26,
          fontWeight: 700,
          color: chartColors.textStrong,
          formatter: () => `${Math.round(used)}%`,
        },
        data: [{ value: shown, name: 'budget used' }],
      },
      // Month-elapsed tick: a short pointer only, no dial.
      {
        ...common,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        progress: { show: false },
        anchor: { show: false },
        detail: { show: false },
        title: { show: false },
        pointer: {
          show: true,
          icon: 'rect',
          length: 12,
          width: 2,
          offsetCenter: [0, '-92%'],
          itemStyle: { color: chartColors.textStrong },
        },
        tooltip: { formatter: () => `${Math.round(monthElapsedPct.value)}% of the month elapsed` },
        data: [{ value: Math.min(MAX, monthElapsedPct.value) }],
      },
    ],
    tooltip: { trigger: 'item' },
  }
})
</script>

<template>
  <div class="h-48 w-60 shrink-0">
    <BaseChart :option="option" />
  </div>
</template>
