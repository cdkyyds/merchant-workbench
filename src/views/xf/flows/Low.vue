<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useXfShop } from '@/composables/useXfShop.js'

const api = useXfShop()
const rows = ref([])
const selected = ref([])
const keyword = ref('')
const loading = ref(false)
const errorText = ref('')
const shown = computed(() => rows.value.filter((row) => !keyword.value || String(row.shop_name || '').includes(keyword.value)))

async function load() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    rows.value = api.shops.value.map((shop) => ({ ...shop, quota: null }))
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function detect(list) {
  if (!list.length) {
    message.warning('请先勾选店铺')
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    for (const shop of list) {
      const data = await api.get('/auth/shopProductQuota', {}, shop.token)
      const target = rows.value.find((item) => item.token === shop.token)
      if (target) target.quota = data?.result || { msg: data?.msg }
    }
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="xf-card">
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <div class="row">
      <a-input v-model:value="keyword" placeholder="店铺名称" style="width: 200px" />
      <a-button type="primary" :loading="loading" @click="load">加载店铺</a-button>
      <a-button :loading="loading" @click="detect(shown.filter((row) => selected.includes(String(row.shop_id || row.id))))">检测</a-button>
    </div>
    <a-table
      :data-source="shown"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => String(row.shop_id || row.id)"
      :row-selection="{ selectedRowKeys: selected, onChange: (keys) => selected = keys }"
      :columns="[
        { title: '店铺', dataIndex: 'shop_name' },
        { title: '店铺ID', dataIndex: 'shop_id', width: 140 },
        { title: '低动销', key: 'low', width: 90 },
        { title: '每日发品限制', key: 'quota', width: 120 },
      ]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'low'">{{ record.quota ? (record.quota.IsLowSalesShop ? '低动销' : '正常') : '未检测' }}</span>
        <span v-else-if="column.key === 'quota'">{{ record.quota?.DailyQuota ?? '—' }}</span>
      </template>
    </a-table>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.row { display: flex; gap: 8px; align-items: center; }
</style>
