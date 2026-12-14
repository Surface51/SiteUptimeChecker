<script setup lang="ts">
import type { FleetDailyPerformance, FleetEvent, FleetEventType, SiteSummary } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { formatMs, median, siteHostname } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/**
 * Fleet latency per day: the typical site's p50 and p95 (medians across sites, so one slow
 * outlier doesn't move the line) with the band between them shaded, plus the single worst site's
 * p95 dashed above. One y-axis, all in ms. With `groups`, it draws the median p50 of each group
 * instead. Incidents, maintenance and content changes sit as markers along the bottom.
 */
const props = defineProps<{
  series: FleetDailyPerformance[]
  sites: SiteSummary[]
  events: FleetEvent[]
  groups?: SiteGroup[]
}>()

const EVENT_KINDS: { type: FleetEventType; name: string; symbol: string; color: () => string }[] = [
  { type: 'incident', name: 'Incidents', symbol: 'triangle', color: () => chartColors.down },
  { type: 'maintenance', name: 'Maintenance', symbol: 'rect', color: () => chartColors.maint },
  { type: 'content', name: 'Content changes', symbol: 'diamond', color: () => chartColors.degraded },
]
const EVENTS_PER_TOOLTIP = 6

/** Events of the sites on screen, by day. */
const eventsByDate = computed(() => {
  const names = new Map(props.sites.map((s) => [s.id, s.name || siteHostname(s)]))
  const byDate = new Map<string, (FleetEvent & { site: string })[]>()
  for (const e of props.events) {
    const site = names.get(e.siteId)
    if (site === undefined) continue
    byDate.set(e.date, [...(byDate.get(e.date) ?? []), { ...e, site }])
  }
  return byDate
})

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
  const dates = r.map((x) => x.date)

  const eventSeries = EVENT_KINDS.map((kind, lane) => ({
    name: kind.name,
    type: 'scatter',
    symbol: kind.symbol,
    symbolSize: 8,
    symbolOffset: [0, -6 - lane * 10],
    itemStyle: { color: kind.color() },
    // One slot per day, so a point's dataIndex lines up with the date axis.
    data: dates.map((d) => (eventsByDate.value.get(d)?.some((e) => e.type === kind.type) ? 0 : null)),
  }))

  const eventLines = (date: string) => {
    const events = eventsByDate.value.get(date) ?? []
    const lines = events
      .slice(0, EVENTS_PER_TOOLTIP)
      .map((e) => `<span style="opacity:.7">${e.type}</span> ${escapeHtml(e.site)}: ${escapeHtml(e.label.slice(0, 80))}`)
    if (events.length > EVENTS_PER_TOOLTIP) lines.push(`+ ${events.length - EVENTS_PER_TOOLTIP} more`)
    return lines
  }

  const groupLines = (props.groups ?? []).map((g) => {
    const ids = new Set(g.sites.map((s) => s.id))
    const members = props.series.filter((s) => ids.has(s.siteId))
    const color = chartColors.categorical[g.colorIndex]
    return {
      name: g.title,
      type: 'line',
      data: dates.map((_, i) => round(median(members.map((s) => s.days[i]!.p50Ms)))),
      lineStyle: { width: 2, color },
      itemStyle: { color },
      symbol: 'none',
    }
  })
  const budget = median(props.sites.map((s) => s.budgetP95Ms))

  return {
    grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
    legend: {
      top: 0,
      left: 0,
      data: [
        ...(props.groups ? groupLines.map((g) => g.name) : ['Median p50', 'Median p95', 'Worst site p95']),
        ...EVENT_KINDS.map((k) => k.name),
      ],
      itemWidth: 14,
    },
    tooltip: {
      trigger: 'axis',
      formatter: (params: any[]) => {
        const i = params[0]?.dataIndex ?? 0
        const row = r[i]!
        const figures = props.groups
          ? groupLines.map((g) => `${escapeHtml(g.name)}: ${formatMs(g.data[i] ?? null)} p50`)
          : [
              `Median p50: ${formatMs(row.p50)}`,
              `Median p95: ${formatMs(row.p95)}`,
              `Worst site p95: ${formatMs(row.worst)}`,
            ]
        return [`<strong>${row.date}</strong>`, ...figures, ...eventLines(row.date)].join('<br/>')
      },
    },
    xAxis: { type: 'category', data: r.map((x) => x.date.slice(5)), boundaryGap: false },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => formatMs(v) } },
    dataZoom: [{ type: 'inside' }],
    series: [
      ...(props.groups
        ? groupLines
        : [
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
            ...(budget
              ? {
                  markLine: {
                    silent: true,
                    symbol: 'none',
                    lineStyle: { color: chartColors.neutral, type: 'dotted', width: 1 },
                    label: { color: chartColors.text, fontSize: 10, position: 'insideEndTop' },
                    data: [{ yAxis: budget, name: 'budget', label: { formatter: `median p95 budget ${formatMs(budget)}` } }],
                  },
                }
              : {}),
          },
          {
            name: 'Worst site p95',
            type: 'line',
            data: r.map((x) => round(x.worst)),
            lineStyle: { width: 2, type: 'dashed', color: chartColors.accent },
            itemStyle: { color: chartColors.accent },
            symbol: 'none',
          },
          ]),
      ...eventSeries,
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
