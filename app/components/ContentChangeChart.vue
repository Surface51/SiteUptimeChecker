<script setup lang="ts">
import type { ContentEvidence } from '#shared/types'
import { chartColors, parseDbTime, type EChartsOption } from '~/utils/echarts'
import { formatBytes } from '~/utils/logFormat'
import { formatMs } from '~/utils/fleetStats'

const props = defineProps<{ series: ContentEvidence['series']; alertAt: string }>()

const alertMs = computed(() => parseDbTime(props.alertAt))

// Checks whose body hash differs from the check before them: where the page actually changed.
const hashChanges = computed(() => {
  const out: { t: number; size: number | null; hash: string }[] = []
  let prev: string | null = null
  for (const c of props.series) {
    if (!c.bodyHash) continue
    if (prev !== null && c.bodyHash !== prev) {
      out.push({ t: parseDbTime(c.checkedAt), size: c.contentLength, hash: c.bodyHash })
    }
    prev = c.bodyHash
  }
  return out
})

// Two stacked panels on one shared time axis (size on top, response time below) rather than a
// dual-axis chart: the two measures have unrelated scales.
const option = computed<EChartsOption>(() => {
  const alertLine = (label: boolean) => ({
    symbol: 'none',
    silent: true,
    lineStyle: { color: chartColors.textStrong, type: 'dashed' as const, width: 1 },
    label: label
      ? { formatter: 'Alert', color: chartColors.text, fontSize: 10, position: 'insideEndTop' as const }
      : { show: false },
    data: [{ xAxis: alertMs.value }],
  })

  return {
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    legend: {
      top: 0,
      right: 0,
      data: ['Page size', 'Body hash changed'],
      textStyle: { fontSize: 10 },
      itemHeight: 8,
      itemWidth: 12,
    },
    grid: [
      { left: 64, right: 16, top: 32, height: '46%' },
      { left: 64, right: 16, top: '68%', bottom: 28 },
    ],
    xAxis: [
      { type: 'time', gridIndex: 0, axisLabel: { show: false } },
      { type: 'time', gridIndex: 1 },
    ],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        name: 'Page size',
        nameTextStyle: { fontSize: 10, align: 'left' },
        scale: true,
        axisLabel: { formatter: (v: number) => formatBytes(v) },
      },
      {
        type: 'value',
        gridIndex: 1,
        name: 'Response time',
        nameTextStyle: { fontSize: 10, align: 'left' },
        splitNumber: 2,
        axisLabel: { formatter: (v: number) => formatMs(v) },
      },
    ],
    dataZoom: [{ type: 'inside', xAxisIndex: [0, 1] }],
    tooltip: { trigger: 'axis' },
    series: [
      {
        name: 'Page size',
        type: 'line',
        step: 'end',
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        itemStyle: { color: chartColors.categorical[0] },
        lineStyle: { width: 2, color: chartColors.categorical[0] },
        data: props.series.map((c) => [parseDbTime(c.checkedAt), c.contentLength]),
        tooltip: { valueFormatter: (v: unknown) => (v === null || v === undefined ? '—' : formatBytes(Number(v))) },
        markLine: alertLine(true),
      },
      {
        name: 'Body hash changed',
        type: 'scatter',
        xAxisIndex: 0,
        yAxisIndex: 0,
        symbol: 'diamond',
        symbolSize: 10,
        itemStyle: { color: chartColors.categorical[1], borderColor: chartColors.surface, borderWidth: 2 },
        z: 5,
        data: hashChanges.value.map((h) => ({ value: [h.t, h.size], hash: h.hash })),
        tooltip: {
          trigger: 'item',
          formatter: (p: any) =>
            `Body hash changed<br/>${new Date(p.value[0]).toLocaleString()}<br/>New hash ${String(p.data.hash).slice(0, 12)}`,
        },
      },
      {
        name: 'Response time',
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        showSymbol: false,
        itemStyle: { color: chartColors.neutral },
        lineStyle: { width: 1.5, color: chartColors.neutral },
        data: props.series.map((c) => [parseDbTime(c.checkedAt), c.timeTotal]),
        tooltip: { valueFormatter: (v: unknown) => (v === null || v === undefined ? '—' : formatMs(Number(v))) },
        markLine: alertLine(false),
      },
    ],
  }
})
</script>

<template>
  <UiCard>
    <div class="mb-4 flex flex-wrap items-baseline justify-between gap-3">
      <UiSectionHeading as="h3">Page size and response time, 48h before to 24h after</UiSectionHeading>
      <span class="text-xs text-tertiary">{{ hashChanges.length }} body hash change{{ hashChanges.length === 1 ? '' : 's' }} in this window</span>
    </div>
    <p v-if="series.length === 0" class="text-sm text-tertiary">
      No checks from this window are left. Raw checks are kept for 30 days.
    </p>
    <div v-else class="h-72">
      <BaseChart :option="option" />
    </div>
  </UiCard>
</template>
