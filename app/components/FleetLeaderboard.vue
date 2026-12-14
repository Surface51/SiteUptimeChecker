<script setup lang="ts">
import type { FleetDailyPerformance, SiteSummary } from '#shared/types'
import { budgetStatus, lighthouseScore, type FormFactor } from '../utils/fleetPerf'
import { formatMs, siteHostname } from '../utils/fleetStats'

/** The ten sites most in need of attention, by one of three measures. */
const props = defineProps<{ sites: SiteSummary[]; series: FleetDailyPerformance[]; formFactor: FormFactor }>()

const TOP = 10
const mode = ref<'p95' | 'lighthouse' | 'regression'>('p95')
const modes = [
  { label: 'Slowest p95', value: 'p95' as const },
  { label: 'Lowest Lighthouse', value: 'lighthouse' as const },
  { label: 'Biggest regression', value: 'regression' as const },
]

const rows = computed(() => {
  const bySite = new Map(props.series.map((s) => [s.siteId, s]))
  const all = props.sites.map((site) => {
    const perf = bySite.get(site.id)
    const { currentP95Ms, prevP95Ms } = perf?.week ?? { currentP95Ms: null, prevP95Ms: null }
    return {
      site,
      p95: site.p95Ms24h,
      lighthouse: lighthouseScore(site, props.formFactor),
      change: currentP95Ms !== null && prevP95Ms ? Math.round(((currentP95Ms - prevP95Ms) / prevP95Ms) * 100) : null,
      currentP95Ms,
      prevP95Ms,
      trend: perf?.days.flatMap((d) => (d.p95Ms === null ? [] : [d.p95Ms])) ?? [],
      budget: budgetStatus(site, props.formFactor).pass,
    }
  })
  const ranked =
    mode.value === 'p95'
      ? all.filter((r) => r.p95 !== null).sort((a, b) => b.p95! - a.p95!)
      : mode.value === 'lighthouse'
        ? all.filter((r) => r.lighthouse !== null).sort((a, b) => a.lighthouse! - b.lighthouse!)
        : // Only sites that actually got slower count as regressions.
          all.filter((r) => r.change !== null && r.change > 0).sort((a, b) => b.change! - a.change!)
  return ranked.slice(0, TOP)
})
</script>

<template>
  <div class="flex flex-col gap-3">
    <UiSegmentedControl v-model="mode" :options="modes" class="self-start" />
    <div v-if="rows.length" class="overflow-x-auto">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b border-border-default text-xs tracking-wide text-tertiary uppercase">
            <th class="py-2 pr-4 font-medium">Site</th>
            <th class="px-3 py-2 font-medium">Hosting · Platform</th>
            <th class="px-3 py-2 font-medium">p95 (24h)</th>
            <th class="px-3 py-2 font-medium">Lighthouse</th>
            <th class="px-3 py-2 font-medium">7d vs prior</th>
            <th class="px-3 py-2 font-medium">Daily p95</th>
            <th class="px-3 py-2 font-medium">Budget</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.site.id" class="border-b border-border-default last:border-0">
            <td class="max-w-[16rem] truncate py-2 pr-4">
              <NuxtLink :to="`/sites/${r.site.id}/performance`" class="font-medium text-primary hover:underline">
                {{ r.site.name || siteHostname(r.site) }}
              </NuxtLink>
            </td>
            <td class="px-3 py-2 whitespace-nowrap text-tertiary">{{ r.site.hosting ?? '—' }} · {{ r.site.platform ?? '—' }}</td>
            <td class="px-3 py-2 whitespace-nowrap text-primary">{{ formatMs(r.p95) }}</td>
            <td class="px-3 py-2 text-primary">{{ r.lighthouse === null ? '—' : Math.round(r.lighthouse) }}</td>
            <td class="px-3 py-2"><FleetDelta :current="r.currentP95Ms" :previous="r.prevP95Ms" /></td>
            <td class="px-3 py-2"><Sparkline :points="r.trend" :width="100" :height="24" /></td>
            <td class="px-3 py-2">
              <span v-if="r.budget === null" class="text-tertiary">—</span>
              <span v-else :class="r.budget ? 'text-up' : 'text-down'">{{ r.budget ? 'Pass' : 'Fail' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="flex h-24 items-center justify-center text-sm text-tertiary">
      {{ mode === 'regression' ? 'No site got slower week over week' : 'Nothing to rank yet' }}
    </div>
  </div>
</template>
