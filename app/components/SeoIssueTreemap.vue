<script setup lang="ts">
import type { SeoIssueGroup, SeoSeverity } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { seoIssueLabel, seoSeverityLabel } from '~/utils/seoDisplay'

/**
 * Latest crawl's issues as area: severity → issue type, sized by count. Severity is status, so it
 * wears the reserved status colours, and each tile carries its text label too (never colour
 * alone). Clicking a tile emits its group key so the issues table can open and scroll to it.
 */
const props = defineProps<{ groups: SeoIssueGroup[] }>()
const emit = defineEmits<{ select: [key: string] }>()

const SEVERITIES: SeoSeverity[] = ['error', 'warn', 'info']

const option = computed<EChartsOption>(() => {
  const color: Record<SeoSeverity, string> = { error: chartColors.down, warn: chartColors.degraded, info: chartColors.neutral }
  const data = SEVERITIES.map((sev) => {
    const children = props.groups
      .filter((g) => g.severity === sev)
      .map((g) => ({ name: seoIssueLabel[g.code] ?? g.code, value: g.count, key: `${g.severity}:${g.code}` }))
    return {
      name: seoSeverityLabel[sev],
      value: children.reduce((a, c) => a + c.value, 0),
      itemStyle: { color: color[sev] },
      children,
    }
  }).filter((d) => d.value > 0)

  return {
    tooltip: {
      formatter: (p: any) => `${p.treePathInfo?.map((t: any) => t.name).filter(Boolean).join(' › ')}: ${p.value}`,
    },
    series: [
      {
        type: 'treemap',
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        data,
        itemStyle: { borderColor: chartColors.surface },
        label: { show: true, color: '#fff', fontSize: 11, formatter: (p: any) => `${p.name}\n${p.value}`, overflow: 'truncate' },
        // levels[0] is the virtual root, [1] the severity groups, [2] the issue types.
        levels: [
          // Gaps between children are painted in the parent's borderColor (white by default).
          { itemStyle: { borderColor: chartColors.surface, borderWidth: 0, gapWidth: 6 } },
          {
            itemStyle: { borderColor: chartColors.surface, borderWidth: 0, gapWidth: 2 },
            upperLabel: { show: true, height: 20, color: chartColors.textStrong, fontWeight: 600, fontSize: 11 },
          },
          { itemStyle: { borderColor: chartColors.surface, borderWidth: 0 } },
        ],
      },
    ],
  }
})

function onClick(params: any) {
  const key = params?.data?.key
  if (key) emit('select', key)
}
</script>

<template>
  <div v-if="groups.length" class="h-64">
    <BaseChart :option="option" class="cursor-pointer" @click="onClick" />
  </div>
</template>
