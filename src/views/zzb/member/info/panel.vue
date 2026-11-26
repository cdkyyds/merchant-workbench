<script setup>
import { onMounted, ref } from 'vue'
import { useZzbCall } from '@/composables/useZzbCall.js'

const { loading, errorText, call } = useZzbCall()
const data = ref(null)

const fields = [
  { key: 'userName', label: '用户名' },
  { key: 'phone', label: '手机' },
  { key: 'memberId', label: '会员ID' },
  { key: 'creditDisplay', label: '积分' },
]

async function load() {
  const result = await call('get_member_info', {})
  data.value = result?.data || null
}

onMounted(load)
</script>

<template>
  <a-config-provider :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="sheet">
      <div class="pageHead">
        <span class="pageTitle">会员信息</span>
        <a-button type="primary" :disabled="loading" @click="load">刷新</a-button>
      </div>
      <p v-if="errorText" class="warn">{{ errorText }}</p>
      <a-descriptions v-else bordered :column="1" size="small">
        <a-descriptions-item v-for="item in fields" :key="item.key" :label="item.label">
          {{ data?.[item.key] ?? '—' }}
        </a-descriptions-item>
      </a-descriptions>
    </div>
  </a-config-provider>
</template>

<style scoped>
.sheet { background: #fff; border-radius: 4px; padding: 16px; }
.pageHead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.pageTitle { font-size: 16px; font-weight: 600; }
.warn { color: #ff2a00; }
</style>
