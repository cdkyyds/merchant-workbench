<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useXfShop } from '@/composables/useXfShop.js'
import { mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const rows = ref([])
const fileUrl = ref('')
const taskType = ref('1')
const loading = ref(false)
const errorText = ref('')
const types = [
  { label: '删除', value: '1' },
  { label: '上架', value: '7' },
  { label: '下架', value: '8' },
  { label: '删除违规图', value: '9' },
]

async function load() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    rows.value = mustOk(await api.get('/excelTask/list', { page: 1, size: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function addTask() {
  if (!fileUrl.value.trim()) {
    message.warning('请填写已经上传好的 Excel 地址')
    return
  }
  if (!await ask('确定用这个文件创建导入任务？', '导入EXCEL')) return
  loading.value = true
  try {
    const data = await api.post('/excelTask/add', { url: fileUrl.value.trim(), taskType: taskType.value })
    if (data?.success === false) throw new Error(data.msg || '创建失败')
    message.success(data?.msg || '已创建')
    fileUrl.value = ''
    await load()
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function act(row, action) {
  const text = action === 'start' ? '确定重启该任务？' : '确定删除该任务？'
  if (!await ask(text)) return
  const path = action === 'start' ? '/excelTask/startTask' : '/excelTask/delete'
  try {
    const data = await api.post(path, { taskId: row.TaskId || row.Id || row.id, taskNo: row.TaskNo })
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
    <div class="xf-row">
      <a-select v-model:value="taskType" style="width: 140px" :options="types" />
      <a-input v-model:value="fileUrl" placeholder="Excel 文件地址" style="width: 360px" />
      <a-button type="primary" :loading="loading" @click="addTask">导入EXCEL</a-button>
      <a-button @click="load">刷新记录</a-button>
    </div>
    <a-table
      :data-source="rows"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.TaskNo || row.Id"
      :columns="[
        { title: '任务号', dataIndex: 'TaskNo' },
        { title: '类型', dataIndex: 'TaskTypeStr', width: 120 },
        { title: '状态', dataIndex: 'Status', width: 80 },
        { title: '成功', dataIndex: 'SuccessNum', width: 80 },
        { title: '失败', dataIndex: 'FailNum', width: 80 },
        { title: '操作', key: 'op', width: 160 },
      ]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'op'" class="xf-row">
          <a-button size="small" @click="act(record, 'start')">重启</a-button>
          <a-button size="small" danger @click="act(record, 'delete')">删除</a-button>
        </span>
      </template>
    </a-table>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
</style>
