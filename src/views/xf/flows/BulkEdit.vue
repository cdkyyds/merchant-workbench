<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import { useXfShop } from '@/composables/useXfShop.js'
import { mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const props = defineProps({
  feature: { type: Object, required: true },
})
const route = useRoute()
const api = useXfShop()
const form = reactive({ title: '', status: '1' })
const rows = ref([])
const tasks = ref([])
const loading = ref(false)
const errorText = ref('')
const notice = ref('')
const type = computed(() => props.feature.presetType || String(route.query.type || '1'))
const typeName = {
  1: '批量上/下架',
  2: '类目错放检测',
  3: '改SKU价格',
  4: '删除商品',
  6: '修改三包',
  7: '修改运费模板',
  8: '修改标题',
  9: '修改库存',
  10: '修改品牌',
  11: '修改短标题',
  12: '修改主图',
  19: '修改属性',
  20: '修改资质',
  21: '修改面料材质',
}

async function preview() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    const data = await api.post('/product/v2/batchEditProductList', {
      TitleKeywords: form.title,
      Status: form.status,
      page: 1,
      size: 20,
    })
    rows.value = mustOk(data).rows
    notice.value = `已预览 ${rows.value.length} 个商品`
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function loadTasks() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    tasks.value = mustOk(await api.get('/batchTask/list', { page: 1, size: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function taskAction(row, action) {
  const text = action === 'start' ? '确定启动该任务？' : action === 'end' ? '确定终止该任务？' : '确定删除该任务？'
  if (!await ask(text, '任务')) return
  const path = action === 'start' ? '/batchTask/start' : action === 'end' ? '/batchTask/end' : '/batchTask/delete'
  try {
    const data = await api.post(path, { taskId: row.TaskId || row.Id || row.id })
    if (data?.success === false) throw new Error(data.msg || '操作失败')
    message.success(data?.msg || '已完成')
    await loadTasks()
  } catch (error) {
    message.error(error.message)
  }
}

onMounted(preview)
watch(type, preview)
</script>

<template>
  <div class="xf-card">
    <h3>{{ typeName[type] || '多店批量修改' }}</h3>
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <a-alert v-if="notice" type="info" show-icon :message="notice" />
    <div class="xf-row">
      <a-input v-model:value="form.title" placeholder="商品标题关键词" style="width: 220px" />
      <a-select v-model:value="form.status" style="width: 120px">
        <a-select-option value="1">售卖中</a-select-option>
        <a-select-option value="2">已下架</a-select-option>
        <a-select-option value="4">草稿箱</a-select-option>
      </a-select>
      <a-button type="primary" :loading="loading" @click="preview">搜索预览</a-button>
      <a-button @click="loadTasks">修改记录</a-button>
    </div>
    <p class="tip">立即修改要先把修改参数传到素材存储。token 可以预览商品，也可以启动、终止、删除已有任务。</p>
    <a-table
      :data-source="rows"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.ItemId || row.id"
      :columns="[{ title: '商品', dataIndex: 'Title' }, { title: '商品ID', dataIndex: 'ItemId', width: 160 }, { title: '状态', dataIndex: 'Status', width: 80 }]"
    />
    <a-table
      v-if="tasks.length"
      :data-source="tasks"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.TaskNo || row.Id"
      :columns="[{ title: '任务号', dataIndex: 'TaskNo' }, { title: '类型', dataIndex: 'TaskTypeStr', width: 140 }, { title: '状态', dataIndex: 'StatusStr', width: 100 }, { title: '操作', key: 'op', width: 220 }]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'op'" class="xf-row">
          <a-button size="small" @click="taskAction(record, 'start')">启动</a-button>
          <a-button size="small" @click="taskAction(record, 'end')">终止</a-button>
          <a-button size="small" danger @click="taskAction(record, 'delete')">删除</a-button>
        </span>
      </template>
    </a-table>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
h3 { margin: 0; color: #1d2129; }
.xf-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.tip { margin: 0; color: #86909c; font-size: 12px; }
</style>
