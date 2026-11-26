<script setup>
import { computed, onMounted, ref } from 'vue'
import McpSheet from '@/components/zzb/McpSheet.vue'
import ZzbSearchMore from '@/components/zzb/ZzbSearchMore.vue'
import AiSummary from '@/components/zzb/AiSummary.vue'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import { useAiSummary } from '@/composables/useAiSummary.js'

const objectOptions = ['商品', '订单', '店铺', '渠道商品', '售后单'].map((label) => ({ label, value: label }))
const typeOptions = ['预警', '处罚'].map((label) => ({ label, value: label }))
const levelOptions = ['轻微', '一般', '严重'].map((label) => ({ label, value: label }))
const actions = [
  { key: 'offline', label: '下架商品' },
  { key: 'recycle', label: '批量放入回收站' },
  { key: 'purge', label: '批量彻底删除' },
]

const { loading, errorText, call } = useZzbCall()
const { text: aiText, loading: aiLoading, error: aiError, summarize } = useAiSummary()
const shopName = ref('')
const objectType = ref()
const violationType = ref()
const level = ref()
const reason = ref('')
const ticketIds = ref('')
const objectIds = ref('')
const timeRange = ref([])
const data = ref(null)
const ask = ref(null)

const columns = computed(() => (data.value?.columns || []).map((title) => ({ title, dataIndex: title, key: title })))
const rows = computed(() => data.value?.rows || [])
const notice = computed(() => {
  const scope = data.value?.scope
  if (!scope) return ''
  return `更新时间：${scope.更新时间 || '—'}　共 ${data.value?.total ?? 0} 条`
})
const askColumns = computed(() => (ask.value?.columns || []).map((title) => ({ title, dataIndex: title, key: title })))

function queryArgs(reload) {
  const args = {}
  if (shopName.value.trim()) args.shopName = shopName.value.trim()
  if (objectType.value) args.objectType = objectType.value
  if (violationType.value) args.violationType = violationType.value
  if (level.value) args.level = level.value
  if (reason.value.trim()) args.reason = reason.value.trim()
  const tickets = splitList(ticketIds.value)
  const objects = splitList(objectIds.value)
  if (tickets.length) args.ticketIds = tickets
  if (objects.length) args.objectIds = objects
  if (timeRange.value?.[0]) args.timeStart = timeRange.value[0]
  if (timeRange.value?.[1]) args.timeEnd = timeRange.value[1]
  if (reload) args.reload = true
  return args
}

async function search(reload = false) {
  const result = await call('query_dy_violation_records', queryArgs(reload))
  if (result) {
    data.value = result.data
    summarize({ feature: '抖店违规管理', tool: 'query_dy_violation_records', args: queryArgs(reload), data: result.data })
  }
}

async function operate(action, extra = {}) {
  const args = { action, ...extra }
  if (shopName.value.trim()) args.shopName = shopName.value.trim()
  const result = await call('operate_dy_violation_goods', args)
  if (!result) return
  if (result.data?.needConfirm) {
    ask.value = { ...result.data, action }
    return
  }
  ask.value = null
  data.value = result.data?.columns ? result.data : data.value
  await search(false)
}

function confirmAll() {
  if (!ask.value?.confirmToken) return
  operate(ask.value.action, { confirmAll: true, confirmToken: ask.value.confirmToken })
}
onMounted(() => search())
</script>

<template>
  <McpSheet :columns="columns" :rows="rows" :loading="loading" :error-text="errorText" :notice="notice">
    <template #ai>
      <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
    </template>
    <div class="pageHead">
      <span class="pageTitle">店铺违规管理</span>
      <a-button type="primary" :disabled="loading" @click="search(true)">加载数据</a-button>
    </div>
    <a-form layout="inline" :colon="false">
      <a-form-item class="formItem" label="所属店铺">
        <a-input v-model:value="shopName" placeholder="店铺名称" style="width: 220px" allow-clear />
      </a-form-item>
      <a-form-item class="formItem" label="处罚对象">
        <a-select v-model:value="objectType" placeholder="全部" style="width: 160px" allow-clear :options="objectOptions" />
      </a-form-item>
      <a-form-item class="formItem" label="违规类型">
        <a-select v-model:value="violationType" placeholder="全部" style="width: 120px" allow-clear :options="typeOptions" />
      </a-form-item>
      <a-form-item class="formItem" label="违规等级">
        <a-select v-model:value="level" placeholder="全部" style="width: 120px" allow-clear :options="levelOptions" />
      </a-form-item>
      <a-form-item class="formItem" label="违规原因">
        <a-input v-model:value="reason" placeholder="与列表文案一致" style="width: 180px" allow-clear />
      </a-form-item>
      <a-form-item class="formItem" label="罚单编号">
        <ZzbSearchMore input-placeholder="请输入罚单编号" text-input-placeholder="一行一个罚单编号" :text-area-width="240" @change-search-str="ticketIds = $event" />
      </a-form-item>
      <a-form-item class="formItem" label="对象编号">
        <ZzbSearchMore input-placeholder="请输入对象编号" text-input-placeholder="一行一个对象编号" :text-area-width="240" @change-search-str="objectIds = $event" />
      </a-form-item>
      <a-form-item class="formItem" label="违规时间">
        <a-range-picker v-model:value="timeRange" value-format="YYYY-MM-DD" />
      </a-form-item>
      <a-form-item>
        <a-button type="primary" :disabled="loading" @click="search(false)">搜索</a-button>
      </a-form-item>
    </a-form>
    <a-space class="ops">
      <a-button v-for="item in actions" :key="item.key" type="link" danger :disabled="loading" @click="operate(item.key)">{{ item.label }}</a-button>
    </a-space>
    <a-modal :open="Boolean(ask)" :title="ask?.操作 || '确认操作'" ok-text="全部操作" cancel-text="取消" :confirm-loading="loading" @cancel="ask = null" @ok="confirmAll">
      <p>当前可操作商品 {{ ask?.可操作商品数 || 0 }} 个。确认后会对这些商品执行「{{ ask?.操作 }}」。</p>
      <a-table :columns="askColumns" :data-source="ask?.rows || []" :pagination="false" size="small" :row-key="(_, index) => index" />
    </a-modal>
  </McpSheet>
</template>

<style scoped>
.pageHead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.pageTitle { font-size: 16px; font-weight: 600; }
.formItem { margin-bottom: 10px; }
.ops { margin-top: 4px; }
</style>
