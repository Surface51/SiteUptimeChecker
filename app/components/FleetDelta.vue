<script setup lang="ts">
/** Change against the previous window: arrow and size, colored by whether it's an improvement. */
const props = withDefaults(
  defineProps<{
    current: number | null
    previous: number | null
    /** `percent` for timings, `points` for scores, `count` for numbers of sites. */
    mode?: 'percent' | 'points' | 'count'
    higherIsBetter?: boolean
  }>(),
  { mode: 'percent' },
)

const change = computed(() => {
  const { current, previous, mode } = props
  if (current === null || previous === null) return null
  if (mode === 'percent') return previous > 0 ? Math.round(((current - previous) / previous) * 100) : null
  return Math.round(current - previous)
})

const tone = computed(() => {
  if (!change.value) return 'text-tertiary'
  return change.value > 0 === !!props.higherIsBetter ? 'text-up' : 'text-down'
})

const text = computed(() => {
  const c = change.value
  if (c === null) return '—'
  if (c === 0) return 'no change'
  const unit = { percent: '%', points: ' pts', count: '' }[props.mode]
  return `${c > 0 ? '▲' : '▼'} ${Math.abs(c)}${unit}`
})
</script>

<template>
  <span class="text-xs whitespace-nowrap" :class="tone">{{ text }}</span>
</template>
