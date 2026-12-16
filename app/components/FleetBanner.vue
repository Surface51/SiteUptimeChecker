<script setup lang="ts">
import type { SiteSummary } from '#shared/types'
import { statusCounts } from '~/utils/fleetStats'

const props = defineProps<{ sites: SiteSummary[] }>()

const counts = computed(() => statusCounts(props.sites))

const banner = computed(() => {
  if (counts.value.down === 0 && counts.value.degraded === 0) {
    return { text: 'All systems operational', box: 'border-up bg-up-tint', icon: 'check_circle', ink: 'text-up' }
  }
  const parts = []
  if (counts.value.down) parts.push(`${counts.value.down} down`)
  if (counts.value.degraded) parts.push(`${counts.value.degraded} degraded`)
  return {
    text: parts.join(' · '),
    box: counts.value.down ? 'border-down bg-down-tint' : 'border-degraded bg-degraded-tint',
    icon: counts.value.down ? 'error' : 'warning',
    ink: counts.value.down ? 'text-down' : 'text-degraded',
  }
})
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-lg border-2 px-5 py-3" :class="banner.box">
    <div class="flex items-center gap-2.5">
      <UiIcon :name="banner.icon" :size="24" :class="banner.ink" />
      <h1 class="font-display text-xl font-bold tracking-tight" :class="banner.ink">{{ banner.text }}</h1>
    </div>

    <p class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium">
      <span class="inline-flex items-center gap-1.5" :class="counts.up ? 'text-up' : 'text-tertiary'">
        <span class="h-2 w-2 rounded-full" :class="counts.up ? 'bg-up' : 'bg-neutral'" />{{ counts.up }} up
      </span>
      <span class="inline-flex items-center gap-1.5" :class="counts.degraded ? 'text-degraded' : 'text-tertiary'">
        <span class="h-2 w-2 rounded-full" :class="counts.degraded ? 'bg-degraded' : 'bg-neutral'" />{{ counts.degraded }}
        degraded
      </span>
      <span class="inline-flex items-center gap-1.5" :class="counts.down ? 'text-down' : 'text-tertiary'">
        <span class="h-2 w-2 rounded-full" :class="counts.down ? 'bg-down' : 'bg-neutral'" />{{ counts.down }} down
      </span>
      <span v-if="counts.paused" class="text-tertiary">{{ counts.paused }} paused</span>
    </p>
  </div>
</template>
