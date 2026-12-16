<script setup lang="ts">
import { NOTIFICATION_TYPES, type NotificationDelivery, type NotificationOverrides, type NotificationType, type SiteSummary } from '#shared/types'
import { HOSTINGS, PLATFORMS } from '#shared/taxonomy'
import type { SiteSettingsPayload } from '~/utils/siteSettingsPayload'

/**
 * The shared editable-settings surface for a site — used both by AddSiteForm (create) and the
 * inline edit form on the site page. Only the basics are open by default so the common path
 * stays short; the deeper checks live behind collapsed <details> sections.
 *
 * Controlled component: it emits the full payload on every change and the parent owns the submit
 * button, error handling and the actual request.
 */
const props = defineProps<{
  site?: SiteSummary | null
  /** Hide the URL field (the create form shows its own URL + name row). */
  hideBasics?: boolean
}>()

const model = defineModel<SiteSettingsPayload>({ required: true })

const intervalOptions = [
  { label: 'Every 1 minute', value: 60 },
  { label: 'Every 5 minutes', value: 300 },
  { label: 'Every 15 minutes', value: 900 },
  { label: 'Every hour', value: 3600 },
]
const methodOptions = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].map((m) => ({
  label: m,
  value: m,
}))
const platformOptions = [{ label: '— None —', value: '' }, ...PLATFORMS.map((p) => ({ label: p, value: p }))]
const baselineOptions = [
  { label: 'Fixed threshold', value: 'fixed' },
  { label: 'Adaptive (7-day p95 × 2)', value: 'adaptive' },
]

// Hosting takes new names: "Add new…" swaps in a text box, and saving the site adds the name.
const ADD_HOSTING = '__add__'
const { data: hostings } = useFetch<string[]>('/api/hostings', { default: () => [...HOSTINGS] })
const addingHosting = ref(false)
const hostingOptions = computed(() => {
  const names = new Set(hostings.value)
  if (!addingHosting.value && model.value.hosting) names.add(model.value.hosting)
  return [
    { label: '— None —', value: '' },
    ...[...names].map((h) => ({ label: h, value: h })),
    { label: 'Add new…', value: ADD_HOSTING },
  ]
})
const hostingChoice = computed({
  get: () => (addingHosting.value ? ADD_HOSTING : model.value.hosting),
  set: (v: string) => {
    addingHosting.value = v === ADD_HOSTING
    model.value = { ...model.value, hosting: addingHosting.value ? '' : v }
  },
})

// Convenience two-way helpers so the template stays flat.
function field<K extends keyof SiteSettingsPayload>(key: K) {
  return computed({
    get: () => model.value[key],
    set: (v: SiteSettingsPayload[K]) => {
      model.value = { ...model.value, [key]: v }
    },
  })
}

const { settings: globalNotifications } = useNotificationSettings()

const deliveryLabel: Record<NotificationDelivery, string> = {
  off: 'Off',
  feed: 'Feed only',
  toast: 'Toast',
  desktop: 'Desktop',
}
const deliveryChoices = (['off', 'feed', 'toast', 'desktop'] as const).map((value) => ({
  label: deliveryLabel[value],
  value,
}))

function typeOverrideOptions(type: NotificationType) {
  const global = globalNotifications.value.types[type].delivery
  return [{ label: `Use global (${deliveryLabel[global]})`, value: '' }, ...deliveryChoices]
}

function setOverrides(next: NotificationOverrides) {
  model.value = { ...model.value, notificationOverrides: next }
}

function typeOverride(type: NotificationType) {
  return computed({
    get: () => model.value.notificationOverrides.types?.[type] ?? '',
    set: (v: string | number) => {
      const types = { ...model.value.notificationOverrides.types }
      if (v === '') delete types[type]
      else types[type] = v as NotificationDelivery
      setOverrides({ ...model.value.notificationOverrides, types })
    },
  })
}

type ConfirmationKey = 'downConfirmations' | 'recoveryConfirmations' | 'degradedConfirmations'
function confirmationOverride(key: ConfirmationKey) {
  return computed({
    get: () => model.value.notificationOverrides[key] ?? '',
    set: (v: string | number) => {
      const next = { ...model.value.notificationOverrides }
      if (v === '' || Number.isNaN(Number(v))) delete next[key]
      else next[key] = Number(v)
      setOverrides(next)
    },
  })
}

const { push: pushToast } = useToasts()
const resettingBaseline = ref(false)

async function resetContentBaseline() {
  if (!props.site) return
  resettingBaseline.value = true
  try {
    await $fetch(`/api/sites/${props.site.id}/content-baseline`, { method: 'POST' })
    pushToast('Content baseline cleared and re-captured.', 'success')
  } catch {
    pushToast('Could not reset the content baseline.', 'error')
  } finally {
    resettingBaseline.value = false
  }
}

