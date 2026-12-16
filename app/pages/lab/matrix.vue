<script setup lang="ts">
import { groupSites } from '~/utils/siteGroups'

useHead({ title: 'Fleet Matrix · Site Uptime' })
const fleet = await useLabFleet()
const groups = computed(() => groupSites(fleet.sites, 'hosting'))
</script>

<template>
  <LabShell :fleet="fleet">
    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <UiCard class="lg:col-span-8">
        <div class="flex flex-col gap-5">
          <div v-for="group in groups" :key="group.key">
            <UiSectionHeading as="h3" class="mb-2">{{ group.title }}</UiSectionHeading>
            <FleetStatusMatrix :sites="group.sites" />
          </div>
          <p class="text-xs text-tertiary">Last 40 checks per site, newest on the right.</p>
        </div>
      </UiCard>

      <div class="flex flex-col gap-6 lg:col-span-4">
        <FleetWorldMap
          :summary="fleet.visitors"
          :sites="fleet.sites"
          :available="fleet.visitorsAvailable"
          :loading="fleet.visitorsLoading"
          height-class="h-52"
        />
        <OpenIncidentsPanel :sites="fleet.sites" />
        <ExpiryBar :sites="fleet.sites" />
      </div>
    </div>
  </LabShell>
</template>
