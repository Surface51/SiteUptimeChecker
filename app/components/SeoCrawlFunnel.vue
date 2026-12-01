<script setup lang="ts">
import type { SeoFunnel } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'

/**
 * Where crawled pages drop out on the way to "indexable and clean". One hue (magnitude, not
 * status), with the drop from the previous stage in each label so the leakiest step stands out.
 */
const props = defineProps<{ funnel: SeoFunnel }>()

const stages = computed(() => {
  const f = props.funnel
  return [
    { name: 'Crawled', value: f.crawled },
    { name: '200 OK', value: f.ok },
    { name: 'Indexable', value: f.indexable },
    { name: 'No errors or warnings', value: f.clean },
  ]
})

const option = computed<EChartsOption>(() => {
  const s = stages.value
  const top = Math.max(1, s[0]!.value)
  const ramp = [...chartColors.seq].reverse() // darkest first in light mode; brightest first in dark
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => `${p.name}: ${p.value} pages (${Math.round((100 * p.value) / top)}%)`,
    },
    series: [
      {
        type: 'funnel',
        left: 8,
        right: '35%',
        top: 8,
        bottom: 8,
        min: 0,
        max: top,
        minSize: '4%',
        sort: 'none',
        gap: 2,
        label: {
          show: true,
          position: 'right',
          color: chartColors.textStrong,
          fontSize: 12,
          formatter: (p: any) => {
            const prev = p.dataIndex > 0 ? s[p.dataIndex - 1]!.value : null
            const drop = prev !== null && prev > p.value ? `  −${prev - p.value}` : ''
            return `${p.name}  ${p.value}{drop|${drop}}`
          },
          rich: { drop: { color: chartColors.text, fontSize: 11 } },
        },
        labelLine: { show: true, length: 12, lineStyle: { color: chartColors.axisLine } },
        itemStyle: { borderColor: chartColors.surface, borderWidth: 2 },
        data: s.map((x, i) => ({ ...x, itemStyle: { color: ramp[i] } })),
      },
    ],
  }
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="h-56">
      <BaseChart :option="option" />
    </div>
    <p class="text-xs text-tertiary">
      {{ funnel.sitemapUrls }} URLs listed in the sitemap. Indexable = 200, no noindex, canonical absent or self.
    </p>
  </div>
</template>
