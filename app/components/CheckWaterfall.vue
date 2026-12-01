<script setup lang="ts">
import type { CheckRow } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'

/**
 * Devtools-style request waterfall for one check: one row per phase, each bar starting where the
 * previous phase ended. The check timings are cumulative offsets from request start (see
 * server/utils/checks/httpCheck.ts), so each phase's duration is its offset minus the previous one.
 * Server wait (TTFB) is the one phase in accent — it's the part the site itself controls.
 */
const props = defineProps<{ check: CheckRow }>()

interface Phase {
  label: string
  start: number
  ms: number
  server: boolean
}

const phases = computed<Phase[]>(() => {
  const c = props.check
  const out: Phase[] = []
  let cursor = 0
  const push = (label: string, at: number | null, server = false) => {
    if (at === null || at < cursor) return
    out.push({ label, start: cursor, ms: at - cursor, server })
    cursor = at
  }
  push('DNS lookup', c.timeDns)
  push('TCP connect', c.timeTcp)
  push('TLS handshake', c.timeTls)
  push('Waiting (TTFB)', c.timeTtfb, true)
  if (c.timeTotal !== null && c.timeTotal > cursor) push('Content download', c.timeTotal)
  return out
})

const total = computed(() => props.check.timeTotal ?? phases.value.at(-1)?.start ?? 0)

const option = computed<EChartsOption>(() => {
  const p = phases.value
  // Category 0 renders at the bottom; reverse so the request reads top-down in time order.
  const rows = [...p].reverse()
  return {
    grid: { left: 8, right: 64, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (x: any) => {
        const ph = rows[x.dataIndex]!
        return `<strong>${ph.label}</strong><br/>${Math.round(ph.ms)} ms · starts at ${Math.round(ph.start)} ms`
      },
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: Math.max(1, Math.ceil(total.value)),
      axisLabel: { formatter: '{value} ms' },
    },
    yAxis: {
      type: 'category',
      data: rows.map((r) => r.label),
      axisTick: { show: false },
      axisLine: { show: false },
    },
    series: [
      {
        type: 'bar',
        stack: 'w',
        silent: true,
        itemStyle: { color: 'transparent' },
        data: rows.map((r) => r.start),
      },
      {
        type: 'bar',
        stack: 'w',
        barMaxWidth: 14,
        data: rows.map((r) => ({
          value: Math.max(r.ms, total.value * 0.004),
          itemStyle: { color: r.server ? chartColors.accent : chartColors.primary, borderRadius: 4 },
        })),
        label: {
          show: true,
          position: 'right',
          color: chartColors.textStrong,
          fontSize: 11,
          formatter: (x: any) => `${Math.round(rows[x.dataIndex]!.ms)} ms`,
        },
      },
    ],
  }
})
</script>

<template>
  <div v-if="phases.length" class="flex flex-col gap-2">
    <div :style="{ height: `${phases.length * 30 + 32}px` }">
      <BaseChart :option="option" />
    </div>
    <p class="text-xs text-tertiary">Total {{ Math.round(total) }} ms · server wait (TTFB) in red</p>
  </div>
</template>
