<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, parseDbTime, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { siteName, statusRank } from '../utils/fleetStats'

/**
 * One row per site, one cell per recent check, newest on the right. Columns count checks rather
 * than clock time, since sites are checked at different intervals. Click a row to open the site.
 */
const props = defineProps<{ sites: SiteSummary[] }>()
const router = useRouter()

const ROW_PX = 20
const COLUMNS = 40
const STATUSES = ['down', 'degraded', 'up'] as const

// A category axis draws from the bottom up, so the worst site goes last to appear on top.
const rows = computed(() =>
  [...props.sites]
    .sort((a, b) => statusRank(a.latestCheck?.status) - statusRank(b.latestCheck?.status) || siteName(a).localeCompare(siteName(b)))
    .reverse(),
)

const option = computed<EChartsOption>(() => ({
  grid: { left: 160, right: 8, top: 0, bottom: 0 },
  tooltip: {
    trigger: 'item',
    formatter: (p: any) => {
      const site = rows.value[p.value[1]]!
      const at = new Date(p.data.at).toLocaleString()
      return `<strong>${escapeHtml(siteName(site))}</strong><br/>${STATUSES[p.value[2]]} · ${at}`
    },
  },
  xAxis: { type: 'category', data: Array.from({ length: COLUMNS }, (_, i) => i), show: false },
  yAxis: {
    type: 'category',
    data: rows.value.map((s) => String(s.id)),
    axisLine: { show: false },
    axisTick: { show: false },
    triggerEvent: true,
    axisLabel: {
      interval: 0,
      width: 148,
      overflow: 'truncate',
      color: chartColors.textStrong,
      fontSize: 11,
      formatter: (id: string) => {
        const site = rows.value.find((s) => String(s.id) === id)
        return site ? siteName(site) : id
      },
    },
  },
  visualMap: {
    type: 'piecewise',
    show: false,
    dimension: 2,
    pieces: STATUSES.map((status, value) => ({ value, color: chartColors[status] })),
  },
  series: [
    {
      type: 'heatmap',
      itemStyle: { borderColor: chartColors.surface, borderWidth: 2, borderRadius: 2 },
      data: rows.value.flatMap((site, y) => {
        const ticks = site.statusTicks.slice(-COLUMNS)
        const offset = COLUMNS - ticks.length
        return ticks.map((t, x) => ({
          value: [x + offset, y, STATUSES.indexOf(t.status)],
          at: parseDbTime(t.checkedAt),
        }))
      }),
    },
  ],
}))

function onClick(params: any) {
  const site =
    params.componentType === 'yAxis'
      ? rows.value.find((s) => String(s.id) === params.value)
      : rows.value[params.value?.[1]]
  if (site) router.push(`/sites/${site.id}`)
}
</script>

<template>
  <div :style="{ height: `${rows.length * ROW_PX}px` }">
    <BaseChart :option="option" @click="onClick" />
  </div>
</template>
