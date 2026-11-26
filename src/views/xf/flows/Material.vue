<script setup>
import { ref } from 'vue'
import { message } from 'ant-design-vue'
import { xfPage } from '@/api/xf.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const rows = ref([])
const selected = ref([])
const exceptTime = ref(30)
const materialType = ref('1')
const loading = ref(false)
const errorText = ref('')

async function load() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    const shops = api.shops.value
    const next = []
    for (const shop of shops.slice(0, 20)) {
      let capacity = {}
      try {
        const data = await api.get('/materialTask/getMaterialCapacity', {}, shop.token)
        capacity = data?.result || {}
      } catch {
        capacity = {}
      }
      next.push({ ...shop, capacity })
    }
    rows.value = next
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function clean() {
  const shops = rows.value.filter((row) => selected.value.includes(String(row.id || row.shop_id)))
  if (!shops.length) {
    message.warning('请先勾选店铺')
    return
  }
  if (!await ask(`确定清理 ${shops.length} 家店铺的素材？将排除 ${exceptTime.value} 分钟内的素材。`, '开始清理素材')) return
  loading.value = true
  errorText.value = ''
  try {
    for (const shop of shops) {
      const data = await api.post('/materialTask/add', {
        taskType: 1,
        paramJson: JSON.stringify({ ExceptTime: exceptTime.value, MaterialType: Number(materialType.value) }),
      }, shop.token)
      if (data?.success === false) throw new Error(`${shop.shop_name || ''} ${data.msg || '清理失败'}`)
    }
    message.success('清理任务已提交')
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function records() {
  loading.value = true
  try {
    await api.ensure()
    const page = xfPage(await api.get('/materialTask/list', { page: 1, size: 20 }))
    rows.value = page.rows
    selected.value = []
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
      <a-select v-model:value="materialType" style="width: 120px">
        <a-select-option value="1">图片</a-select-option>
        <a-select-option value="2">视频</a-select-option>
      </a-select>
      <span>排除</span>
      <a-input-number v-model:value="exceptTime" :min="0" />
      <span>分钟内素材</span>
      <a-button type="primary" :loading="loading" @click="load">查看容量</a-button>
      <a-button :loading="loading" @click="clean">开始清理素材</a-button>
      <a-button @click="records">任务列表</a-button>
    </div>
    <a-table
      :data-source="rows"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => String(row.id || row.shop_id || row.TaskNo || row.Id)"
      :row-selection="{ selectedRowKeys: selected, onChange: (keys) => selected = keys }"
      :columns="[
        { title: '店铺 / 任务', key: 'name' },
        { title: '容量', key: 'cap' },
      ]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'name'">{{ record.shop_name || record.TaskTypeStr || record.TaskNo }}</span>
        <span v-else>{{ record.capacity?.TotalSize || record.capacity?.total || record.StatusStr || '' }}</span>
      </template>
    </a-table>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
</style>
