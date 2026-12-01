<script setup lang="ts">
import type { Platform } from '#shared/taxonomy'

/**
 * Platform and tag filter chips shared by the dashboard and the fleet performance page. State
 * lives in useFleetFilter; this is presentation only. Extra controls (e.g. sort chips) go in the
 * `trailing` slot, right-aligned on the tag row.
 */
defineProps<{
  allTags: string[]
  selectedTags: string[]
  platformOptions: { platform: Platform; count: number }[]
  selectedPlatforms: Platform[]
}>()

const emit = defineEmits<{
  toggleTag: [tag: string]
  togglePlatform: [platform: Platform]
  clearTags: []
  clearPlatforms: []
}>()
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="platformOptions.length" class="flex flex-wrap items-center gap-2">
      <span class="mr-1 text-xs tracking-wide text-tertiary uppercase">Platform</span>
      <UiChip
        v-for="opt in platformOptions"
        :key="opt.platform"
        size="sm"
        :active="selectedPlatforms.includes(opt.platform)"
        @click="emit('togglePlatform', opt.platform)"
      >
        <span class="inline-flex items-center gap-1.5">
          <PlatformIcon :platform="opt.platform" :size="14" />
          {{ opt.platform }}
          <span class="opacity-70">{{ opt.count }}</span>
        </span>
      </UiChip>
      <button
        v-if="selectedPlatforms.length"
        type="button"
        class="cursor-pointer border-none bg-transparent text-sm text-tertiary transition-colors hover:text-primary"
        @click="emit('clearPlatforms')"
      >
        Clear
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <template v-if="allTags.length">
        <span class="mr-1 text-xs tracking-wide text-tertiary uppercase">Filter</span>
        <UiChip
          v-for="tag in allTags"
          :key="tag"
          size="sm"
          :active="selectedTags.some((t) => t.toLowerCase() === tag.toLowerCase())"
          @click="emit('toggleTag', tag)"
        >
          {{ tag }}
        </UiChip>
        <button
          v-if="selectedTags.length"
          type="button"
          class="cursor-pointer border-none bg-transparent text-sm text-tertiary transition-colors hover:text-primary"
          @click="emit('clearTags')"
        >
          Clear
        </button>
      </template>
      <div v-if="$slots.trailing" class="ml-auto flex flex-wrap gap-2">
        <slot name="trailing" />
      </div>
    </div>
  </div>
</template>
