<script setup>
import { ref } from 'vue'
import { message } from 'ant-design-vue'
import { useXfShop } from '@/composables/useXfShop.js'
import { deleteProducts, mustOk, queryProducts, setProductStatus } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const tab = ref('goods')
const keyword = ref('')
const goods = ref([])
const tasks = ref([])
const selected = ref([])
const loading = ref(false)
const errorText = ref('')
const taskType = ref('1')
const total = ref(10)

async function loadGoods() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    goods.value = (await queryProducts(api, { title: keyword.value, status: '1' }, 1, 20)).rows
    selected.value = []
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function loadTasks() {
  tab.value = 'task'
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    tasks.value = mustOk(await api.get('/productTask/list', { page: 1, size: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function createTask() {
  const rows = goods.value.filter((row) => selected.value.includes(row.ItemId))
  if (!rows.length) return message.warning('请先勾选商品')
  if (!await ask(`确定为 ${rows.length} 个商品创建定时任务？`, '定时上下架')) return
  loading.value = true
  try {
    const data = await api.post('/productTask/add', {
      taskType: taskType.value,
      total: total.value,
      itemIds: rows.map((row) => row.ItemId).join(','),
    })
    if (data?.success === false) throw new Error(data.msg || '创建失败')
    message.success(data?.msg || '任务已创建')
    await loadTasks()
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function line(action) {
  const rows = goods.value.filter((row) => selected.value.includes(row.ItemId))
  if (!rows.length) return message.warning('请先勾选商品')
  const text = action === 'up' ? '确定上架选中的商品？' : action === 'down' ? '确定下架选中的商品？' : '确定删除选中的商品？'
  if (!await ask(text)) return
  try {
    if (action === 'remove') await deleteProducts(api, rows)
    else await setProductStatus(api, rows, action === 'up' ? 1 : 2)
    message.success('已完成')
    await loadGoods()
  } catch (error) {
    message.error(error.message)
  }
}

async function taskAct(row, action) {
  const text = { start: '确定启动该任务？', stop: '确定暂停该任务？', end: '确定终止该任务？' }[action]
  if (!await ask(text)) return
  try {
    const data = await api.post(`/productTask/${action}`, { taskId: row.TaskId || row.Id || row.id })
    if (data?.success === false) throw new Error(data.msg || '操作失败')
    message.success(data?.msg || '已完成')
    await loadTasks()
  } catch (error) {
    message.error(error.message)
  }
}
</script>

<template>
  <div class="xf-card">
    <div class="tabs">
      <button type="button" :class="{ on: tab === 'goods' }" @click="tab = 'goods'">商品</button>
      <button type="button" :class="{ on: tab === 'task' }" @click="loadTasks">定时任务记录</button>
    </div>
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <div v-if="tab === 'goods'" class="row">
      <a-input v-model:value="keyword" placeholder="商品名称" style="width: 200px" @press-enter="loadGoods" />
      <a-button type="primary" :loading="loading" @click="loadGoods">搜索</a-button>
      <a-select v-model:value="taskType" style="width: 120px">
        <a-select-option value="1">定时上架</a-select-option>
        <a-select-option value="2">定时下架</a-select-option>
      </a-select>
      <a-input-number v-model:value="total" :min="1" />
      <a-button @click="createTask">定时上下架</a-button>
      <a-button @click="line('up')">上架</a-button>
      <a-button @click="line('down')">下架</a-button>
      <a-button danger @click="line('remove')">删除</a-button>
    </div>
    <a-table
      v-if="tab === 'goods'"
      :data-source="goods"
      :loading="loading"
      :pagination="false"
      size="middle"
      row-key="ItemId"
      :row-selection="{ selectedRowKeys: selected, onChange: (keys) => selected = keys }"
      :columns="[{ title: '商品', dataIndex: 'Title' }, { title: '商品ID', dataIndex: 'ItemId', width: 160 }, { title: '库存', dataIndex: 'Stock', width: 80 }]"
    />
    <a-table
      v-else
      :data-source="tasks"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.TaskNo || row.Id"
      :columns="[{ title: '任务号', dataIndex: 'TaskNo' }, { title: '类型', dataIndex: 'TaskTypeStr', width: 120 }, { title: '状态', dataIndex: 'StatusStr', width: 100 }, { title: '操作', key: 'op', width: 220 }]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'op'" class="row">
          <a-button size="small" @click="taskAct(record, 'start')">启动</a-button>
          <a-button size="small" @click="taskAct(record, 'stop')">暂停</a-button>
          <a-button size="small" danger @click="taskAct(record, 'end')">终止</a-button>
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
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
</style>
