<script setup lang="ts">
import type { ContentEvidence } from '#shared/types'

const props = defineProps<{ screenshots: ContentEvidence['screenshots']; alertAt: string }>()
const emit = defineEmits<{ refresh: [] }>()

// One re-fetch while the "after" capture is still queued; the capture usually takes 10-30s.
let timer: ReturnType<typeof setTimeout> | null = null
onMounted(() => {
  if (props.screenshots.pending) timer = setTimeout(() => emit('refresh'), 30_000)
})
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})

function hoursBefore(takenAt: string): string {
  const alertMs = new Date(`${props.alertAt.replace(' ', 'T')}Z`).getTime()
  const mins = Math.max(0, Math.round((alertMs - new Date(takenAt).getTime()) / 60_000))
  return mins < 60 ? `${mins}m before the alert` : `${Math.round(mins / 60)}h before the alert`
}

const panels = computed(() => [
  {
    key: 'before',
    title: 'Before',
    shot: props.screenshots.before,
    caption: props.screenshots.before ? `Captured ${hoursBefore(props.screenshots.before.takenAt)}` : null,
    empty: 'No earlier screenshot of this site existed when the alert fired.',
  },
  {
    key: 'after',
    title: 'After',
    shot: props.screenshots.after,
    caption: props.screenshots.after ? `Captured ${new Date(props.screenshots.after.takenAt).toLocaleString()}` : null,
    empty: props.screenshots.pending ? 'Capturing…' : 'The screenshot could not be captured.',
  },
])
</script>

<template>
  <UiCard>
    <UiSectionHeading as="h3" class="mb-4">Before and after</UiSectionHeading>
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <figure v-for="p in panels" :key="p.key" class="flex flex-col gap-2">
        <figcaption class="flex items-baseline justify-between gap-2 text-sm">
          <span class="text-primary">{{ p.title }}</span>
          <span v-if="p.caption" class="text-xs text-tertiary">{{ p.caption }}</span>
        </figcaption>
        <a
          v-if="p.shot"
          :href="p.shot.url"
          target="_blank"
          rel="noopener"
          class="block overflow-hidden rounded-md border border-border-default"
        >
          <img :src="p.shot.url" :alt="`${p.title} screenshot`" class="aspect-[1280/800] w-full object-cover object-top" loading="lazy" />
        </a>
        <div
          v-else
          class="flex aspect-[1280/800] items-center justify-center rounded-md border border-dashed border-border-default text-sm text-tertiary"
        >
          {{ p.empty }}
        </div>
      </figure>
    </div>
  </UiCard>
</template>
