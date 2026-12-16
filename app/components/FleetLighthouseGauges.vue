<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { meanLighthouse } from '../utils/fleetStats'

const props = defineProps<{ sites: SiteSummary[] }>()

// Lighthouse's own bands: 90+ good, 50–89 needs work, below 50 poor.
const scoreColor = (v: number) => (v >= 90 ? chartColors.up : v >= 50 ? chartColors.degraded : chartColors.down)

const option = computed<EChartsOption>(() => ({
  series: (['mobile', 'desktop'] as const).map((formFactor, i) => {
    const score = meanLighthouse(props.sites, formFactor)
    const value = score === null ? 0 : Math.round(score)
    return {
      type: 'gauge',
      center: [i === 0 ? '25%' : '75%', '55%'],
      radius: '80%',
      startAngle: 220,
      endAngle: -40,
      min: 0,
      max: 100,
      progress: { show: true, width: 8, itemStyle: { color: scoreColor(value) } },
      axisLine: { lineStyle: { width: 8, color: [[1, chartColors.splitLine]] } },
      pointer: { show: false },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { show: false },
      title: { offsetCenter: [0, '75%'], color: chartColors.text, fontSize: 11 },
      detail: {
        offsetCenter: [0, 0],
        fontSize: 24,
        fontWeight: 700,
        color: chartColors.textStrong,
        formatter: score === null ? '—' : '{value}',
      },
      data: [{ value, name: formFactor === 'mobile' ? 'Mobile' : 'Desktop' }],
    }
  }),
}))
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3">Mean Lighthouse</UiSectionHeading>
    <div class="h-36"><BaseChart :option="option" /></div>
  </UiCard>
</template>
