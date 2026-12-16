<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { chartColors, type EChartsOption } from '../utils/echarts'
import { escapeHtml } from '../utils/fleetPerf'
import { EXPIRY_WARNING_DAYS, expiryLevel, expiryWatch, siteName, type ExpiryKind } from '../utils/fleetStats'

/**
 * Every certificate or domain as a dot on a days-remaining line, so trouble collects at the left
 * edge. Anything expired sits on zero.
 * Sites inside the warning window are named and get a row each, soonest lowest, so close expiries
 * don't cover one another; the rest stack where they bunch up. Click a dot to open the site.
 */
const props = defineProps<{ sites: SiteSummary[] }>()
const router = useRouter()

// Certificates rarely run past 90 days; domain registrations are bought by the year.
const SCALES: Record<ExpiryKind, { max: number; interval: number; bin: number; noun: string }> = {
  ssl: { max: 90, interval: 15, bin: 3, noun: 'SSL' },
  domain: { max: 365, interval: 60, bin: 12, noun: 'Domain' },
}
const kind = ref<ExpiryKind>('ssl')
const scale = computed(() => SCALES[kind.value])

const expiryText = (days: number) =>
  `${scale.value.noun} ${days < 0 ? `expired ${-days}d ago` : `expires in ${days}d`}`

const watched = computed(() => expiryWatch(props.sites, kind.value))
const soon = computed(() => watched.value.filter((w) => w.days < EXPIRY_WARNING_DAYS).length)

const option = computed<EChartsOption>(() => {
  const { max, interval, bin: binDays } = scale.value
  const stacked = new Map<number, number>()
  let named = 0
  const data = watched.value.map(({ site, days }) => {
    const x = Math.min(max, Math.max(0, days))
    const bin = Math.floor(x / binDays)
    const isSoon = days < EXPIRY_WARNING_DAYS
    const y = isSoon ? named++ : (stacked.get(bin) ?? 0)
    if (!isSoon) stacked.set(bin, y + 1)
    return {
      value: [x, y],
      name: siteName(site),
      siteId: site.id,
      days,
      itemStyle: { color: chartColors[expiryLevel(days)] },
      label: { show: isSoon },
    }
  })
  const band = (from: number, to: number, color: string) => [
    { xAxis: from, itemStyle: { color, opacity: 0.12 } },
    { xAxis: to },
  ]
  return {
    grid: { left: 12, right: 20, top: 8, bottom: 22 },
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => `<strong>${escapeHtml(p.name)}</strong><br/>${expiryText(p.data.days)}`,
    },
    xAxis: {
      type: 'value',
      min: 0,
      max,
      interval,
      // The last tick is the clamp, which needn't fall on the interval.
      axisLabel: { showMaxLabel: true, hideOverlap: true, formatter: (v: number) => (v === max ? `${v}+ d` : `${v}d`) },
      splitLine: { show: false },
    },
    yAxis: { type: 'value', show: false, min: -1, max: Math.max(6, named, ...stacked.values()) },
    series: [
      {
        type: 'scatter',
        symbolSize: 11,
        clip: false,
        data,
        label: { position: 'right', formatter: '{b}', fontSize: 10, color: chartColors.textStrong },
        labelLayout: { hideOverlap: true },
        markArea: {
          silent: true,
          data: [band(0, 7, chartColors.down), band(7, EXPIRY_WARNING_DAYS, chartColors.degraded)],
        },
      },
    ],
  }
})

function onClick(params: any) {
  if (params?.data?.siteId) router.push(`/sites/${params.data.siteId}`)
}
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-2">
      {{ scale.noun }} runway
      <template #actions>
        <span class="text-xs" :class="soon ? 'font-medium text-degraded' : 'text-tertiary'">
          {{ soon }} under {{ EXPIRY_WARNING_DAYS }} days
        </span>
        <UiSegmentedControl
          v-model="kind"
          :options="[
            { label: 'SSL', value: 'ssl' },
            { label: 'Domain', value: 'domain' },
          ]"
        />
      </template>
    </UiSectionHeading>
    <div class="relative h-44">
      <BaseChart :option="option" @click="onClick" />
      <p v-if="!watched.length" class="absolute inset-x-0 top-1/3 text-center text-sm text-tertiary">
        No {{ kind === 'ssl' ? 'certificate' : 'domain' }} data yet
      </p>
    </div>
  </UiCard>
</template>
