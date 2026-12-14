<script setup lang="ts">
import type { IncidentTimeline } from '#shared/types'
import { chartColors, echarts, parseDbTime, type EChartsOption } from '../utils/echarts'
import { formatShortDuration, siteHostname } from '../utils/fleetStats'

/**
 * Fleet incident timeline: one row per affected site, incidents as red spans and maintenance as
 * blue spans along a shared time axis. Outages that line up vertically across rows point at a
 * shared cause (same host, same upstream). Open incidents run to "now". Click a span to open it.
 */
const props = defineProps<{ timeline: IncidentTimeline }>()
const router = useRouter()

// Incident timestamps are SQLite "YYYY-MM-DD HH:MM:SS" UTC; maintenance ones are ISO-8601.
const isoTime = (s: string) => new Date(s).getTime()

const model = computed(() => {
  const t = props.timeline
  const from = parseDbTime(t.from)
  const to = parseDbTime(t.to)

  const rowsById = new Map<number, { siteId: number; label: string; downSeconds: number }>()
  const row = (siteId: number, name: string | null, url: string) => {
    let r = rowsById.get(siteId)
    if (!r) rowsById.set(siteId, (r = { siteId, label: name || siteHostname({ url }), downSeconds: 0 }))
    return r
  }
  for (const i of t.incidents) row(i.siteId, i.siteName, i.siteUrl).downSeconds += i.durationSeconds ?? 0
  for (const m of t.maintenance) row(m.siteId, m.siteName, m.siteUrl)

  // Most downtime on top. ECharts puts category 0 at the bottom, so sort ascending.
  const rows = [...rowsById.values()].sort((a, b) => a.downSeconds - b.downSeconds)
  const index = new Map(rows.map((r, i) => [r.siteId, i]))

  type Span = { value: [number, number, number, number]; kind: 'incident' | 'maintenance'; label: string; detail: string; href: string }
  const spans: Span[] = []
  for (const i of t.incidents) {
    const start = Math.max(from, parseDbTime(i.startedAt))
    const end = i.endedAt ? Math.min(to, parseDbTime(i.endedAt)) : to
    spans.push({
      value: [index.get(i.siteId)!, start, end, i.durationSeconds ?? 0],
      kind: 'incident',
      label: rows[index.get(i.siteId)!]!.label,
      detail: `${i.endedAt ? '' : 'Open · '}${formatShortDuration(i.durationSeconds)}${i.cause ? ` · ${i.cause}` : ''}`,
      href: `/sites/${i.siteId}/incidents`,
    })
  }
  for (const m of t.maintenance) {
    const start = Math.max(from, isoTime(m.startsAt))
    const end = Math.min(to, isoTime(m.endsAt))
    spans.push({
      value: [index.get(m.siteId)!, start, end, (end - start) / 1000],
      kind: 'maintenance',
      label: rows[index.get(m.siteId)!]!.label,
      detail: `Maintenance${m.reason ? ` · ${m.reason}` : ''}`,
      href: `/sites/${m.siteId}`,
    })
  }
  return { rows, spans, from, to }
})

const option = computed<EChartsOption>(() => {
  const m = model.value
  const fill = { incident: chartColors.down, maintenance: chartColors.maint }
  return {
    grid: { left: 8, right: 16, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const s = p.data
        const fmt = (ms: number) => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
        return `<strong>${s.label}</strong><br/>${s.detail}<br/>${fmt(s.value[1])} → ${fmt(s.value[2])}`
      },
    },
    xAxis: { type: 'time', min: m.from, max: m.to, splitLine: { show: true } },
    yAxis: {
      type: 'category',
      data: m.rows.map((r) => r.label),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { width: 160, overflow: 'truncate' },
    },
    dataZoom: [{ type: 'inside', xAxisIndex: 0, filterMode: 'weakFilter' }],
    series: [
      {
        type: 'custom',
        encode: { x: [1, 2], y: 0 },
        data: m.spans,
        renderItem: (params: any, api: any) => {
          const y = api.value(0)
          const start = api.coord([api.value(1), y])
          const end = api.coord([api.value(2), y])
          const band = api.size([0, 1])[1]
          const h = Math.min(14, band * 0.6)
          // Keep very short incidents visible: at least 3px wide.
          const width = Math.max(3, end[0] - start[0])
          const kind = m.spans[params.dataIndex]!.kind
          const rect = { x: start[0], y: start[1] - h / 2, width, height: h }
          // Spans that run past a zoomed-in edge are cut at the grid, not drawn over the labels.
          const clipped = echarts.graphic.clipRectByRect(rect, params.coordSys)
          if (!clipped) return null
          return {
            type: 'rect',
            shape: { ...clipped, r: 3 },
            style: { fill: fill[kind], opacity: kind === 'maintenance' ? 0.55 : 1 },
            emphasis: { style: { stroke: chartColors.textStrong, lineWidth: 1 } },
          }
        },
      },
    ],
  }
})

const height = computed(() => Math.max(120, model.value.rows.length * 28 + 48))

function onClick(params: any) {
  const href = params?.data?.href
  if (href) router.push(href)
}
</script>

<template>
  <div v-if="model.rows.length" class="flex flex-col gap-3">
    <div :style="{ height: `${height}px` }">
      <BaseChart :option="option" class="cursor-pointer" @click="onClick" />
    </div>
    <div class="flex gap-5 text-xs text-secondary">
      <span class="inline-flex items-center gap-1.5"><span class="h-2 w-4 rounded-sm bg-down" /> Incident</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-2 w-4 rounded-sm bg-maint opacity-60" /> Maintenance</span>
    </div>
  </div>
  <div v-else class="flex h-24 items-center justify-center text-sm text-tertiary">No incidents in this window</div>
</template>
