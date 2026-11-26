<script setup>
import { computed, ref } from 'vue'
import McpSheet from '@/components/zzb/McpSheet.vue'
import ZzbSearchMore from '@/components/zzb/ZzbSearchMore.vue'
import { useZzbCall } from '@/composables/useZzbCall.js'

const props = defineProps({
  mode: { type: String, default: 'promotion' },
})

const ranges = [
  { label: '今日', value: 'today' },
  { label: '昨日', value: 'yesterday' },
  { label: '近7日', value: 'last7' },
  { label: '近30日', value: 'last30' },
]
const bidOptions = [
  { label: '全部', value: 0 },
  { label: '控成本', value: 1 },
  { label: '放量', value: 2 },
]

const { loading, errorText, call } = useZzbCall()
const keyword = ref('')
const planKeyword = ref('')
const statusText = ref('')
const dateRange = ref('today')
const bidType = ref(0)
const rows = ref([])
const notice = ref('')

const title = computed(() => (props.mode === 'overall' ? '乘方管理' : '推广管理'))
const columns = computed(() => {
  const list = [
    { title: '计划', dataIndex: 'planName', key: 'planName' },
    { title: '千川账号', dataIndex: 'shopName', key: 'shopName' },
    { title: '状态', dataIndex: 'status', key: 'status' },
  ]
  if (props.mode !== 'overall') list.push({ title: '投放方式', dataIndex: 'bidMode', key: 'bidMode' })
  list.push(
    { title: 'ROI目标', dataIndex: 'roiGoal', key: 'roiGoal' },
    { title: '预算', dataIndex: 'budget', key: 'budget' },
    { title: '消耗', dataIndex: 'cost', key: 'cost' },
    { title: '成交金额', dataIndex: 'payGmv', key: 'payGmv' },
    { title: '成交ROI', dataIndex: 'payRoi', key: 'payRoi' },
    { title: '创建时间', dataIndex: 'createTime', key: 'createTime' },
  )
  return list
})

async function search() {
  const tool = props.mode === 'overall' ? 'list_qc_overall_plans' : 'list_qc_plans'
  const args = { dateRange: dateRange.value }
  if (keyword.value.trim()) args.keyword = keyword.value.trim()
  if (planKeyword.value.trim()) args.planKeyword = planKeyword.value.trim()
  if (statusText.value.trim()) args.statusText = statusText.value.trim()
  if (props.mode !== 'overall') args.bidType = bidType.value
  const result = await call(tool, args)
  rows.value = result?.data?.list || []
  notice.value = result?.data?.note || (result ? `共 ${result.data?.totalPlans ?? 0} 条` : '')
}
</script>

<template>
  <McpSheet :columns="columns" :rows="rows" :loading="loading" :error-text="errorText" :notice="notice">
    <div class="pageHead">
      <span class="pageTitle">{{ title }}</span>
      <a-space>
        <span class="muted">时间</span>
        <a-select v-model:value="dateRange" :options="ranges" size="small" style="width: 100px" :bordered="false" />
        <a-select v-if="mode !== 'overall'" v-model:value="bidType" :options="bidOptions" size="small" style="width: 100px" :bordered="false" />
        <a-button type="primary" :disabled="loading" @click="search">加载数据</a-button>
      </a-space>
    </div>
    <a-form layout="inline" :colon="false">
      <a-form-item class="formItem" label="所属千川">
        <ZzbSearchMore input-placeholder="千川账号名/店铺名/账号ID" text-input-placeholder="一行一个千川账号名/店铺名/账号ID" @change-search-str="keyword = $event" />
      </a-form-item>
      <a-form-item class="formItem" label="计划信息">
        <ZzbSearchMore input-placeholder="请输入计划名称/ID" text-input-placeholder="一行一个计划名称/ID" @change-search-str="planKeyword = $event" />
      </a-form-item>
      <a-form-item class="formItem" label="计划状态">
        <a-input v-model:value="statusText" placeholder="如投放中、已暂停" style="width: 180px" allow-clear />
      </a-form-item>
      <a-form-item>
        <a-button type="primary" :disabled="loading" @click="search">搜索</a-button>
      </a-form-item>
    </a-form>
  </McpSheet>
</template>

<style scoped>
.pageHead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.pageTitle { font-size: 16px; font-weight: 600; }
.muted { color: #86909c; }
.formItem { margin-bottom: 10px; }
</style>
