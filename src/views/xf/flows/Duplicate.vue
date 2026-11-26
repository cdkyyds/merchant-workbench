<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { xfPage } from '@/api/xf.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const rows = ref([])
const last = ref(null)
const loading = ref(false)
const errorText = ref('')

async function load() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    const task = await api.get('/batchTask/lastTask', { taskType: 500 })
    last.value = task?.result || null
    rows.value = xfPage(await api.get('/batchTask/duplicatePublishItemList', { page: 1, size: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function handle(row, action) {
  const id = row.ItemId || row.ProductId || row.id
  if (!await ask(action === 'down' ? '确定下架该商品？' : '确定删除该商品？')) return
  try {
    const data = action === 'down'
      ? await api.post('/productMarket/putProductLine', { itemIds: id, operateType: 2 })
      : await api.post('/marketProduct/delete', { itemIds: id })
    if (data?.success === false) throw new Error(data.msg || '操作失败')
    message.success(data?.msg || '已完成')
    await load()
  } catch (error) {
    message.error(error.message)
  }
}

onMounted(load)
</script>

<template>
  <div class="xf-card">
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <div class="row">
      <span>最近任务：{{ last?.StatusStr || last?.TaskNo || '暂无' }}</span>
      <a-button type="primary" :loading="loading" @click="load">刷新检测结果</a-button>
    </div>
    <p class="tip">开始新检测要上传规则文件。这里展示最近一次检测拉到的重复商品，下架和删除会再确认。</p>
    <a-table
      :data-source="rows"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.ItemId || row.id"
      :columns="[
        { title: '商品', dataIndex: 'Title' },
        { title: '商品ID', dataIndex: 'ItemId', width: 160 },
        { title: '重复原因', dataIndex: 'Reason' },
        { title: '操作', key: 'op', width: 140 },
      ]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'op'" class="row">
          <a-button size="small" @click="handle(record, 'down')">下架</a-button>
          <a-button size="small" danger @click="handle(record, 'delete')">删除</a-button>
        </span>
      </template>
    </a-table>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.tip { margin: 0; color: #86909c; font-size: 12px; }
</style>
