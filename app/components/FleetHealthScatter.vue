<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, stateColor, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { formatMs, formatPct, median, siteName, siteState } from '../utils/fleetStats'
import { formatCount } from '../utils/logFormat'

/**
 * Latency (x, 24h p95) against reliability (y, 7d uptime), both on log scales. The y axis plots
 * downtime upside down, so 99.9% and 99% get room and one very unreliable site can't flatten the
 * rest. The dividers are the fleet's median degraded threshold and 99% uptime. Dot size is
 * traffic, colour is status.
 */
const props = defineProps<{ sites: SiteSummary[]; requestsBySite: Map<number, number> }>()
const router = useRouter()

const DOWNTIME_OK = 1
/** A log axis has no zero; anything better than 99.99% sits on the top edge. */
const DOWNTIME_MIN = 0.01
const downtime = (s: SiteSummary) => Math.max(DOWNTIME_MIN, 100 - s.uptime7d!)

const points = computed(() =>
  props.sites.filter((s) => s.p95Ms24h !== null && s.p95Ms24h > 0 && s.uptime7d !== null),
)
const missing = computed(() => props.sites.length - points.value.length)

const option = computed<EChartsOption>(() => {
  const slow = median(props.sites.map((s) => (s.degradedMs > 0 ? s.degradedMs : null))) ?? 2000
  const maxRequests = Math.max(1, ...props.requestsBySite.values())
  const xs = points.value.map((s) => s.p95Ms24h!)
  const xMin = Math.max(1, Math.floor(Math.min(slow / 4, ...xs) * 0.8))
  const xMax = Math.ceil(Math.max(slow * 2, ...xs) * 1.3)
  const worst = Math.max(10, ...points.value.map(downtime)) > 10 ? 100 : 10

  const quadrant = (name: string, from: number[], to: number[], position: string) => [
    { name, coord: from, label: { position } },
    { coord: to },
  ]

  return {
    grid: { left: 24, right: 24, top: 16, bottom: 24, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const s = p.data.site as SiteSummary | undefined
        if (!s) return ''
        return `<strong>${escapeHtml(siteName(s))}</strong><br/>p95 ${formatMs(s.p95Ms24h)} · uptime 7d ${formatPct(s.uptime7d)}<br/>${formatCount(props.requestsBySite.get(s.id) ?? 0)} requests`
      },
    },
    xAxis: { type: 'log', name: 'p95 response (24h, ms)', nameLocation: 'middle', nameGap: 28, min: xMin, max: xMax },
    yAxis: {
      type: 'log',
      inverse: true,
      min: DOWNTIME_MIN,
      max: worst,
      name: 'uptime (7d)',
      nameLocation: 'middle',
      nameGap: 48,
      axisLabel: { formatter: (v: number) => `${Number((100 - v).toFixed(2))}%` },
    },
    series: [
      {
        type: 'scatter',
        clip: false,
        data: points.value.map((s) => ({
          value: [s.p95Ms24h, downtime(s)],
          site: s,
          symbolSize: 10 + 24 * Math.sqrt((props.requestsBySite.get(s.id) ?? 0) / maxRequests),
          itemStyle: { color: stateColor(siteState(s)), borderColor: chartColors.surface, borderWidth: 2 },
        })),
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          lineStyle: { color: chartColors.neutral, type: 'dashed' },
          data: [{ xAxis: slow }, { yAxis: DOWNTIME_OK }],
        },
        markArea: {
          silent: true,
          itemStyle: { color: 'transparent' },
          label: { color: chartColors.text, fontSize: 12, fontWeight: 600 },
          data: [
            quadrant('healthy', [xMin, DOWNTIME_MIN], [slow, DOWNTIME_OK], 'insideTopLeft'),
            quadrant('slow', [slow, DOWNTIME_MIN], [xMax, DOWNTIME_OK], 'insideTopRight'),
            quadrant('flaky', [xMin, DOWNTIME_OK], [slow, worst], 'insideBottomLeft'),
            quadrant('on fire', [slow, DOWNTIME_OK], [xMax, worst], 'insideBottomRight'),
          ],
        },
      },
    ],
  }
})

function onClick(params: any) {
  const site = params.data?.site as SiteSummary | undefined
  if (site) router.push(`/sites/${site.id}`)
}
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-3">
      Speed and reliability
      <template v-if="missing" #actions>
        <span class="text-xs text-tertiary">{{ missing }} without data</span>
      </template>
    </UiSectionHeading>
    <div class="h-[460px]"><BaseChart :option="option" @click="onClick" /></div>
  </UiCard>
</template>
