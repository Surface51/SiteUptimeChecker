<script setup lang="ts">
import { chartColors, type EChartsOption } from '~/utils/echarts'
import { formatCount } from '~/utils/logFormat'

interface VisitorNode {
  name: string
  value: number
  children?: VisitorNode[]
}

/**
 * Human visitors as device → OS → browser rings. Devices take the validated categorical slots in
 * fixed order (rings inherit their device's hue, separated by surface-coloured gaps), and every
 * segment big enough to hold one gets a text label. Click a device to zoom into it.
 */
const props = defineProps<{ tree: VisitorNode[] }>()

const option = computed<EChartsOption>(() => {
  const total = props.tree.reduce((a, n) => a + n.value, 0) || 1
  const cat = chartColors.categorical
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const path = (p.treePathInfo ?? []).map((t: any) => t.name).filter(Boolean).join(' › ')
        return `${path}<br/>${formatCount(p.value)} requests · ${((100 * p.value) / total).toFixed(1)}%`
      },
    },
    series: [
      {
        type: 'sunburst',
        radius: ['12%', '95%'],
        sort: undefined,
        nodeClick: 'rootToNode',
        itemStyle: { borderColor: chartColors.surface, borderWidth: 2 },
        label: { color: '#fff', fontSize: 10, minAngle: 12, overflow: 'truncate' },
        levels: [
          {},
          { r0: '12%', r: '40%', label: { rotate: 0, fontSize: 11, fontWeight: 600 } },
          { r0: '40%', r: '70%', itemStyle: { opacity: 0.8 }, label: { rotate: 'tangential' } },
          { r0: '70%', r: '95%', itemStyle: { opacity: 0.6 }, label: { position: 'outside', color: chartColors.text, minAngle: 8 } },
        ],
        data: props.tree.map((d, i) => ({
          ...d,
          itemStyle: { color: d.name === 'Other' ? chartColors.neutral : cat[i % cat.length] },
        })),
      },
    ],
  }
})
</script>

<template>
  <div v-if="tree.length" class="h-80">
    <BaseChart :option="option" />
  </div>
  <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No human traffic in this range</div>
</template>
