<script setup>
import { onMounted, ref } from 'vue'
import { useZzbCall } from '@/composables/useZzbCall.js'

const { loading, errorText, call } = useZzbCall()
const totalPower = ref(null)

async function load() {
  const result = await call('get_account_power', {})
  totalPower.value = result?.data?.totalPower ?? null
}

onMounted(load)
</script>

<template>
  <a-config-provider :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="sheet">
      <div class="pageHead">
        <span class="pageTitle">算力余额</span>
        <a-button type="primary" :disabled="loading" @click="load">刷新</a-button>
      </div>
      <p v-if="errorText" class="warn">{{ errorText }}</p>
      <p v-else class="balance">账户算力余额：<span>{{ totalPower ?? '—' }}</span></p>
    </div>
  </a-config-provider>
</template>

<style scoped>
.sheet { background: #fff; border-radius: 4px; padding: 16px; }
.pageHead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.pageTitle { font-size: 16px; font-weight: 600; }
.balance span { color: #3244df; font-size: 24px; font-weight: 600; }
.warn { color: #ff2a00; }
</style>
