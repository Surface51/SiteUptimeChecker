<script setup lang="ts">
import type { ContentDiffHunk } from '#shared/types'

const props = defineProps<{ hunks: ContentDiffHunk[]; truncated: boolean }>()

type Mode = 'unified' | 'split'
const mode = ref<Mode>('unified')
const modeOptions: { label: string; value: Mode }[] = [
  { label: 'Unified', value: 'unified' },
  { label: 'Split', value: 'split' },
]

type Kind = 'ctx' | 'add' | 'del'
interface UnifiedRow {
  kind: Kind
  oldNo: number | null
  newNo: number | null
  text: string
}
interface Cell {
  kind: Kind | 'empty'
  no: number | null
  text: string
}

function kindOf(line: string): Kind {
  return line[0] === '+' ? 'add' : line[0] === '-' ? 'del' : 'ctx'
}

const unified = computed(() =>
  props.hunks.map((h) => {
    let oldNo = h.oldStart
    let newNo = h.newStart
    const rows: UnifiedRow[] = h.lines.map((line) => {
      const kind = kindOf(line)
      const row: UnifiedRow = {
        kind,
        oldNo: kind === 'add' ? null : oldNo,
        newNo: kind === 'del' ? null : newNo,
        text: line.slice(1),
      }
      if (kind !== 'add') oldNo++
      if (kind !== 'del') newNo++
      return row
    })
    return { header: `@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`, rows }
  }),
)

// Split view: context lines sit on both sides; a run of removals is paired line-for-line with the
// run of additions that follows it, padding the shorter side with blanks.
const split = computed(() =>
  unified.value.map((hunk) => {
    const pairs: [Cell, Cell][] = []
    let dels: UnifiedRow[] = []
    let adds: UnifiedRow[] = []
    const flush = () => {
      const n = Math.max(dels.length, adds.length)
      for (let i = 0; i < n; i++) {
        const d = dels[i]
        const a = adds[i]
        pairs.push([
          d ? { kind: 'del', no: d.oldNo, text: d.text } : { kind: 'empty', no: null, text: '' },
          a ? { kind: 'add', no: a.newNo, text: a.text } : { kind: 'empty', no: null, text: '' },
        ])
      }
      dels = []
      adds = []
    }
    for (const row of hunk.rows) {
      if (row.kind === 'del') {
        if (adds.length) flush()
        dels.push(row)
      } else if (row.kind === 'add') {
        adds.push(row)
      } else {
        flush()
        pairs.push([
          { kind: 'ctx', no: row.oldNo, text: row.text },
          { kind: 'ctx', no: row.newNo, text: row.text },
        ])
      }
    }
    flush()
    return { header: hunk.header, pairs }
  }),
)

const rowClass: Record<Kind | 'empty', string> = {
  ctx: 'text-secondary',
  add: 'bg-up-tint text-primary',
  del: 'bg-down-tint text-primary',
  empty: 'bg-sunken',
}
const sign: Record<Kind | 'empty', string> = { ctx: ' ', add: '+', del: '−', empty: ' ' }
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <UiSectionHeading as="h3">HTML diff</UiSectionHeading>
      <UiSegmentedControl v-model="mode" :options="modeOptions" />
    </div>

    <p v-if="hunks.length === 0" class="text-sm text-tertiary">
      The stored HTML is identical once comments and whitespace are normalised. The change was in markup the
      chunk hash sees but this view collapses.
    </p>

    <div v-else class="max-h-[36rem] overflow-auto rounded-md border border-border-default font-mono text-xs leading-5">
      <template v-if="mode === 'unified'">
        <template v-for="(hunk, i) in unified" :key="`u${i}`">
          <div class="sticky top-0 border-y border-border-default bg-sunken px-3 py-1 text-tertiary">{{ hunk.header }}</div>
          <div v-for="(row, j) in hunk.rows" :key="j" class="flex" :class="rowClass[row.kind]">
            <span class="w-12 shrink-0 select-none pr-2 text-right text-tertiary tabular-nums">{{ row.oldNo ?? '' }}</span>
            <span class="w-12 shrink-0 select-none pr-2 text-right text-tertiary tabular-nums">{{ row.newNo ?? '' }}</span>
            <span class="w-4 shrink-0 select-none text-center">{{ sign[row.kind] }}</span>
            <span class="whitespace-pre-wrap break-all pr-3">{{ row.text }}</span>
          </div>
        </template>
      </template>

      <template v-else>
        <template v-for="(hunk, i) in split" :key="`s${i}`">
          <div class="sticky top-0 border-y border-border-default bg-sunken px-3 py-1 text-tertiary">{{ hunk.header }}</div>
          <div v-for="(pair, j) in hunk.pairs" :key="j" class="grid grid-cols-2 divide-x divide-border-default">
            <div v-for="(cell, side) in pair" :key="side" class="flex min-w-0" :class="rowClass[cell.kind]">
              <span class="w-12 shrink-0 select-none pr-2 text-right text-tertiary tabular-nums">{{ cell.no ?? '' }}</span>
              <span class="w-4 shrink-0 select-none text-center">{{ sign[cell.kind] }}</span>
              <span class="min-w-0 whitespace-pre-wrap break-all pr-3">{{ cell.text }}</span>
            </div>
          </div>
        </template>
      </template>
    </div>

    <p v-if="truncated" class="text-xs text-tertiary">
      The diff was cut short at 2,000 lines. The rest of the change isn't shown.
    </p>
  </div>
</template>
