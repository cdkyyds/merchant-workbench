<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useZzbCall } from '@/composables/useZzbCall.js'

const props = defineProps({
  open: Boolean,
  shopId: { type: String, default: '' },
  rows: { type: Array, default: () => [] },
  feedIds: { type: Array, default: () => [] },
})
const emit = defineEmits(['close'])

const { loading, errorText: callError, call } = useZzbCall()
const localError = ref('')
const labels = ref([])
const labelsLoading = ref(false)
const reviews = ref([])
const batchApproved = ref('approve')
const batchReasonId = ref(undefined)
const newFeedId = ref('')
const preview = ref(null)
const task = ref(null)
const submitting = ref(false)
const confirming = ref(false)
let taskTimer = 0

const errorText = computed(() => localError.value || callError.value)
const taskStateText = computed(() => {
  const state = task.value?.state
  if (state === 'completed') return '已完成'
  if (state === 'failed') return '失败'
  return '执行中'
})
const reviewColumns = [
  { title: '视频ID', dataIndex: 'feedId', key: 'feedId', width: 150 },
  { title: '视频/商品', dataIndex: 'title', key: 'title' },
  { title: '审核结论', key: 'approved', width: 160 },
  { title: '驳回原因', key: 'reasonId', width: 200 },
  { title: '操作', key: 'ops', width: 70 },
]

const resultText = { submitted: '已提交', failed: '失败', unknown: '未知', pending: '待处理', skipped: '已跳过' }

function initReviews() {
  const map = new Map()
  for (const row of props.rows) {
    const feedId = String(row.feedId || '')
    if (!feedId) continue
    map.set(feedId, { feedId, title: String(row.title || row.goodsName || ''), approved: true, reasonId: undefined })
  }
  for (const raw of props.feedIds) {
    const feedId = String(raw || '').trim()
    if (!feedId || map.has(feedId)) continue
    map.set(feedId, { feedId, title: '', approved: true, reasonId: undefined })
  }
  reviews.value = [...map.values()]
}

async function loadLabels() {
  if (!props.shopId) return
  labelsLoading.value = true
  const result = await call('get_pdd_video_review_labels', { shopId: props.shopId })
  labelsLoading.value = false
  if (!result) return
  labels.value = (result.data?.rows || [])
    .map((row) => ({ label: String(row.label || row.reasonId || ''), value: String(row.reasonId || '') }))
    .filter((item) => item.value)
}

function labelOf(reasonId) {
  const found = labels.value.find((item) => item.value === String(reasonId))
  return found?.label || reasonId
}

function applyBatch() {
  for (const row of reviews.value) {
    row.approved = batchApproved.value === 'approve'
    row.reasonId = row.approved ? undefined : batchReasonId.value
  }
}

function addFeed() {
  const feedId = newFeedId.value.trim()
  if (!/^[1-9][0-9]*$/.test(feedId)) {
    localError.value = '视频ID 须为正整数'
    return
  }
  if (reviews.value.some((row) => row.feedId === feedId)) {
    localError.value = '该视频已在待提交列表里'
    return
  }
  if (reviews.value.length >= 20) {
    localError.value = '一次最多提交 20 条审核'
    return
  }
  localError.value = ''
  reviews.value.push({ feedId, title: '', approved: true, reasonId: undefined })
  newFeedId.value = ''
}

function removeFeed(feedId) {
  reviews.value = reviews.value.filter((row) => row.feedId !== feedId)
}

function buildReviews() {
  if (!props.shopId) return { error: '请先选择店铺' }
  if (!reviews.value.length) return { error: '请先勾选待审核视频，或在「视频ID」里填写 feedId' }
  if (reviews.value.length > 20) return { error: '一次最多提交 20 条审核' }
  if (reviews.value.some((row) => !row.approved && !row.reasonId)) return { error: '不通过的视频必须选择驳回原因' }
  return {
    reviews: reviews.value.map((row) => ({
      feedId: String(row.feedId),
      approved: Boolean(row.approved),
      ...(row.approved ? {} : { reasonId: String(row.reasonId) }),
    })),
  }
}

async function submitPreview() {
  localError.value = ''
  const payload = buildReviews()
  if (payload.error) {
    localError.value = payload.error
    return
  }
  submitting.value = true
  const result = await call('preview_pdd_video_manage', {
    shopId: props.shopId,
    action: 'submit_review',
    reviews: payload.reviews,
  })
  submitting.value = false
  if (result) preview.value = result.data
}

async function confirmSubmit() {
  if (!preview.value?.confirmToken) return
  localError.value = ''
  confirming.value = true
  const result = await call('confirm_pdd_video_manage', {
    confirmToken: preview.value.confirmToken,
    confirmed: true,
  })
  confirming.value = false
  if (!result) return
  task.value = result.data
  if (task.value?.taskId) startPolling()
}

function startPolling() {
  stopPolling()
  const tick = async () => {
    if (!props.open || !task.value?.taskId) return
    const result = await call('get_pdd_video_manage_task', { taskId: task.value.taskId })
    if (result) task.value = result.data
    const state = task.value?.state
    if (!result || state === 'running' || state === 'pending') taskTimer = setTimeout(tick, 1500)
  }
  taskTimer = setTimeout(tick, 1500)
}

function stopPolling() {
  if (!taskTimer) return
  clearTimeout(taskTimer)
  taskTimer = 0
}

function close() {
  stopPolling()
  emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (!open) {
      stopPolling()
      return
    }
    localError.value = ''
    preview.value = null
    task.value = null
    batchApproved.value = 'approve'
    batchReasonId.value = undefined
    initReviews()
    loadLabels()
  },
  { immediate: true }
)

