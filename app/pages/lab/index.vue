<script setup lang="ts">
import { LAB_LAYOUTS } from '~/utils/labLayouts'

useHead({ title: 'Homepage layouts · Site Uptime' })
</script>

<template>
  <div class="flex flex-col gap-6">
    <UiSectionHeading>Homepage layout prototypes</UiSectionHeading>
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <NuxtLink v-for="(layout, i) in LAB_LAYOUTS" :key="layout.to" :to="layout.to" class="no-underline">
        <UiCard class="h-full transition-colors hover:bg-sunken">
          <span class="flex items-center gap-2 font-display text-lg font-semibold text-primary">
            <UiIcon :name="layout.icon" :size="22" class="text-accent" />
            {{ i + 1 }}. {{ layout.title }}
          </span>
          <p class="mt-2 text-sm text-secondary">{{ layout.summary }}</p>
        </UiCard>
      </NuxtLink>
    </div>
  </div>
</template>
