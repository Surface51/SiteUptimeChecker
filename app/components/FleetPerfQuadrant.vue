<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, statusColor, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { formatMs, median, siteHostname } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/**
 * Server latency (x, trailing-24h p95) against front-end quality (y, Lighthouse performance).
 * Reference lines at Lighthouse 90 and the fleet's median degraded threshold split it into
 * quadrants: fast & well built (top-left), slow server (top-right), heavy front end (bottom-left),
 * both (bottom-right). Dot color is current status, or the group when `groups` is given (toggle
 * them in the legend); size is check volume. Click opens the site.
 */
const props = defineProps<{ sites: SiteSummary[]; formFactor: 'mobile' | 'desktop'; groups?: SiteGroup[] }>()
const router = useRouter()

const LH_GOOD = 90

const points = computed(() =>
  props.sites
    .map((s) => ({
      site: s,
      x: s.p95Ms24h,
      y: props.formFactor === 'mobile' ? s.latestPerformance : s.latestPerformanceDesktop,
    }))
    .filter((p): p is { site: SiteSummary; x: number; y: number } => p.x !== null && p.y !== null),
)

const missing = computed(() => props.sites.length - points.value.length)

const option = computed<EChartsOption>(() => {
  const threshold = median(props.sites.map((s) => (s.degradedMs > 0 ? s.degradedMs : null)))
  const maxChecks = Math.max(1, ...points.value.map((p) => p.site.checkCount24h))
  const lighthouseBudget = median(props.sites.map((s) => s.budgetLighthouse))
  const latencyBudget = median(props.sites.map((s) => s.budgetP95Ms))

  const dot = (p: (typeof points.value)[number], color: string | undefined) => ({
    value: [Math.round(p.x), Math.round(p.y)],
    site: p.site,
    symbolSize: 8 + 12 * Math.sqrt(p.site.checkCount24h / maxChecks),
    itemStyle: { color, borderColor: chartColors.surface, borderWidth: 2 },
  })
  const referenceLines = {
    silent: true,
    symbol: 'none',
    lineStyle: { color: chartColors.neutral, type: 'dashed', width: 1 },
    label: { color: chartColors.text, fontSize: 10 },
    data: [
      { yAxis: LH_GOOD, label: { formatter: `LH ${LH_GOOD}`, position: 'insideEndTop' } },
      ...(threshold
        ? [{ xAxis: threshold, label: { formatter: `degraded ${formatMs(threshold)}`, position: 'insideEndTop' } }]
        : []),
      ...(lighthouseBudget
        ? [{ yAxis: lighthouseBudget, lineStyle: { color: chartColors.accent }, label: { formatter: `budget ${lighthouseBudget}`, position: 'insideStartTop' } }]
        : []),
      ...(latencyBudget
        ? [{ xAxis: latencyBudget, lineStyle: { color: chartColors.accent }, label: { formatter: `budget ${formatMs(latencyBudget)}`, position: 'insideStartTop' } }]
        : []),
    ],
  }
  const series = props.groups
    ? props.groups.map((g) => {
        const ids = new Set(g.sites.map((s) => s.id))
        const color = chartColors.categorical[g.colorIndex]
        return {
          name: g.title,
          type: 'scatter',
          itemStyle: { color },
          data: points.value.filter((p) => ids.has(p.site.id)).map((p) => dot(p, color)),
        }
      })
    : [{ type: 'scatter', data: points.value.map((p) => dot(p, statusColor(p.site.latestCheck?.status))) }]

  return {
    grid: { left: 8, right: 24, top: props.groups ? 56 : 24, bottom: 8, containLabel: true },
    ...(props.groups ? { legend: { top: 0, left: 0 } } : {}),
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const s = p.data.site as SiteSummary
        return `<strong>${escapeHtml(s.name || siteHostname(s))}</strong><br/>p95 ${formatMs(p.data.value[0])} · Lighthouse ${p.data.value[1]}<br/>${s.checkCount24h} checks / 24h`
      },
    },
    xAxis: {
      type: 'value',
      name: 'p95 response (24h)',
      nameLocation: 'middle',
      nameGap: 28,
      min: 0,
      axisLabel: { formatter: (v: number) => formatMs(v) },
    },
    yAxis: { type: 'value', name: 'Lighthouse', min: 0, max: 100 },
    // The reference lines hang off their own empty series so hiding a group doesn't remove them.
    series: [...series, { type: 'scatter', data: [], markLine: referenceLines }],
  }
})

function onClick(params: any) {
  const site = params?.data?.site as SiteSummary | undefined
  if (site) router.push(`/sites/${site.id}/performance`)
}
</script>

<template>
  <div v-if="points.length" class="flex flex-col gap-2">
    <div class="h-80">
      <BaseChart :option="option" class="cursor-pointer" @click="onClick" />
    </div>
    <p v-if="missing" class="text-xs text-tertiary">
      {{ missing }} {{ missing === 1 ? 'site has' : 'sites have' }} no {{ formFactor }} Lighthouse score or recent checks
      and {{ missing === 1 ? 'is' : 'are' }} not plotted.
    </p>
  </div>
  <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">
    No sites with both recent checks and a {{ formFactor }} Lighthouse score
  </div>
</template>
