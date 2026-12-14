<script setup lang="ts">
import { groupCallouts, type FormFactor } from '../utils/fleetPerf'
import type { SiteGroup } from '../utils/siteGroups'

/** The group differences as sentences, from the trailing-24h figures. */
const props = defineProps<{ groups: SiteGroup[]; formFactor: FormFactor }>()

const callouts = computed(() => groupCallouts(props.groups, props.formFactor))
</script>

<template>
  <ul v-if="callouts.length" class="flex flex-col gap-2">
    <li v-for="c in callouts" :key="c.metric" class="flex items-baseline gap-3 text-sm text-secondary">
      <span class="min-w-[5.5rem] rounded-full bg-sunken px-3 py-0.5 text-center text-xs font-semibold text-primary">
        {{ c.chip }}
      </span>
      {{ c.text }}
    </li>
  </ul>
</template>
