<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { goodsStatusText, goodsText } from './catalog.js'
import { ask } from './confirm.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { createLog, updateLog } from '@/store/operationLogs.js'

const props = defineProps({
  feature: { type: Object, required: true },
})

const shopApi = useXfShop()
const form = reactive({})
const rows = ref([])
const total = ref(0)
const page = ref(1)
const size = ref(20)
const loading = ref(false)
const errorText = ref('')
const selectedKeys = ref([])
const promptOpen = ref(false)
const promptText = ref('')
const promptAction = ref(null)

const selectedRows = computed(() => rows.value.filter((row) => selectedKeys.value.includes(rowKey(row))))
let loadGen = 0

function resetForm() {
  Object.keys(form).forEach((key) => delete form[key])
  for (const field of props.feature.filters || []) {
    form[field.key] = field.default ?? ''
  }
}

function rowKey(row) {
  const key = props.feature.rowKey || 'id'
  return row?.[key] ?? row?.ItemId ?? row?.id ?? row?.TaskNo
}

function cell(row, column) {
  const stat = row.__stat || {}
  if (column.key === 'onSale') return stat.OnsaleCount ?? stat.onSaleCount ?? ''
  if (column.key === 'offline') return stat.OfflineCount ?? ''
  if (column.key === 'draft') return stat.DraftCount ?? ''
  if (column.key === 'today') return stat.TodayMoveCount ?? stat.todayReplenish ?? ''
  if (column.key === 'ok') return stat.MonthSuccessCount ?? stat.replenishSuccess ?? ''
  if (column.key === 'fail') return stat.MonthFailCount ?? stat.replenishFail ?? ''
  if (column.key === 'white') return row.WhiteBackImage ? '有' : '无'
  if (column.key === 'cats') return Array.isArray(row.CatNames) ? row.CatNames.join(' / ') : (row.CatNames || '')
  if (column.key === 'price') {
    const min = Number(row.MinPrice)
    const max = Number(row.MaxPrice)
    if (!Number.isFinite(min)) return ''
    const a = (min / 100).toFixed(2)
    const b = Number.isFinite(max) ? (max / 100).toFixed(2) : a
    return a === b ? a : `${a} - ${b}`
  }
  if (column.key === 'goodsStatus') return goodsStatusText(row)
  if (column.dataIndex) return row[column.dataIndex] ?? ''
  return ''
}

async function load(nextPage = page.value) {
  if (!props.feature.query) return
  const gen = ++loadGen
  loading.value = true
  errorText.value = ''
  page.value = nextPage
  try {
    await shopApi.ensure()
    const data = await props.feature.query({
      api: shopApi,
      form,
      page: page.value,
      size: size.value,
      shop: shopApi.current.value,
    })
    if (gen !== loadGen) return
    rows.value = data.rows || []
    total.value = data.total || rows.value.length
    selectedKeys.value = []
  } catch (error) {
    if (gen !== loadGen) return
    rows.value = []
    total.value = 0
    errorText.value = error.message || '查询失败'
  } finally {
    if (gen === loadGen) loading.value = false
  }
}

async function runWrite(action) {
  if (action.needsSelection !== false && !selectedRows.value.length) {
    message.warning('请先勾选')
    return
  }
  if (action.prompt) {
    promptAction.value = action
    promptText.value = ''
    promptOpen.value = true
    return
  }
  if (action.confirm && !await ask(action.confirm, action.label)) return
  await execute(action, '')
}

async function submitPrompt() {
  const action = promptAction.value
  promptOpen.value = false
  if (!action) return
  if (action.confirm && !await ask(action.confirm, action.label)) return
  await execute(action, promptText.value.trim())
}

