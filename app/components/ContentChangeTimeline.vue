<script setup lang="ts">
import type { ContentEvidence } from '#shared/types'
import { formatAbsoluteTime, formatRelativeTime } from '~/utils/notificationDisplay'
import { formatMs } from '~/utils/fleetStats'

defineProps<{ history: ContentEvidence['history']; flipCheck: ContentEvidence['flipCheck']; currentId: number }>()
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-4">Content changes on this site</UiSectionHeading>
    <ol class="relative flex flex-col gap-4 border-l border-border-default pl-5">
      <li v-for="h in history" :key="h.id" class="relative">
        <span
          class="absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-raised"
          :class="h.id === currentId ? 'bg-accent' : 'bg-border-strong'"
        />
        <div v-if="h.id === currentId" class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
          <span class="font-medium text-primary">{{ h.percent !== null ? `~${h.percent}% changed` : 'Content changed' }}</span>
          <span class="text-xs text-tertiary" :title="formatAbsoluteTime(h.createdAt)">{{ formatRelativeTime(h.createdAt) }}</span>
          <UiBadge tone="outline">This alert</UiBadge>
        </div>
        <NuxtLink
          v-else
          :to="`/notifications/${h.id}`"
          class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-secondary no-underline hover:text-primary"
        >
          <span>{{ h.percent !== null ? `~${h.percent}% changed` : 'Content changed' }}</span>
          <span class="text-xs text-tertiary" :title="formatAbsoluteTime(h.createdAt)">{{ formatRelativeTime(h.createdAt) }}</span>
        </NuxtLink>
        <p v-if="h.id === currentId && flipCheck" class="mt-1 text-xs text-tertiary">
          First served by the check at {{ formatAbsoluteTime(flipCheck.checkedAt) }}:
          {{ flipCheck.status }}<template v-if="flipCheck.httpStatus">, HTTP {{ flipCheck.httpStatus }}</template>,
          {{ formatMs(flipCheck.timeTotal) }}
        </p>
      </li>
    </ol>
  </UiCard>
</template>
