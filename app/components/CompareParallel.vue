<script setup lang="ts">
import type { CompareRow } from '#shared/types'
import { chartColors, comparePalette, type EChartsOption } from '../utils/echarts'
import { siteHostname } from '../utils/fleetStats'

/**
 * One line per compared site across every headline metric at once. Each axis is oriented so
 * "better" is at the top (latency axes are inverted), so a line that stays high is a site that's
 * good across the board. Drag along any axis to brush a range and highlight the sites in it.
 */
const props = defineProps<{ rows: CompareRow[] }>()

interface Dim {
  name: string
  get: (r: CompareRow) => number | null
  inverse?: boolean
  unit?: string
  max?: number
}

const DIMS: Dim[] = [
  { name: 'Uptime 30d', get: (r) => r.uptime30d, unit: '%', max: 100 },
  { name: 'p95', get: (r) => r.p95Ms, inverse: true, unit: 'ms' },
  { name: 'TTFB', get: (r) => r.phases.ttfb, inverse: true, unit: 'ms' },
  { name: 'LH perf', get: (r) => r.lighthouse.performance, max: 100 },
  { name: 'LH a11y', get: (r) => r.lighthouse.accessibility, max: 100 },
  { name: 'LH SEO', get: (r) => r.lighthouse.seo, max: 100 },
  { name: 'SSL days', get: (r) => r.sslDaysRemaining },
]

const option = computed<EChartsOption>(() => {
  const palette = comparePalette()
  return {
    legend: { top: 0, left: 0, textStyle: { fontSize: 11 } },
    parallel: { left: 48, right: 56, top: 72, bottom: 24 },
    parallelAxis: DIMS.map((d, i) => {
      const vals = props.rows.map(d.get).filter((v): v is number => v !== null)
      const lo = vals.length ? Math.min(...vals) : 0
      return {
        dim: i,
        name: d.name,
        inverse: d.inverse,
        // An inverted axis would otherwise draw its name at the bottom.
        nameLocation: d.inverse ? 'start' : 'end',
        max: d.max,
        // Uptime clusters near 100 — start the axis just under the worst site so lines separate.
        min: d.name === 'Uptime 30d' ? Math.max(0, Math.floor(lo - 0.5)) : 0,
        axisLabel: { formatter: (v: number) => (d.unit === 'ms' ? `${v}ms` : d.unit === '%' ? `${v}%` : `${v}`) },
        nameTextStyle: { color: chartColors.textStrong, fontSize: 11 },
        areaSelectStyle: { color: chartColors.primary, opacity: 0.1, borderColor: chartColors.primary },
      }
    }),
    tooltip: { trigger: 'item' },
    series: props.rows.map((r, i) => {
      const color = palette[i % palette.length]
      return {
        name: r.site.name || siteHostname(r.site),
        type: 'parallel',
        lineStyle: { color, width: 2, opacity: 0.9 },
        inactiveOpacity: 0.08,
        activeOpacity: 1,
        data: [DIMS.map((d) => {
          const v = d.get(r)
          return v === null ? '-' : Math.round(v * 100) / 100
        })],
      }
    }),
  }
})
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-1">All metrics at a glance</UiSectionHeading>
    <p class="mb-4 text-xs text-tertiary">Higher is better on every axis. Drag along an axis to filter.</p>
    <div class="h-80">
      <BaseChart :option="option" />
    </div>
  </UiCard>
</template>