async function execute(action, input) {
  const logId = createLog({
    featureTitle: props.feature.title,
    actionType: 'update',
    title: `${props.feature.title} · ${action.label}`,
    status: 'running',
    shopName: shopApi.current.value?.shop_name || '',
    shopId: String(shopApi.current.value?.shop_id || ''),
  })
  loading.value = true
  try {
    const data = await action.run({
      api: shopApi,
      rows: selectedRows.value,
      shop: shopApi.current.value,
      input,
    })
    updateLog(logId, { status: 'success', summary: data?.msg || '已完成' })
    message.success(data?.msg || '已完成')
    await load(1)
  } catch (error) {
    updateLog(logId, { status: 'failed', error: error.message, summary: error.message })
    message.error(error.message || '执行失败')
  } finally {
    loading.value = false
  }
}

watch(() => props.feature.id, () => {
  resetForm()
  load(1)
}, { immediate: true })
</script>

<template>
  <div class="xf-board">
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" class="xf-alert" />
    <div class="xf-filters">
      <label v-for="field in feature.filters || []" :key="field.key" class="xf-field">
        <span>{{ field.label }}</span>
        <a-select v-if="field.type === 'select'" v-model:value="form[field.key]" style="width: 180px" :options="field.options" />
        <a-input v-else v-model:value="form[field.key]" :placeholder="field.placeholder" style="width: 200px" @press-enter="load(1)" />
      </label>
      <a-button type="primary" :loading="loading" @click="load(1)">搜索</a-button>
      <a-button @click="resetForm(); load(1)">重置</a-button>
    </div>
    <div v-if="feature.writes?.length" class="xf-actions">
      <a-button
        v-for="action in feature.writes"
        :key="action.key"
        :danger="action.danger"
        :disabled="loading"
        @click="runWrite(action)"
      >
        {{ action.label }}
      </a-button>
      <span v-if="selectedKeys.length">已选 {{ selectedKeys.length }} 条</span>
    </div>
    <a-table
      :columns="feature.columns"
      :data-source="rows"
      :row-key="rowKey"
      :loading="loading"
      :pagination="false"
      :scroll="{ x: 960 }"
      :row-selection="feature.writes?.length ? { selectedRowKeys: selectedKeys, onChange: (keys) => selectedKeys = keys } : undefined"
      size="middle"
    >
      <template #headerCell="{ column }">
        <span :data-key="column.dataIndex || column.key">{{ column.title }}</span>
      </template>
      <template #bodyCell="{ column, record }">
        <div v-if="column.key === 'goods'" class="xf-goods">
          <img v-if="goodsText(record).image" :src="goodsText(record).image" alt="" />
          <div>
            <div class="xf-goods-title">{{ goodsText(record).title || '—' }}</div>
            <div class="xf-goods-id">{{ goodsText(record).id }}</div>
          </div>
        </div>
        <span v-else>{{ cell(record, column) }}</span>
      </template>
    </a-table>
    <div class="xf-pager">
      <a-pagination
        :current="page"
        :page-size="size"
        :total="total"
        show-size-changer
        :page-size-options="['20', '50', '100']"
        @change="(next, pageSize) => { size = pageSize; load(next) }"
      />
    </div>
    <a-modal v-model:open="promptOpen" :title="promptAction?.label || '填写'" ok-text="确定" cancel-text="取消" @ok="submitPrompt">
      <a-input v-model:value="promptText" :placeholder="promptAction?.prompt" />
    </a-modal>
  </div>
</template>

<style scoped>
.xf-board { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; }
.xf-alert { margin-bottom: 12px; }
.xf-filters, .xf-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin-bottom: 12px; }
.xf-field { display: flex; flex-direction: column; gap: 4px; color: #4e5969; font-size: 12px; }
.xf-goods { display: flex; gap: 8px; align-items: center; }
.xf-goods img { width: 48px; height: 48px; object-fit: cover; border-radius: 4px; background: #f2f3f5; }
.xf-goods-title { color: #1d2129; font-size: 13px; line-height: 1.4; }
.xf-goods-id { color: #86909c; font-size: 12px; }
.xf-pager { display: flex; justify-content: flex-end; margin-top: 12px; }
</style>
