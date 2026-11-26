<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useXfShop } from '@/composables/useXfShop.js'
import { mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const rows = ref([])
const selected = ref([])
const loading = ref(false)
const errorText = ref('')

async function load() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    rows.value = mustOk(await api.get('/shopCopyLog/list', { page: 1, size: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function remove() {
  if (!selected.value.length) {
    message.warning('请先勾选记录')
    return
  }
  if (!await ask('确认批量删除这些记录吗？', '删除获取记录')) return
  loading.value = true
  try {
    const data = await api.post('/shopCopyLog/delete', { ids: selected.value.join(',') })
    if (data?.success === false) throw new Error(data.msg || '删除失败')
    message.success(data?.msg || '已删除')
    await load()
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="xf-card">
    <a-alert type="info" show-icon message="全店商品要晓风插件打开 1688 店铺页抓取。下面是 token 能查到的获取记录。" />
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <div class="xf-row">
      <a-button type="primary" :loading="loading" @click="load">刷新记录</a-button>
      <a-button danger :disabled="loading" @click="remove">批量删除</a-button>
    </div>
    <a-table
      :data-source="rows"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.Id || row.id"
      :row-selection="{ selectedRowKeys: selected, onChange: (keys) => selected = keys }"
      :columns="[
        { title: '链接', dataIndex: 'Link' },
        { title: '店铺', dataIndex: 'ShopName' },
        { title: '平台', dataIndex: 'PlatformTypeStr', width: 100 },
        { title: '时间', dataIndex: 'CreateTime', width: 170 },
      ]"
    />
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-row { display: flex; gap: 10px; }
</style>
