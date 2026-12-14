<script setup lang="ts">
import type { IncidentListRow } from '#shared/types'
import { formatShortDuration, siteHostname } from '../utils/fleetStats'
import { bySite, FLAP_GAP_MINUTES } from '../utils/incidentStats'

/** The sites with the most downtime in the range. Click a row to filter the page to that site. */
const props = defineProps<{ incidents: IncidentListRow[] }>()
const emit = defineEmits<{ select: [siteId: number] }>()

const rows = computed(() => bySite(props.incidents).slice(0, 10))
const max = computed(() => Math.max(1, rows.value[0]?.downSeconds ?? 0))
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-4">Downtime by site</UiSectionHeading>
    <div v-if="rows.length" class="overflow-x-auto">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b border-border-default text-xs tracking-wide text-tertiary uppercase">
            <th class="py-2 pr-3 font-medium">Site</th>
            <th class="px-3 py-2 font-medium">Downtime</th>
            <th class="px-3 py-2 text-right font-medium">Count</th>
            <th class="px-3 py-2 text-right font-medium">MTTR</th>
            <th class="py-2 pl-3 text-right font-medium">Longest</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.siteId"
            class="cursor-pointer border-b border-border-default last:border-0 hover:bg-sunken"
            @click="emit('select', r.siteId)"
          >
            <td class="max-w-[14rem] py-2 pr-3">
              <button type="button" class="block max-w-full cursor-pointer truncate text-left font-medium text-primary">
                {{ r.siteName || siteHostname({ url: r.siteUrl }) }}
              </button>
              <UiBadge
                v-if="r.flapping"
                tone="degraded"
                class="mt-1 !px-2 !py-0.5"
                :title="`${r.longestRun} incidents in a row, each within ${FLAP_GAP_MINUTES} minutes of the previous recovery`"
              >
                Flapping
              </UiBadge>
            </td>
            <td class="px-3 py-2">
              <span class="block whitespace-nowrap text-primary">{{ formatShortDuration(r.downSeconds) }}</span>
              <span class="mt-1 block h-1.5 w-24">
                <span class="block h-full rounded-r-sm bg-down" :style="{ width: `${(r.downSeconds / max) * 100}%` }" />
              </span>
            </td>
            <td class="px-3 py-2 text-right tabular-nums">{{ r.count }}</td>
            <td class="px-3 py-2 text-right whitespace-nowrap">{{ formatShortDuration(r.mttrSeconds) }}</td>
            <td class="py-2 pl-3 text-right whitespace-nowrap">{{ formatShortDuration(r.longestSeconds) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="flex h-24 items-center justify-center text-sm text-tertiary">No incidents in this range</div>
  </UiCard>
</template>
