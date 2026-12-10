<script setup lang="ts">
import type { InjectionSignal } from '#shared/types'

defineProps<{ signals: InjectionSignal[] }>()

const KIND_ICON: Record<InjectionSignal['kind'], string> = {
  script_src: 'code',
  inline_script: 'data_object',
  obfuscation: 'lock',
  iframe: 'web_asset',
  external_link: 'link',
  hidden_links: 'visibility_off',
  meta_refresh: 'redo',
}
</script>

<template>
  <UiCard>
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <UiSectionHeading as="h3">Injection red flags</UiSectionHeading>
        <span class="text-xs text-tertiary">Only things added by this change are listed.</span>
      </div>
      <p v-if="signals.length === 0" class="flex items-center gap-2 text-sm text-secondary">
        <UiIcon name="check_circle" :size="16" class="text-up" />
        No new scripts, iframes, hidden links, redirects or outbound domains were added.
      </p>
      <ul v-else class="flex flex-col divide-y divide-border-default">
        <li v-for="(s, i) in signals" :key="i" class="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
          <div class="mt-0.5 w-20 shrink-0">
            <UiBadge :tone="s.severity === 'red' ? 'down' : 'degraded'">
              {{ s.severity === 'red' ? 'High' : 'Review' }}
            </UiBadge>
          </div>
          <UiIcon :name="KIND_ICON[s.kind]" :size="16" class="mt-0.5 shrink-0 text-tertiary" />
          <div class="min-w-0">
            <p class="text-sm text-primary">{{ s.label }}</p>
            <p class="break-all font-mono text-xs text-secondary">{{ s.detail }}</p>
          </div>
        </li>
      </ul>
    </div>
  </UiCard>
</template>
