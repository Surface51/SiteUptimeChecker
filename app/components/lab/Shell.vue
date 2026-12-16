<script setup lang="ts">
import { LAB_LAYOUTS } from '~/utils/labLayouts'

/** Banner, layout switcher and filters shared by the homepage prototypes. */
defineProps<{ fleet: Awaited<ReturnType<typeof useLabFleet>> }>()
const route = useRoute()
</script>

<template>
  <div class="flex flex-col gap-6">
    <div v-if="fleet.error" class="rounded-lg border border-down bg-down-tint p-4 text-sm text-down">
      Failed to load sites: {{ fleet.error.message }}
    </div>

    <nav v-if="!fleet.kiosk" class="flex flex-wrap items-center gap-2" aria-label="Layout prototypes">
      <NuxtLink
        v-for="layout in LAB_LAYOUTS"
        :key="layout.to"
        :to="{ path: layout.to, query: route.query }"
        class="inline-flex items-center gap-1.5 rounded-full border border-border-default px-3 py-1 text-xs font-medium no-underline"
        :class="route.path === layout.to ? 'bg-inverse text-on-inverse' : 'text-secondary hover:bg-sunken'"
      >
        <UiIcon :name="layout.icon" :size="15" />
        {{ layout.title }}
      </NuxtLink>
      <span class="ml-auto flex items-center gap-2 text-xs text-tertiary">
        Visitors
        <UiSegmentedControl
          v-model="fleet.hours"
          :options="[
            { label: '24h', value: 24 },
            { label: '7d', value: 168 },
          ]"
        />
      </span>
    </nav>

    <FleetBanner
      :sites="fleet.sites"
      :kiosk="fleet.kiosk"
      :seconds-ago="fleet.secondsAgo"
      show-counts
      @toggle-kiosk="fleet.setKiosk(!fleet.kiosk)"
    />

    <FleetFilterBar
      v-if="!fleet.kiosk"
      :all-tags="fleet.allTags"
      :selected-tags="fleet.selectedTags"
      :platform-options="fleet.platformOptions"
      :selected-platforms="fleet.selectedPlatforms"
      @toggle-tag="fleet.toggleFilterTag"
      @toggle-platform="fleet.togglePlatform"
      @clear-tags="fleet.selectedTags = []"
      @clear-platforms="fleet.selectedPlatforms = []"
    />

    <UiEmptyState v-if="!fleet.totalSites" icon="monitor_heart">No sites yet.</UiEmptyState>
    <UiEmptyState v-else-if="!fleet.sites.length" icon="filter_alt_off">No sites match.</UiEmptyState>
    <slot v-else />
  </div>
</template>
