<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { xfPage } from '@/api/xf.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const tab = ref('config')
const types = ref([])
const rows = ref([])
const enabled = ref(false)
const agreed = ref(false)
const loading = ref(false)
const errorText = ref('')

async function loadTypes() {
  const data = await api.get('/violationMonitor/types')
  const page = xfPage(data)
    const list = page.rows.length ? page.rows : (Array.isArray(data.result) ? data.result : [])
    types.value = list.map((item) => (typeof item === 'string' ? item : (item.Label || item.Name || item.name || ''))).filter(Boolean)
}

async function load() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    await loadTypes()
    const config = await api.get('/violationMonitor/config')
    if (config?.success !== false) enabled.value = Boolean(config?.result?.isEnabled ?? config?.result?.IsEnabled)
    rows.value = xfPage(await api.get('/violationMonitor/records', { page: 1, pageSize: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!agreed.value) {
    message.warning('请先勾选「我已知晓并同意」违规监控声明')
    return
  }
  if (!await ask('确定保存违规监控设置？', '保存设置')) return
  loading.value = true
  try {
    const data = await api.post('/violationMonitor/config/batch', {
      isEnabled: enabled.value,
      matchMode: 1,
      shopIds: api.current.value?.shop_id || api.current.value?.id || '',
    })
    if (data?.success === false) throw new Error(data.msg || '保存失败')
    message.success(data?.msg || '已保存')
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function handle(row, action) {
  const text = action === 'down' ? '确定下架该商品？' : '确定删除该商品？'
  if (!await ask(text)) return
  const id = row.ProductId || row.productId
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
    <div class="tabs">
      <button type="button" :class="{ on: tab === 'config' }" @click="tab = 'config'">多店违规监控</button>
      <button type="button" :class="{ on: tab === 'record' }" @click="tab = 'record'">违规清理记录</button>
    </div>
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <div v-if="tab === 'config'" class="stack">
      <a-switch v-model:checked="enabled" checked-children="开" un-checked-children="关" />
      <div>违规类型：{{ types.length ? types.join('、') : '接口返回后再显示' }}</div>
      <a-checkbox v-model:checked="agreed">我已知晓并同意《违规监控声明》</a-checkbox>
      <a-button type="primary" :loading="loading" @click="save">保存设置</a-button>
    </div>
    <a-table
      v-else
      :data-source="rows"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.Id || row.ProductId"
      :columns="[
        { title: '违规商品ID', dataIndex: 'ProductId', width: 160 },
        { title: '违规原因', dataIndex: 'Reason' },
        { title: '处理结果', dataIndex: 'HandleResult', width: 120 },
        { title: '创建时间', dataIndex: 'CreateTime', width: 170 },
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
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 8px 16px 16px; display: flex; flex-direction: column; gap: 12px; }
.tabs { display: flex; gap: 16px; border-bottom: 1px solid #f0f0f0; }
.tabs button { border: 0; background: transparent; height: 40px; cursor: pointer; }
.tabs button.on { color: #0068ff; box-shadow: inset 0 -2px 0 #0068ff; }
.stack, .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
</style>