const hasStoredPass = computed(() => props.site?.hasAuthPass ?? false)
</script>

<template>
  <div class="flex flex-col gap-4">
    <template v-if="!hideBasics">
      <div class="flex flex-wrap gap-4">
        <div class="min-w-[220px] flex-1"><UiInput v-model="field('url').value" label="URL" placeholder="example.com" /></div>
        <div class="min-w-[220px] flex-1"><UiInput v-model="field('name').value" label="Name (optional)" placeholder="My site" /></div>
      </div>
    </template>

    <div class="flex flex-wrap gap-4">
      <div class="sm:w-56"><UiSelect v-model="hostingChoice" label="Hosting" :options="hostingOptions" /></div>
      <div v-if="addingHosting" class="sm:w-56">
        <UiInput v-model="field('hosting').value" label="New hosting name" />
      </div>
      <div class="sm:w-56"><UiSelect v-model="field('platform').value" label="Platform" :options="platformOptions" /></div>
    </div>

    <div class="flex flex-wrap gap-4">
      <div class="sm:w-56">
        <UiSelect v-model="field('checkIntervalSeconds').value" label="Check interval" :options="intervalOptions" />
      </div>
      <div class="sm:w-72"><LogSlugPicker v-model="field('logSlug').value" :site-id="site?.id" /></div>
    </div>

    <details class="rounded-md border border-border-default px-4 py-3">
      <summary class="cursor-pointer text-sm font-medium text-secondary">Content assertions</summary>
      <p class="mt-2 text-xs text-tertiary">Any failing assertion marks the check <strong>down</strong>, whatever the status code.</p>
      <div class="mt-3 flex flex-col gap-4">
        <div class="flex flex-wrap gap-4">
          <div class="min-w-[220px] flex-1"><UiInput v-model="field('contentExpect').value" label="Body must contain" placeholder="Add to cart" /></div>
          <div class="min-w-[220px] flex-1"><UiInput v-model="field('contentForbid').value" label="Body must NOT contain" placeholder="Fatal error" /></div>
        </div>
        <div class="flex flex-wrap gap-4">
          <div class="min-w-[220px] flex-1"><UiInput v-model="field('contentRegex').value" label="Body must match (regex)" placeholder="order #\d+" /></div>
          <div class="sm:w-56"><UiInput v-model="field('contentMinBytes').value" label="Minimum size (bytes)" type="number" min="0" placeholder="e.g. 2000" /></div>
        </div>
      </div>
    </details>

    <details class="rounded-md border border-border-default px-4 py-3">
      <summary class="cursor-pointer text-sm font-medium text-secondary">Request</summary>
      <div class="mt-3 flex flex-col gap-4">
        <div class="flex flex-wrap gap-4">
          <div class="sm:w-40"><UiSelect v-model="field('httpMethod').value" label="Method" :options="methodOptions" /></div>
          <div class="sm:w-40"><UiInput v-model="field('timeoutMs').value" label="Timeout (ms)" type="number" min="1000" max="120000" /></div>
          <div class="sm:w-56"><UiInput v-model="field('acceptedStatuses').value" label="Accepted statuses" placeholder="200-299, 301" /></div>
          <div class="sm:w-56"><UiInput v-model="field('expectedStatus').value" label="Expected status (exact)" placeholder="e.g. 401" /></div>
        </div>
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-secondary">Request headers (JSON object)</span>
          <textarea
            v-model="field('requestHeaders').value"
            rows="3"
            placeholder='{ "X-Api-Key": "…" }'
            class="rounded-md border border-border-default bg-raised px-4 py-3 font-mono text-sm text-primary outline-none focus:border-border-strong"
          />
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-secondary">Request body</span>
          <textarea
            v-model="field('requestBody').value"
            rows="2"
            class="rounded-md border border-border-default bg-raised px-4 py-3 font-mono text-sm text-primary outline-none focus:border-border-strong"
          />
        </label>
        <div class="flex flex-wrap gap-4">
          <div class="sm:w-56"><UiInput v-model="field('authUser').value" label="Basic auth user" /></div>
          <div class="sm:w-56">
            <UiInput
              v-model="field('authPass').value"
              type="password"
              :label="hasStoredPass ? 'Basic auth password (set — blank keeps it)' : 'Basic auth password'"
            />
          </div>
          <label v-if="hasStoredPass" class="flex items-center gap-2 self-end pb-3 text-sm text-secondary">
            <input v-model="field('clearAuthPass').value" type="checkbox" class="h-4 w-4" />
            Clear stored password
          </label>
        </div>
        <label class="flex items-center gap-2 text-sm text-secondary">
          <input v-model="field('followRedirects').value" type="checkbox" class="h-4 w-4" />
          Follow redirects
        </label>
        <label class="flex items-start gap-2 text-sm text-secondary">
          <input v-model="field('fetchMissingIntermediates').value" type="checkbox" class="mt-0.5 h-4 w-4" />
          <span>
            Fetch missing intermediate certificates
            <span class="block text-xs text-tertiary">
              Like browsers do — for sites whose server omits part of its SSL chain ("unable to verify the first
              certificate"). Applies to uptime checks, the SEO crawl and subdomain scans. The site's chain is still
              broken for curl, scripts and API clients.
            </span>
          </span>
        </label>
      </div>
    </details>

    <details class="rounded-md border border-border-default px-4 py-3">
      <summary class="cursor-pointer text-sm font-medium text-secondary">Thresholds, SLA &amp; budgets</summary>
      <div class="mt-3 flex flex-wrap gap-4">
        <div class="sm:w-64"><UiSelect v-model="field('baselineMode').value" label="Degraded threshold mode" :options="baselineOptions" /></div>
        <div class="sm:w-56">
          <UiInput
            v-model="field('degradedMs').value"
            label="Fixed degraded threshold (ms)"
            type="number"
            min="100"
            max="60000"
          />
        </div>
        <div class="sm:w-56"><UiInput v-model="field('slaTarget').value" label="SLA target (%)" placeholder="e.g. 99.9" /></div>
        <div class="sm:w-56">
          <UiInput v-model="field('budgetP95Ms').value" label="p95 budget (ms)" type="number" min="1" placeholder="e.g. 800" />
        </div>
        <div class="sm:w-56">
          <UiInput v-model="field('budgetLighthouse').value" label="Lighthouse budget (score)" type="number" min="1" max="100" placeholder="e.g. 90" />
        </div>
      </div>
    </details>

    <details class="rounded-md border border-border-default px-4 py-3">
      <summary class="cursor-pointer text-sm font-medium text-secondary">Content-change watch</summary>
      <div class="mt-3 flex flex-col gap-3">
        <label class="flex items-center gap-2 text-sm text-secondary">
          <input v-model="field('contentWatch').value" type="checkbox" class="h-4 w-4" />
          Alert when the page content changes materially
        </label>
        <div class="sm:w-64">
          <UiInput
            v-model="field('contentWatchSensitivity').value"
            label="Alert threshold (% of chunks changed)"
            type="number"
            min="1"
            max="100"
          />
        </div>
        <div v-if="site" class="flex flex-col items-start gap-1">
          <UiButton variant="secondary" :disabled="resettingBaseline" @click="resetContentBaseline">
            Reset baseline
          </UiButton>
          <span class="text-xs text-secondary">
            Discards the stored snapshot and re-captures it from the live page.
          </span>
        </div>
      </div>
    </details>

    <details class="rounded-md border border-border-default px-4 py-3">
      <summary class="cursor-pointer text-sm font-medium text-secondary">SEO monitoring</summary>
      <div class="mt-3 flex flex-col gap-1">
        <label class="flex items-center gap-2 text-sm text-secondary">
          <input v-model="field('seoEnabled').value" type="checkbox" class="h-4 w-4" />
          Watch indexability on every check and crawl the sitemap weekly
        </label>
        <span class="text-xs text-tertiary">
          Alerts when the homepage turns <code>noindex</code>, robots.txt blocks crawlers, or the canonical changes.
        </span>
      </div>
    </details>

    <details class="rounded-md border border-border-default px-4 py-3">
      <summary class="cursor-pointer text-sm font-medium text-secondary">Notifications</summary>
      <p class="mt-2 text-xs text-tertiary">
        Overrides for this site only. Anything left on “Use global” follows the
        <NuxtLink to="/settings/notifications" class="underline">notification settings</NuxtLink>.
      </p>
      <div class="mt-3 flex flex-col gap-4">
        <div class="flex flex-wrap gap-4">
          <div class="sm:w-56">
            <UiInput
              v-model="confirmationOverride('downConfirmations').value"
              label="Checks before “down”"
              type="number"
              min="1"
              max="10"
              :placeholder="`Global: ${globalNotifications.downConfirmations}`"
            />
          </div>
          <div class="sm:w-56">
            <UiInput
              v-model="confirmationOverride('recoveryConfirmations').value"
              label="Checks before “back up”"
              type="number"
              min="1"
              max="10"
              :placeholder="`Global: ${globalNotifications.recoveryConfirmations}`"
            />
          </div>
          <div class="sm:w-56">
            <UiInput
              v-model="confirmationOverride('degradedConfirmations').value"
              label="Checks before “degraded”"
              type="number"
              min="1"
              max="10"
              :placeholder="`Global: ${globalNotifications.degradedConfirmations}`"
            />
          </div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <UiSelect
            v-for="type in NOTIFICATION_TYPES"
            :key="type"
            v-model="typeOverride(type).value"
            :label="notificationTypeLabel[type]"
            :options="typeOverrideOptions(type)"
          />
        </div>
      </div>
    </details>
  </div>
</template>
