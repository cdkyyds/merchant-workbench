<script setup>
import { ref } from 'vue'

defineProps({
  message: { type: String, default: '' },
})

const box = ref(null)

function focus() {
  box.value?.focus()
}

defineExpose({ focus })
</script>

<template>
  <div v-if="message" ref="box" class="error" role="alert" tabindex="-1">{{ message }}</div>
</template>
