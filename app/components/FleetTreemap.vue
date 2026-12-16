<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, stateColor, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { formatMs, formatPct, siteName, siteState } from '../utils/fleetStats'
import { groupSites } from '../utils/siteGroups'
import { formatCount } from '../utils/logFormat'

/**
 * Hosting → site. Area is request volume, with a floor so sites without logs stay visible; if no
 * site has logs every box is the same size. Colour is status, and healthy sites get darker the
 * slower their p95. Click a hosting title to zoom in, a site to open it.
 */
const props = defineProps<{ sites: SiteSummary[]; requestsBySite: Map<number, number> }>()
const router = useRouter()

const option = computed<EChartsOption>(() => {
  const max = Math.max(0, ...props.sites.map((s) => props.requestsBySite.get(s.id) ?? 0))
  const floor = max ? max * 0.02 : 1
  const slowest = Math.max(1, ...props.sites.map((s) => s.p95Ms24h ?? 0))

  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const s = p.data?.site as SiteSummary | undefined
        if (!s) return escapeHtml(p.name)
        return `<strong>${escapeHtml(siteName(s))}</strong><br/>${siteState(s)} · p95 ${formatMs(s.p95Ms24h)} · uptime ${formatPct(s.uptime24h)}<br/>${formatCount(props.requestsBySite.get(s.id) ?? 0)} requests`
      },
    },
    series: [
      {
        type: 'treemap',
        name: 'All hosting',
        left: 0,
        right: 0,
        top: 0,
        bottom: 28,
        roam: false,
        nodeClick: 'zoomToNode',
        breadcrumb: { bottom: 0, itemStyle: { color: chartColors.splitLine, textStyle: { color: chartColors.textStrong } } },
        label: { color: '#fff', fontSize: 11, overflow: 'truncate' },
        upperLabel: { show: true, height: 22, color: chartColors.textStrong, fontWeight: 600 },
        itemStyle: { borderColor: chartColors.surface, borderWidth: 1, gapWidth: 2 },
        levels: [{ upperLabel: { show: false }, itemStyle: { borderWidth: 0, gapWidth: 6 } }, { itemStyle: { borderColor: chartColors.splitLine, borderWidth: 3 } }],
        data: groupSites(props.sites, 'hosting').map((group) => ({
          name: group.title,
          children: group.sites.map((s) => {
            const state = siteState(s)
            // Alpha goes into the colour (as a hex byte): item opacity would fade the label too.
            const alpha = state === 'up' ? 0.55 + 0.45 * Math.sqrt((s.p95Ms24h ?? 0) / slowest) : 1
            const shade = Math.round(alpha * 255).toString(16).padStart(2, '0')
            return {
              name: siteName(s),
              value: Math.max(floor, max ? (props.requestsBySite.get(s.id) ?? 0) : 1),
              site: s,
              itemStyle: { color: `${stateColor(state)}${shade}` },
            }
          }),
        })),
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
  <BaseChart :option="option" @click="onClick" />
</template>
