<script setup>
defineProps({
  tabs: { type: Array, required: true },
})
const model = defineModel()
</script>

<template>
  <div class="zzb_form_tab_change">
    <button
      v-for="tab in tabs"
      :key="tab.key"
      type="button"
      :class="{ active: model === tab.key }"
      :disabled="tab.disabled"
      @click="!tab.disabled && (model = tab.key)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>
