<script setup lang="ts">
import { chartColors, type EChartsOption } from '~/utils/echarts'
import { formatCount } from '~/utils/logFormat'

/**
 * Where requests come from and how they end: country → human/bot → status class. Countries are
 * neutral (identity is carried by the label), human/bot reuse the bots page's pair, and status
 * classes wear the status tokens. Links take their source's colour, faded, so a fat red band
 * into 5xx can be traced back to its audience and origin.
 */
const props = defineProps<{ links: { source: string; target: string; value: number }[] }>()

const AUDIENCES = ['Human', 'Bot']
const STATUSES = ['2xx', '3xx', '4xx', '5xx', 'No status']

const option = computed<EChartsOption>(() => {
  const statusColor: Record<string, string> = {
    '2xx': chartColors.up,
    '3xx': chartColors.maint,
    '4xx': chartColors.degraded,
    '5xx': chartColors.down,
    'No status': chartColors.neutral,
  }
  const names = new Set<string>()
  for (const l of props.links) names.add(l.source).add(l.target)
  const nodes = [...names].map((name) => {
    const color = AUDIENCES.includes(name)
      ? name === 'Human'
        ? chartColors.primary
        : chartColors.logAlt
      : STATUSES.includes(name)
        ? statusColor[name]
        : chartColors.neutral
    return { name, itemStyle: { color, borderWidth: 0 } }
  })
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) =>
        p.dataType === 'edge'
          ? `${p.data.source} → ${p.data.target}: ${formatCount(p.data.value)}`
          : `${p.name}: ${formatCount(p.value)}`,
    },
    series: [
      {
        type: 'sankey',
        left: 8,
        right: 72,
        top: 8,
        bottom: 8,
        nodeWidth: 10,
        nodeGap: 10,
        nodeAlign: 'justify',
        draggable: false,
        emphasis: { focus: 'adjacency' },
        label: { color: chartColors.textStrong, fontSize: 11 },
        lineStyle: { color: 'source', opacity: 0.25, curveness: 0.5 },
        data: nodes,
        links: props.links.filter((l) => l.value > 0),
      },
    ],
  }
})
</script>

<template>
  <div v-if="links.length" class="h-80">
    <BaseChart :option="option" />
  </div>
  <div v-else class="flex h-40 items-center justify-center text-sm text-tertiary">No traffic in this range</div>
</template>
