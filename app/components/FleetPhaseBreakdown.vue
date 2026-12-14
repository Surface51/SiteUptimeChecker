<script setup lang="ts">
import type { FleetPhaseAverages, SiteSummary } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { escapeHtml, mean } from '../utils/fleetPerf'
import { formatMs, siteHostname } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/**
 * Where the time goes: DNS, TCP, TLS, server wait and transfer, stacked. One bar per group (each
 * site counting equally), or per site when ungrouped. Separates a slow server from a slow network.
 */
const props = defineProps<{ sites: SiteSummary[]; groups?: SiteGroup[]; days: number }>()

// Raw checks, which this is built from, are only kept about 30 days.
const range = computed(() => Math.min(props.days, 30))
const { data } = useFetch<{ days: number; sites: FleetPhaseAverages[] }>('/api/fleet/phases', {
  query: computed(() => ({ days: range.value })),
  default: () => ({ days: 30, sites: [] }),
})

const PHASES = [
  { key: 'dns', label: 'DNS' },
  { key: 'tcp', label: 'TCP' },
  { key: 'tls', label: 'TLS' },
  { key: 'wait', label: 'Server wait' },
  { key: 'transfer', label: 'Transfer' },
] as const

const bars = computed(() => {
  const bySite = new Map(data.value.sites.map((s) => [s.siteId, s]))
  const sets = props.groups
    ? props.groups.map((g) => ({ label: g.title, sites: g.sites }))
    : props.sites.map((s) => ({ label: s.name || siteHostname(s), sites: [s] }))
  return sets
    .flatMap(({ label, sites }) => {
      const rows = sites.flatMap((s) => bySite.get(s.id) ?? [])
      if (!rows.length) return []
      const phases = PHASES.map((p) => mean(rows.map((r) => r[p.key]))!)
      return [{ label, phases, total: phases.reduce((a, b) => a + b, 0) }]
    })
    .sort((a, b) => a.total - b.total) // ascending: ECharts puts category 0 at the bottom
})

const option = computed<EChartsOption>(() => {
  const b = bars.value
  return {
    grid: { left: 8, right: 24, top: 36, bottom: 8, containLabel: true },
    legend: { top: 0, left: 0, itemWidth: 14 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any[]) => {
        const bar = b[params[0]?.dataIndex ?? 0]
        if (!bar) return ''
        return [
          `<strong>${escapeHtml(bar.label)}</strong> · ${formatMs(bar.total)}`,
          ...PHASES.map((p, i) => `${p.label}: ${formatMs(bar.phases[i]!)}`),
        ].join('<br/>')
      },
    },
    xAxis: { type: 'value', axisLabel: { formatter: (v: number) => formatMs(v) } },
    yAxis: {
      type: 'category',
      data: b.map((x) => x.label),
      axisTick: { show: false },
      axisLabel: { width: 160, overflow: 'truncate', interval: 0 },
    },
    series: PHASES.map((p, i) => ({
      name: p.label,
      type: 'bar',
      stack: 'phases',
      barMaxWidth: 22,
      itemStyle: { color: chartColors.categorical[i], borderColor: chartColors.surface, borderWidth: 1 },
      data: b.map((x) => Math.round(x.phases[i]!)),
    })),
  }
})

const height = computed(() => Math.max(160, bars.value.length * 30 + 70))
</script>

<template>
  <div class="flex flex-col gap-2">
    <p class="text-xs text-tertiary">Average per successful check over the last {{ range }} days.</p>
    <div v-if="bars.length" :style="{ height: `${height}px` }">
      <BaseChart :option="option" />
    </div>
    <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No timing data in range</div>
  </div>
</template>
