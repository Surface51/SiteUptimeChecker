<script setup lang="ts">
useHead({ title: 'Mission Control · Site Uptime' })
const fleet = await useLabFleet()
const filtered = computed(() => fleet.sites)
const { pinnedSites, groups, collapsed, toggleCollapsed, togglePin } = useDirectory(filtered, () => fleet.refresh())
</script>

<template>
  <LabShell :fleet="fleet">
    <FleetKpiStrip :sites="fleet.sites" :visitors="fleet.visitors.totalVisitors" :hours="fleet.hours" />

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <FleetWorldMap
        class="lg:col-span-8"
        :summary="fleet.visitors"
        :sites="fleet.sites"
        :available="fleet.visitorsAvailable"
        :loading="fleet.visitorsLoading"
        height-class="h-96"
      />
      <div class="flex flex-col gap-6 lg:col-span-4">
        <FleetStatusDonut :sites="fleet.sites" />
        <FleetLighthouseGauges :sites="fleet.sites" />
      </div>
    </div>

    <div class="flex flex-col gap-4">
      <DirectoryGroup
        v-for="group in pinnedSites.length ? [{ key: 'pinned', title: 'Pinned', sites: pinnedSites }, ...groups] : groups"
        :key="group.key"
        :title="group.title"
        :sites="group.sites"
        view="tiles"
        :large="fleet.kiosk"
        :collapsed="collapsed.includes(group.key)"
        @toggle="toggleCollapsed(group.key)"
        @toggle-pin="togglePin"
      />
    </div>
  </LabShell>
</template>
