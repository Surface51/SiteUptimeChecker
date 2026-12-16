<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, ensureWorldMap, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { siteName } from '../utils/fleetStats'
import type { VisitorSummary } from '../utils/fleetVisitors'
import { formatCount } from '../utils/logFormat'

/**
 * Visitors by country (from the access logs' geo-IP lookup). Shade is on a log scale because one
 * country usually dwarfs the rest. Scroll to zoom, drag to pan.
 */
const props = withDefaults(
  defineProps<{
    summary: VisitorSummary
    sites: SiteSummary[]
    available?: boolean
    loading?: boolean
    title?: string
    /** Tailwind height class for the chart. */
    heightClass?: string
    /** Countries listed under the map; 0 hides the list. */
    listCount?: number
  }>(),
  { available: true, title: 'Where visitors are', heightClass: 'h-80', listCount: 5 },
)

const mapReady = ref(false)
const mapFailed = ref(false)
onMounted(async () => {
  try {
    await ensureWorldMap()
    mapReady.value = true
  } catch {
    mapFailed.value = true
  }
})

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
function countryName(code: string) {
  try {
    return regionNames.of(code) ?? code
  } catch {
    return code
  }
}

const names = computed(() => new Map(props.sites.map((s) => [s.id, siteName(s)])))

const option = computed<EChartsOption>(() => {
  const byCode = new Map(props.summary.countries.map((c) => [c.country, c]))
  const max = Math.max(1, Math.log10(props.summary.countries[0]?.requests ?? 1))
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const c = byCode.get(p.name)
        const head = `<strong>${escapeHtml(countryName(p.name))}</strong>`
        if (!c) return `${head}<br/>No visitors`
        const top = c.topSites
          .map((t) => `${escapeHtml(names.value.get(t.siteId) ?? '?')} · ${formatCount(t.requests)}`)
          .join('<br/>')
        return `${head}<br/>${formatCount(c.requests)} requests · ${formatCount(c.visitors)} visitors<br/><br/>${top}`
      },
    },
    visualMap: {
      min: 0,
      max,
      calculable: false,
      // The values are log10(requests), which would mean nothing on a hover marker.
      hoverLink: false,
      orient: 'horizontal',
      left: 0,
      bottom: 0,
      itemWidth: 10,
      itemHeight: 90,
      text: ['more', 'fewer'],
      textStyle: { color: chartColors.text, fontSize: 10 },
      inRange: { color: chartColors.seq },
    },
    series: [
      {
        type: 'map',
        map: 'world',
        nameProperty: 'iso',
        roam: true,
        scaleLimit: { min: 1, max: 8 },
        aspectScale: 1,
        left: 0,
        right: 0,
        top: 8,
        bottom: 32,
        itemStyle: { areaColor: chartColors.splitLine, borderColor: chartColors.surface, borderWidth: 0.5 },
        emphasis: { label: { show: false }, itemStyle: { areaColor: chartColors.maint } },
        select: { disabled: true },
        data: props.summary.countries.map((c) => ({ name: c.country, value: Math.log10(c.requests) })),
      },
    ],
  }
})

const top = computed(() => props.summary.countries.slice(0, props.listCount))
const share = (requests: number) =>
  props.summary.totalRequests ? `${((100 * requests) / props.summary.totalRequests).toFixed(1)}%` : '—'
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-3">
      {{ title }}
      <template #actions>
        <span class="text-xs text-tertiary">
          {{ loading ? 'Loading…' : `${formatCount(summary.totalRequests)} human requests` }}
        </span>
        <slot name="actions" />
      </template>
    </UiSectionHeading>

    <div :class="heightClass" class="relative">
      <BaseChart v-if="mapReady" :option="option" />
      <p v-if="mapFailed" class="text-sm text-down">The world map failed to load.</p>
      <p
        v-else-if="!available || (!loading && !summary.countries.length)"
        class="absolute inset-x-0 top-1/2 text-center text-sm text-tertiary"
      >
        {{ available ? 'No visitor data for these sites in this window' : 'Visitor data is unavailable' }}
      </p>
    </div>

    <ol v-if="top.length" class="mt-3 flex flex-col gap-1 text-xs">
      <li v-for="c in top" :key="c.country" class="flex items-center justify-between gap-3">
        <span class="truncate text-secondary">{{ countryName(c.country) }}</span>
        <span class="shrink-0 text-tertiary">{{ formatCount(c.requests) }} · {{ share(c.requests) }}</span>
      </li>
    </ol>
  </UiCard>
</template>