onBeforeUnmount(stopPolling)
</script>

<template>
  <a-modal :open="open" title="提交审核" width="880px" :mask-closable="false" :footer="null" @cancel="close">
    <div class="vm_review">
      <div class="vm_review_tips">
        审核按成功条数扣 1 点/条算力；单次最多 20 条。驳回原因取自「多多视频审核标签」。
      </div>

      <div class="vm_add_feed">
        <a-input
          v-model:value="newFeedId"
          placeholder="手动添加视频ID（feedId）"
          style="width: 220px"
          :disabled="Boolean(preview)"
          allow-clear
          @press-enter="addFeed"
        />
        <a-button size="small" :disabled="Boolean(preview)" @click="addFeed">添加</a-button>
        <span class="vm_sub">也可以先在页面列表切到「待审核讲解」勾选视频，再打开本弹窗</span>
      </div>

      <div class="vm_answer_mode">
        <span class="vm_answer_label">统一设置：</span>
        <a-radio-group v-model:value="batchApproved" size="small" class="vm_answer_radios" :disabled="Boolean(preview)">
          <a-radio value="approve">通过</a-radio>
          <a-radio value="reject">不通过</a-radio>
        </a-radio-group>
        <a-select
          v-if="batchApproved === 'reject'"
          v-model:value="batchReasonId"
          :options="labels"
          :loading="labelsLoading"
          :disabled="Boolean(preview)"
          placeholder="选择驳回原因"
          size="small"
          style="width: 180px"
          allow-clear
        />
        <a-button size="small" type="link" :disabled="Boolean(preview)" @click="applyBatch">应用到全部</a-button>
      </div>

      <a-table
        :columns="reviewColumns"
        :data-source="reviews"
        :pagination="false"
        :row-key="(record) => record.feedId"
        :scroll="{ y: 300 }"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'title'">{{ record.title || '—' }}</template>
          <template v-else-if="column.key === 'approved'">
            <a-radio-group v-model:value="record.approved" size="small" :disabled="Boolean(preview)">
              <a-radio :value="true">通过</a-radio>
              <a-radio :value="false">不通过</a-radio>
            </a-radio-group>
          </template>
          <template v-else-if="column.key === 'reasonId'">
            <a-select
              v-model:value="record.reasonId"
              :options="labels"
              :disabled="record.approved || Boolean(preview)"
              :loading="labelsLoading"
              placeholder="驳回原因"
              size="small"
              style="width: 170px"
              allow-clear
            />
          </template>
          <template v-else-if="column.key === 'ops'">
            <a-button v-if="!preview && !task" type="link" size="small" danger @click="removeFeed(record.feedId)">移除</a-button>
            <span v-else class="vm_sub">—</span>
          </template>
        </template>
      </a-table>

      <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
      <p v-if="preview && !labels.length && reviews.some((row) => !row.approved)" class="warn">
        没有取到审核标签，驳回前请先确认该店铺多多视频登录态。
      </p>

      <div v-if="preview" class="vm_preview">
        <div class="vm_preview_line">
          预计算力 <b>{{ preview.estimatedPowerCost }}</b> 点，当前余额 <b>{{ preview.currentPowerBalance }}</b> 点
        </div>
        <ul class="vm_preview_list">
          <li v-for="row in preview.rows" :key="row.feedId">
            {{ row.feedId }} · {{ row.approved ? '通过' : '不通过' }}
            <span v-if="row.reasonId">· 原因 {{ labelOf(row.reasonId) }}</span>
          </li>
        </ul>
      </div>

      <div v-if="task" class="vm_task">
        <div>任务状态：{{ taskStateText }}</div>
        <div class="vm_sub">已提交仅表示平台接受提交，请刷新列表确认最终结果。</div>
        <ul class="vm_task_list">
          <li v-for="row in task.rows" :key="row.feedId">
            {{ row.feedId }} · {{ resultText[row.result] || row.result }}
            <span v-if="row.message">· {{ row.message }}</span>
          </li>
        </ul>
      </div>

      <div class="vm_footer">
        <span class="vm_total">待提交 <b>{{ reviews.length }}</b> 条</span>
        <a-space>
          <a-button @click="close">关闭</a-button>
          <a-button v-if="!preview" type="primary" :loading="submitting || loading" @click="submitPreview">提交审核</a-button>
          <template v-else>
            <a-button v-if="!task" @click="preview = null">重新设置</a-button>
            <a-button type="primary" :loading="confirming || loading" :disabled="Boolean(task)" @click="confirmSubmit">确认执行</a-button>
          </template>
        </a-space>
      </div>
    </div>
  </a-modal>
</template>

<style scoped>
.vm_review { color: #1d2129; }
.vm_review_tips { margin-bottom: 12px; padding: 8px 12px; border-radius: 4px; background: #f5f8ff; color: #4e5969; font-size: 12px; line-height: 1.6; }
.vm_answer_mode { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.vm_add_feed { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
.vm_answer_label { color: #1d2129; }
.vm_sub { color: #86909c; font-size: 12px; }
.vm_preview, .vm_task { margin-top: 12px; padding: 12px; border-radius: 4px; background: #f7f8fa; }
.vm_task { background: #f5f8ff; }
.vm_preview_line b { color: #3244df; margin: 0 2px; }
.vm_preview_list, .vm_task_list { margin: 8px 0 0; padding-left: 18px; color: #4e5969; font-size: 12px; line-height: 1.8; }
.vm_footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 16px; padding-top: 12px; border-top: 1px solid #e5e6eb; }
.vm_total { color: #4e5969; }
.vm_total b { color: #3244df; margin: 0 2px; }
.warn { margin: 8px 0 0; color: #ff2a00; }
</style>
