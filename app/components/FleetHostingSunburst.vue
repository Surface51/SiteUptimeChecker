<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, stateColor, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { siteName, siteState, statusRank } from '../utils/fleetStats'
import { groupSites } from '../utils/siteGroups'

/** Hosting → platform → site. Outer segments carry status; click one to open the site. */
const props = defineProps<{ sites: SiteSummary[] }>()
const router = useRouter()

const option = computed<EChartsOption>(() => ({
  tooltip: {
    trigger: 'item',
    formatter: (p: any) =>
      escapeHtml(
        (p.treePathInfo ?? [])
          .map((t: any) => t.name)
          .filter(Boolean)
          .join(' › '),
      ) + (p.data?.site ? ` · ${siteState(p.data.site)}` : ` · ${p.value} sites`),
  },
  series: [
    {
      type: 'sunburst',
      radius: ['12%', '98%'],
      sort: undefined,
      nodeClick: false,
      itemStyle: { color: chartColors.extra1, borderColor: chartColors.surface, borderWidth: 2 },
      label: { color: '#fff', fontSize: 10, minAngle: 6, overflow: 'truncate' },
      levels: [
        {},
        { r0: '12%', r: '42%', label: { rotate: 'tangential', fontWeight: 600, minAngle: 16 } },
        { r0: '42%', r: '68%', itemStyle: { opacity: 0.7 }, label: { rotate: 'tangential', minAngle: 20 } },
        { r0: '68%', r: '98%', label: { rotate: 'radial', width: 60 } },
      ],
      data: groupSites(props.sites, 'hosting').map((hosting) => ({
        name: hosting.title,
        children: groupSites(hosting.sites, 'platform').map((platform) => ({
          name: platform.title,
          children: [...platform.sites]
            .sort((a, b) => statusRank(a.latestCheck?.status) - statusRank(b.latestCheck?.status))
            .map((s) => ({
              name: siteName(s),
              value: 1,
              site: s,
              itemStyle: { color: stateColor(siteState(s)) },
            })),
        })),
      })),
    },
  ],
}))

function onClick(params: any) {
  const site = params.data?.site as SiteSummary | undefined
  if (site) router.push(`/sites/${site.id}`)
}
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-3">By hosting and platform</UiSectionHeading>
    <div class="h-[460px]"><BaseChart :option="option" @click="onClick" /></div>
  </UiCard>
</template>
