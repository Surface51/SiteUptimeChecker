<script setup lang="ts">
import type { FleetSiteLighthouse, SiteSummary } from '#shared/types'
import { VITALS, vitalBand, type VitalBand, type VitalKey } from '../utils/fleetPerf'
import { formatMs, median, siteHostname } from '../utils/fleetStats'
import type { SiteGroup } from '../utils/siteGroups'

/**
 * Core web vitals from each site's newest Lighthouse report. A row per group (median, plus how its
 * sites split across good / needs improvement / poor), or per site when ungrouped.
 */
const props = defineProps<{ lighthouse: FleetSiteLighthouse[]; sites: SiteSummary[]; groups?: SiteGroup[] }>()

const TEXT: Record<VitalBand, string> = { good: 'text-up', needs: 'text-degraded', poor: 'text-down' }
const BAR: Record<VitalBand, string> = { good: 'bg-up', needs: 'bg-degraded', poor: 'bg-down' }
const BANDS: VitalBand[] = ['good', 'needs', 'poor']

const format = (key: VitalKey, v: number) => (key === 'cls' ? v.toFixed(2) : formatMs(v))

const rows = computed(() => {
  const bySite = new Map(props.lighthouse.map((s) => [s.siteId, s.vitals]))
  const sets = props.groups
    ? props.groups.map((g) => ({ label: g.title, sites: g.sites }))
    : props.sites.map((s) => ({ label: s.name || siteHostname(s), sites: [s] }))
  return sets.flatMap(({ label, sites }) => {
    const vitals = sites.flatMap((s) => bySite.get(s.id) ?? [])
    if (!vitals.length) return []
    const cells = VITALS.map(({ key }) => {
      const values = vitals.flatMap((v) => (v[key] === null ? [] : [v[key]!]))
      const value = median(values)
      const counts = { good: 0, needs: 0, poor: 0 }
      for (const v of values) counts[vitalBand(key, v)]++
      return { key, value, count: values.length, counts }
    })
    return [{ label, measured: vitals.length, cells }]
  })
})
</script>

<template>
  <div v-if="rows.length" class="max-h-96 overflow-auto">
    <table class="w-full text-left text-sm">
      <thead>
        <tr class="border-b border-border-default text-xs tracking-wide text-tertiary uppercase">
          <th class="py-2 pr-4 font-medium">{{ groups ? 'Group (sites measured)' : 'Site' }}</th>
          <th v-for="v in VITALS" :key="v.key" class="px-3 py-2 font-medium">{{ v.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rows" :key="r.label" class="border-b border-border-default last:border-0">
          <th class="max-w-[16rem] truncate py-2.5 pr-4 font-medium text-primary">
            {{ r.label }} <span v-if="groups" class="text-tertiary">({{ r.measured }})</span>
          </th>
          <td v-for="c in r.cells" :key="c.key" class="px-3 py-2.5">
            <span v-if="c.value === null" class="text-tertiary">—</span>
            <template v-else>
              <span class="font-medium" :class="TEXT[vitalBand(c.key, c.value)]">{{ format(c.key, c.value) }}</span>
              <span
                v-if="groups"
                class="mt-1 flex h-1.5 w-24 gap-px overflow-hidden rounded-full"
                :title="`${c.counts.good} good, ${c.counts.needs} need improvement, ${c.counts.poor} poor`"
              >
                <span
                  v-for="band in BANDS"
                  :key="band"
                  :class="BAR[band]"
                  :style="{ width: `${(c.counts[band] / c.count) * 100}%` }"
                />
              </span>
            </template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <div v-else class="flex h-24 items-center justify-center text-sm text-tertiary">No Lighthouse reports yet</div>
</template>
