<script setup>
import { computed } from 'vue'
import { isAiConfigured } from '@/store/ai.js'

defineProps({
  loading: Boolean,
  text: { type: String, default: '' },
  error: { type: String, default: '' },
})

const configured = computed(() => isAiConfigured())
</script>

<template>
  <section class="ai-summary" :class="{ muted: !configured }">
    <header class="ai-summary-head">
      <span class="ai-spark" aria-hidden="true">✦</span>
      <strong>AI 解读</strong>
      <RouterLink v-if="!configured" to="/model" class="ai-config-link">配置模型</RouterLink>
    </header>
    <p v-if="!configured" class="ai-muted">配置模型后，这里会显示这次结果的解读和下一步建议。</p>
    <p v-else-if="loading" class="ai-muted">正在解读…</p>
    <p v-else-if="error" class="ai-error">{{ error }}</p>
    <div v-else-if="text" class="ai-text">{{ text }}</div>
  </section>
</template>

<style scoped>
.ai-summary {
  margin-bottom: 12px;
  padding: 12px 14px;
  border: 1px solid #e3e8ff;
  border-radius: 8px;
  background: linear-gradient(180deg, #f7f9ff 0%, #ffffff 100%);
}
.ai-summary.muted { background: #fafbfc; border-color: #eef0f3; }
.ai-summary-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.ai-summary-head strong { font-size: 13px; color: #3244df; font-weight: 600; }
.ai-spark { color: #3244df; font-size: 14px; }
.ai-config-link { margin-left: auto; font-size: 12px; color: #3244df; text-decoration: none; }
.ai-muted { margin: 0; color: #98a2b3; font-size: 12px; }
.ai-error { margin: 0; color: #ff2a00; font-size: 12px; }
.ai-text { color: #344054; font-size: 13px; line-height: 1.75; white-space: pre-wrap; }
</style>
