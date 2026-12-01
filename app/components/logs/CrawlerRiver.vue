<script setup lang="ts">
import { chartColors, type EChartsOption } from '~/utils/echarts'
import { formatCount, logTimeMs } from '~/utils/logFormat'

/**
 * Crawler volume over time as a ThemeRiver: one band per busy bot (top 6) plus "Other bots",
 * so shifts in who is crawling — a new AI crawler ramping up, Googlebot backing off — read as
 * bands widening and narrowing. Bands take the validated categorical slots in fixed order by
 * total volume; "Other bots" is always neutral. The legend names every band, and the "Top bots"
 * table on the same page is the exact-number view.
 */
const props = defineProps<{ names: string[]; rows: { bucket: string; series: string; value: number }[] }>()

const ordered = computed(() => {
  const totals = new Map<string, number>()
  for (const r of props.rows) totals.set(r.series, (totals.get(r.series) ?? 0) + Number(r.value))
  const named = props.names.filter((n) => n !== 'Other bots').sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0))
  return props.names.includes('Other bots') ? [...named, 'Other bots'] : named
})

const option = computed<EChartsOption>(() => {
  const cat = chartColors.categorical
  const colors = ordered.value.map((n, i) => (n === 'Other bots' ? chartColors.neutral : cat[i % cat.length]))
  return {
    color: colors,
    legend: { top: 0, left: 0, data: ordered.value, textStyle: { fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: chartColors.axisLine } },
      formatter: (params: any[]) => {
        if (!params.length) return ''
        const when = new Date(params[0].value[0]).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
        const lines = params
          .filter((p) => Number(p.value[1]) > 0)
          .sort((a, b) => b.value[1] - a.value[1])
          .map((p) => `${p.marker}${p.value[2]}: ${formatCount(p.value[1])}`)
        return [`<strong>${when}</strong>`, ...lines].join('<br/>')
      },
    },
    singleAxis: { type: 'time', top: 40, bottom: 28, left: 24, right: 24, axisPointer: { show: true } },
    series: [
      {
        type: 'themeRiver',
        emphasis: { focus: 'series' },
        label: { show: false },
        itemStyle: { borderColor: chartColors.surface, borderWidth: 0.5 },
        // ThemeRiver colours layers in order of each name's first appearance, so feed rows
        // grouped by band in `ordered` order to keep the colour ↔ band mapping fixed.
        data: [...props.rows]
          .sort((a, b) => ordered.value.indexOf(a.series) - ordered.value.indexOf(b.series) || a.bucket.localeCompare(b.bucket))
          .map((r) => [logTimeMs(r.bucket), Number(r.value), r.series]),
      },
    ],
  }
})
</script>

<template>
  <div v-if="rows.length" class="h-72">
    <BaseChart :option="option" />
  </div>
  <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No bot traffic in this range</div>
</template>
