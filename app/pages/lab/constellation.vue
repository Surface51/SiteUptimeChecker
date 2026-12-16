<script setup lang="ts">
useHead({ title: 'Health Constellation · Site Uptime' })
const fleet = await useLabFleet()
</script>

<template>
  <LabShell :fleet="fleet">
    <FleetHealthScatter :sites="fleet.sites" :requests-by-site="fleet.visitors.requestsBySite" />
    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <FleetHostingSunburst :sites="fleet.sites" />
      <FleetWorldMap
        :summary="fleet.visitors"
        :sites="fleet.sites"
        :available="fleet.visitorsAvailable"
        :loading="fleet.visitorsLoading"
        height-class="h-72"
      />
    </div>
  </LabShell>
</template>
