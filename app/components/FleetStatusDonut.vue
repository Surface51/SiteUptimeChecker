<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, stateColor, type EChartsOption } from '../utils/echarts'
import { siteState, type SiteState } from '../utils/fleetStats'

const props = defineProps<{ sites: SiteSummary[] }>()

const LABELS: Record<SiteState, string> = {
  up: 'Up',
  degraded: 'Degraded',
  down: 'Down',
  maintenance: 'Maintenance',
  paused: 'Paused',
  unknown: 'No data',
}

const option = computed<EChartsOption>(() => {
  const data = (Object.keys(LABELS) as SiteState[])
    .map((state) => ({
      name: LABELS[state],
      value: props.sites.filter((s) => siteState(s) === state).length,
      itemStyle: { color: stateColor(state) },
    }))
    .filter((d) => d.value > 0)
  return {
    title: {
      text: String(props.sites.length),
      subtext: 'sites',
      left: 'center',
      top: '30%',
      textStyle: { fontSize: 28 },
    },
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { bottom: 0 },
    series: [
      {
        type: 'pie',
        radius: ['58%', '78%'],
        center: ['50%', '42%'],
        label: { show: false },
        itemStyle: { borderColor: chartColors.surface, borderWidth: 2 },
        data,
      },
    ],
  }
})
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3">Status now</UiSectionHeading>
    <div class="h-52"><BaseChart :option="option" /></div>
  </UiCard>
</template>
