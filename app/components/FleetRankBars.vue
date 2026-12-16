<script setup lang="ts">
import { chartColors, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'

/** A top-N list of sites as horizontal bars, largest first. Click opens the site. */
const props = defineProps<{
  title: string
  items: { id: number; label: string; value: number }[]
  format: (v: number) => string
  limit?: number
}>()
const router = useRouter()

const top = computed(() =>
  [...props.items]
    .sort((a, b) => b.value - a.value)
    .slice(0, props.limit ?? 5)
    .reverse(),
)

const option = computed<EChartsOption>(() => ({
  grid: { left: 130, right: 64, top: 4, bottom: 4 },
  tooltip: { trigger: 'item', formatter: (p: any) => `${escapeHtml(p.name)}: ${props.format(p.value)}` },
  xAxis: { type: 'value', min: 0, show: false },
  yAxis: {
    type: 'category',
    data: top.value.map((r) => r.label),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { interval: 0, width: 118, overflow: 'truncate' },
  },
  series: [
    {
      type: 'bar',
      barMaxWidth: 12,
      itemStyle: { color: chartColors.primary, borderRadius: 999 },
      data: top.value.map((r) => ({ value: r.value, siteId: r.id })),
      label: {
        show: true,
        position: 'right',
        formatter: (p: any) => props.format(p.value),
        color: chartColors.textStrong,
        fontSize: 11,
      },
    },
  ],
}))

function onClick(params: any) {
  const id = params?.data?.siteId
  if (id) router.push(`/sites/${id}`)
}
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3">{{ title }}</UiSectionHeading>
    <p v-if="!top.length" class="flex h-40 items-center justify-center text-sm text-tertiary">No data</p>
    <div v-else class="h-40"><BaseChart :option="option" @click="onClick" /></div>
  </UiCard>
</template>
