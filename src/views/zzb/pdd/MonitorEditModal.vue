<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'

const props = defineProps({
  open: Boolean,
  shopId: { type: String, default: '' },
  monitor: { type: Object, default: null },
})
const emit = defineEmits(['close'])

const { loading, errorText: callError, call } = useZzbCall()
const localError = ref('')
const errorText = computed(() => localError.value || callError.value)

const form = ref({ name: '', goods: '', rules: '', actions: '', dataRange: undefined, timeRange: undefined, start: '', end: '' })

const dataRangeOptions = [
  { label: '今日', value: 0 },
  { label: '近7日', value: 1 },
]
const timeRangeOptions = [
  { label: '不限', value: 0 },
  { label: '7天', value: 1 },
  { label: '自定义', value: 2 },
]

function monitorSummary() {
  const monitor = props.monitor
  if (!monitor) return ''
  const statusText = { running: '执行中', paused: '已暂停', completed: '已完成' }[monitor.status] || monitor.status || ''
  return `${monitor.monitorName || '未命名'}${statusText ? `（${statusText}）` : ''}`
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    localError.value = ''
    const monitor = props.monitor || {}
    form.value = {
      name: String(monitor.monitorName || ''),
      goods: '',
      rules: Array.isArray(monitor.rules) && monitor.rules.length ? JSON.stringify(monitor.rules) : '',
      actions: Array.isArray(monitor.actions) && monitor.actions.length ? JSON.stringify(monitor.actions) : '',
      dataRange: undefined,
      timeRange: undefined,
      start: String(monitor.monitorStartTime || ''),
      end: String(monitor.monitorEndTime || ''),
    }
  },
  { immediate: true }
)

function parseList(text, label) {
  const raw = String(text || '').trim()
  if (!raw) return []
  let value
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error(`${label}不是合法的 JSON`)
  }
  if (!Array.isArray(value)) throw new Error(`${label}必须是数组`)
  return value
}

async function submit() {
  localError.value = ''
  const monitor = props.monitor
  if (!props.shopId) {
    localError.value = '请先选择店铺'
    return
  }
  if (!monitor?.monitorId) {
    localError.value = '请先在列表里勾选一条监控任务'
    return
  }

  const args = { shopId: props.shopId, monitorId: String(monitor.monitorId) }
  const name = form.value.name.trim()
  if (name) {
    if (name.length > 60) {
      localError.value = '监控名称最多 60 个字符'
      return
    }
    args.monitorName = name
  }
  const goodsIds = splitList(form.value.goods)
  if (goodsIds.length) args.goodsIds = goodsIds
  try {
    const rules = parseList(form.value.rules, '触发条件')
    if (rules.length) args.rules = rules
    const actions = parseList(form.value.actions, '执行动作')
    if (actions.length) args.actions = actions
  } catch (error) {
    localError.value = error.message
    return
  }
  if (form.value.dataRange !== undefined) args.dataTimeRange = form.value.dataRange
  if (form.value.timeRange !== undefined) {
    args.monitorTimeRange = form.value.timeRange
    if (form.value.timeRange === 2) {
      if (!form.value.start.trim() || !form.value.end.trim()) {
        localError.value = '自定义有效期需要填写开始和结束时间'
        return
      }
      args.monitorStartTime = form.value.start.trim()
      args.monitorEndTime = form.value.end.trim()
    }
  }

  if (Object.keys(args).length <= 2) {
    localError.value = '没有需要保存的修改'
    return
  }

  const result = await call('update_pdd_promotion_monitor', args)
  if (!result) return
  message.success('编辑成功')
  emit('close')
}
</script>

<template>
  <a-modal :open="open" title="监控设置" width="1180px" :mask-closable="false" :footer="null" @cancel="emit('close')">
    <div class="model_content">
      <div class="left">
        <div class="section_title">监控商品</div>
        <a-textarea
          v-model:value="form.goods"
          :rows="8"
          placeholder="留空表示不修改监控商品；多个商品用逗号或换行分隔"
        />
        <div class="field_hint">
          只有已建立标准推广的商品才能加入监控；勾选列表里的任务后，这里只填需要变更的商品 ID。
        </div>
      </div>
      <div class="right">
        <div class="section_title">监控设置</div>
        <div class="current_line">当前任务：{{ monitorSummary() || '—' }}</div>
        <a-form layout="vertical" :colon="false">
          <a-form-item label="监控名称">
            <a-input v-model:value="form.name" :maxlength="60" placeholder="留空表示不修改" />
          </a-form-item>
          <a-form-item label="指标统计窗口">
            <a-select v-model:value="form.dataRange" :options="dataRangeOptions" placeholder="不修改" allow-clear />
          </a-form-item>
          <a-form-item label="监控有效期">
            <a-select v-model:value="form.timeRange" :options="timeRangeOptions" placeholder="不修改" allow-clear />
          </a-form-item>
          <a-form-item v-if="form.timeRange === 2" label="有效期起止">
            <a-space direction="vertical" style="width: 100%">
              <a-input v-model:value="form.start" placeholder="开始时间 YYYY-MM-DD HH:mm:ss" />
              <a-input v-model:value="form.end" placeholder="结束时间 YYYY-MM-DD HH:mm:ss" />
            </a-space>
          </a-form-item>
          <a-form-item label="触发条件">
            <a-textarea v-model:value="form.rules" :rows="3" placeholder='[{"key":"spend","rule":">","value":10}]' />
          </a-form-item>
          <a-form-item label="执行动作">
            <a-textarea v-model:value="form.actions" :rows="3" placeholder='[{"key":"stopPlan"}]' />
          </a-form-item>
        </a-form>
      </div>
    </div>

    <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>

    <div class="modal_footer">
      <a-button @click="emit('close')">取消</a-button>
      <a-button type="primary" :loading="loading" @click="submit">确定修改</a-button>
    </div>
  </a-modal>
</template>

<style scoped>
.model_content { display: flex; align-items: flex-start; gap: 24px; }
.left { flex: 0 0 420px; min-width: 0; }
.right { flex: 1; min-width: 0; }
.section_title { margin-bottom: 12px; font-size: 14px; font-weight: 600; color: #1d2129; }
.current_line { margin-bottom: 12px; color: #4e5969; }
.field_hint { margin-top: 8px; color: #86909c; font-size: 12px; line-height: 1.6; }
.warn { margin: 12px 0 0; color: #ff2a00; }
.modal_footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; padding-top: 12px; border-top: 1px solid #e5e6eb; }
</style>
