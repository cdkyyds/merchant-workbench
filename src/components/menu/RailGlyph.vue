<script setup>
defineProps({
  name: { type: String, required: true },
})
</script>

<template>
  <svg class="glyph" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="name === 'crown'">
      <path d="M3.5 17.2 6.2 8.4 9.6 12 12 6.2 14.4 12l3.4-3.6 2.7 8.8Z" />
      <path d="M5 17.2h14V20H5z" />
    </template>
    <template v-else-if="name === 'wind'">
      <path d="M3.5 7.5h8.2a2.6 2.6 0 1 0-2.2-4" />
      <path d="M3.5 12h13a2.6 2.6 0 1 1-2.2 4" />
      <path d="M3.5 16.5h8" />
    </template>
    <template v-else-if="name === 'note'">
      <path d="M9 18.5V6.5l10-2v12" />
      <circle cx="6.5" cy="18.5" r="2.4" />
      <circle cx="16.5" cy="16.5" r="2.4" />
    </template>
    <template v-else-if="name === 'tag'">
      <path d="M20 13.2 12.2 21a1.6 1.6 0 0 1-2.3 0L3.8 14.9V4.8A1.6 1.6 0 0 1 5.4 3.2h10.1Z" />
      <circle cx="8.2" cy="8.2" r="1.2" />
    </template>
    <template v-else-if="name === 'image'">
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.3" />
      <path d="m7.2 16 3-3a1 1 0 0 1 1.4 0L15.2 16" />
    </template>
    <template v-else-if="name === 'plug'">
      <path d="M9 3.5v5" />
      <path d="M15 3.5v5" />
      <path d="M7.5 8.5h9V12a4.5 4.5 0 0 1-9 0Z" />
      <path d="M12 16.5V20" />
    </template>
    <template v-else-if="name === 'sliders'">
      <path d="M4 8h16" />
      <path d="M4 16h16" />
      <circle cx="9" cy="8" r="2.1" />
      <circle cx="15" cy="16" r="2.1" />
    </template>
    <template v-else-if="name === 'list'">
      <path d="M8 7h11" />
      <path d="M8 12h11" />
      <path d="M8 17h7" />
      <path d="M4.5 7h.01" />
      <path d="M4.5 12h.01" />
      <path d="M4.5 17h.01" />
    </template>
    <template v-else>
      <circle cx="12" cy="9" r="3" />
      <path d="M6.2 19a5.8 5.8 0 0 1 11.6 0" />
    </template>
  </svg>
</template>

<style scoped>
.glyph { display: block; }
</style>
