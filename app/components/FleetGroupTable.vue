<script setup lang="ts">
import type { FleetDailyPerformance, FleetSiteLighthouse } from '#shared/types'
import { budgetTally, scoreComparison, windowComparison, type FormFactor } from '../utils/fleetPerf'
import { chartColors } from '../utils/echarts'
import { avgResponseMs, formatMs, meanLighthouse, medianP50Ms, slowSitesCount, worstP95Ms } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/** The fleet KPIs repeated per hosting/platform group, so the groups can be read side by side. */
const props = defineProps<{
  groups: SiteGroup[]
  series: FleetDailyPerformance[]
  scores: FleetSiteLighthouse[]
  formFactor: FormFactor
}>()

const rows = computed(() =>
  props.groups.map((g) => ({
    ...g,
    p50: medianP50Ms(g.sites),
    p95: worstP95Ms(g.sites),
    avg: avgResponseMs(g.sites),
    lighthouse: meanLighthouse(g.sites, props.formFactor),
    slow: slowSitesCount(g.sites),
    budget: budgetTally(g.sites, props.formFactor),
    window: windowComparison(props.series, g.sites),
    scoreWindow: scoreComparison(props.scores, g.sites),
  })),
)
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full text-left text-sm">
      <thead>
        <tr class="border-b border-border-default text-xs tracking-wide text-tertiary uppercase">
          <th class="py-2 pr-4 font-medium">Group</th>
          <th class="px-3 py-2 font-medium">Sites</th>
          <th class="px-3 py-2 font-medium">Median p50</th>
          <th class="px-3 py-2 font-medium">Worst p95</th>
          <th class="px-3 py-2 font-medium">Avg response</th>
          <th class="px-3 py-2 font-medium">Lighthouse</th>
          <th class="px-3 py-2 font-medium">Over threshold</th>
          <th class="px-3 py-2 font-medium">In budget</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rows" :key="r.key" class="border-b border-border-default last:border-0">
          <th class="py-2.5 pr-4 font-medium text-primary">
            <span class="inline-flex items-center gap-2 whitespace-nowrap">
              <span class="h-2.5 w-2.5 rounded-full" :style="{ background: chartColors.categorical[r.colorIndex] }" />
              {{ r.title }}
            </span>
          </th>
          <td class="px-3 py-2.5 text-secondary">{{ r.sites.length }}</td>
          <td class="px-3 py-2.5 whitespace-nowrap text-primary">
            {{ formatMs(r.p50) }} <FleetDelta :current="r.window.current.p50" :previous="r.window.previous.p50" />
          </td>
          <td class="px-3 py-2.5 whitespace-nowrap text-primary">
            {{ formatMs(r.p95) }} <FleetDelta :current="r.window.current.p95" :previous="r.window.previous.p95" />
          </td>
          <td class="px-3 py-2.5 whitespace-nowrap text-primary">
            {{ formatMs(r.avg) }} <FleetDelta :current="r.window.current.avg" :previous="r.window.previous.avg" />
          </td>
          <td class="px-3 py-2.5 whitespace-nowrap text-primary">
            {{ r.lighthouse === null ? '—' : Math.round(r.lighthouse) }}
            <FleetDelta :current="r.scoreWindow.current" :previous="r.scoreWindow.previous" mode="points" higher-is-better />
          </td>
          <td class="px-3 py-2.5 whitespace-nowrap" :class="r.slow ? 'text-degraded' : 'text-primary'">
            {{ r.slow }} <FleetDelta :current="r.window.current.slow" :previous="r.window.previous.slow" mode="count" />
          </td>
          <td class="px-3 py-2.5 whitespace-nowrap" :class="r.budget.pass < r.budget.total ? 'text-down' : 'text-primary'">
            {{ r.budget.total ? `${r.budget.pass}/${r.budget.total}` : '—' }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
