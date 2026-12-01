<script setup lang="ts">
import type { CompareRow } from '#shared/types'
import { comparePalette } from '../utils/echarts'
import { siteHostname } from '../utils/fleetStats'

/** Response-time spread per compared site, colored in the same order as the other compare charts. */
const props = defineProps<{ rows: CompareRow[] }>()

const groups = computed(() => {
  const palette = comparePalette()
  return props.rows.map((row, i) => ({
    label: row.site.name || siteHostname(row.site),
    values: row.series.map((p) => p.timeTotal),
    color: palette[i % palette.length],
  }))
})
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-4">Response time distribution</UiSectionHeading>
    <LatencyBoxplot :groups="groups" />
  </UiCard>
</template>
