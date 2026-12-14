<script setup lang="ts">
import type { FleetDailyPerformance, SiteSummary } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { formatMs, median, siteHostname } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/**
 * Site × day grid of daily p95, worst sites on top. Shows which sites regressed and when, and
 * whether regressions line up across sites (same host, same deploy). Click a row to open the
 * site's performance tab. With `groups`, sites are bunched under a heading row per group.
 */
const props = defineProps<{ series: FleetDailyPerformance[]; sites: SiteSummary[]; groups?: SiteGroup[] }>()
const router = useRouter()

const ROW_PX = 20

const model = computed(() => {
  const names = new Map(props.sites.map((s) => [s.id, s.name || siteHostname(s)]))
  // Rank by the median of each site's daily p95s across the range — robust to one bad day.
  const ranked = props.series
    .filter((s) => names.has(s.siteId))
    .map((s) => ({ ...s, score: median(s.days.map((d) => d.p95Ms)) }))
    .filter((s) => s.score !== null)
    .sort((a, b) => a.score! - b.score!) // ascending: ECharts puts category 0 at the bottom

  const dates = ranked[0]?.days.map((d) => d.date) ?? []

  // Rows bottom-up. Grouped: the first group goes last (top), each followed by its heading.
  type Row = { label: string; site?: (typeof ranked)[number] }
  const toRow = (site: (typeof ranked)[number]): Row => ({ label: names.get(site.siteId)!, site })
  const rows: Row[] = props.groups
    ? [...props.groups].reverse().flatMap((g) => {
        const ids = new Set(g.sites.map((s) => s.id))
        const members = ranked.filter((s) => ids.has(s.siteId)).map(toRow)
        return members.length ? [...members, { label: g.title }] : []
      })
    : ranked.map(toRow)
  const cells: [number, number, number][] = []
  const all: number[] = []
  rows.forEach((row, y) =>
    row.site?.days.forEach((d, x) => {
      if (d.p95Ms === null) return
      cells.push([x, y, Math.round(d.p95Ms)])
      all.push(d.p95Ms)
    }),
  )
  // Clip the scale at the 95th percentile of cells so one outage-day doesn't wash out the rest.
  all.sort((a, b) => a - b)
  const max = all.length ? all[Math.min(all.length - 1, Math.floor(all.length * 0.95))]! : 1

  return {
    rows,
    dates,
    cells,
    max: Math.max(1, Math.round(max)),
    labels: rows.map((r) => r.label),
    headings: new Set(rows.flatMap((r, i) => (r.site ? [] : [i]))),
  }
})

const option = computed<EChartsOption>(() => {
  const m = model.value
  return {
    grid: { left: 8, right: 16, top: 8, bottom: 56, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const [x, y, v] = p.data as [number, number, number]
        return `<strong>${m.labels[y]}</strong><br/>${m.dates[x]} · p95 ${formatMs(v)}`
      },
    },
    xAxis: {
      type: 'category',
      data: m.dates.map((d) => d.slice(5)),
      splitArea: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'category',
      data: m.labels,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: {
        width: 160,
        overflow: 'truncate',
        interval: 0,
        formatter: (value: string, i: number) => (m.headings.has(i) ? `{group|${value}}` : value),
        rich: { group: { fontWeight: 'bold', color: chartColors.textStrong } },
      },
    },
    visualMap: {
      min: 0,
      max: m.max,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemHeight: 160,
      itemWidth: 10,
      text: [formatMs(m.max) + '+', '0'],
      textStyle: { color: chartColors.text },
      inRange: { color: [...chartColors.seq] },
    },
    series: [
      {
        type: 'heatmap',
        data: m.cells,
        itemStyle: { borderColor: chartColors.surface, borderWidth: 2, borderRadius: 3 },
        emphasis: { itemStyle: { borderColor: chartColors.textStrong, borderWidth: 1 } },
      },
    ],
  }
})

const height = computed(() => Math.max(160, model.value.rows.length * ROW_PX + 80))

function onClick(params: any) {
  const y = params?.data?.[1]
  const site = typeof y === 'number' ? model.value.rows[y]?.site : undefined
  if (site) router.push(`/sites/${site.siteId}/performance`)
}
</script>

<template>
  <div v-if="model.rows.length" :style="{ height: `${height}px` }">
    <BaseChart :option="option" class="cursor-pointer" @click="onClick" />
  </div>
  <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No response-time data in range</div>
</template>
