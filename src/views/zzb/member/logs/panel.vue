<script setup>
import { computed, ref } from 'vue'
import McpSheet from '@/components/zzb/McpSheet.vue'
import { useZzbCall } from '@/composables/useZzbCall.js'

const props = defineProps({
  kind: { type: String, default: 'credit' },
})

const useOptions = [
  { label: '全部', value: 0 },
  { label: '视频自动发布', value: 76 },
  { label: '视频采集', value: 82 },
  { label: '负向AI申诉', value: 1201 },
]
const columns = [
  { title: '时间', dataIndex: 'createTime', key: 'createTime' },
  { title: '内容', dataIndex: 'content', key: 'content' },
  { title: '变动', dataIndex: 'amount', key: 'amount' },
  { title: '类型', dataIndex: 'typeText', key: 'typeText' },
]

const { loading, errorText, call } = useZzbCall()
const startTime = ref('')
const endTime = ref('')
const keyword = ref('')
const useType = ref(0)
const rows = ref([])
const notice = ref('')
const title = computed(() => (props.kind === 'power' ? '算力日志' : '积分日志'))

async function search() {
  const tool = props.kind === 'power' ? 'list_power_logs' : 'list_credit_logs'
  const args = {}
  if (startTime.value) args.startTime = startTime.value
  if (endTime.value) args.endTime = endTime.value
  if (props.kind === 'power') args.useType = useType.value
  else if (keyword.value.trim()) args.keyword = keyword.value.trim()
  const result = await call(tool, args)
  rows.value = result?.data?.list || []
  notice.value = result ? `共 ${result.data?.total ?? 0} 条` : ''
}
</script>

<template>
  <McpSheet :columns="columns" :rows="rows" :loading="loading" :error-text="errorText" :notice="notice">
    <div class="pageHead"><span class="pageTitle">{{ title }}</span></div>
    <a-form layout="inline" :colon="false">
      <a-form-item class="formItem" label="开始日期">
        <a-date-picker v-model:value="startTime" value-format="YYYY-MM-DD" />
      </a-form-item>
      <a-form-item class="formItem" label="结束日期">
        <a-date-picker v-model:value="endTime" value-format="YYYY-MM-DD" />
      </a-form-item>
      <a-form-item v-if="kind === 'credit'" class="formItem" label="关键字">
        <a-input v-model:value="keyword" placeholder="日志内容" allow-clear />
      </a-form-item>
      <a-form-item v-else class="formItem" label="使用类型">
        <a-select v-model:value="useType" :options="useOptions" style="width: 160px" />
      </a-form-item>
      <a-form-item>
        <a-button type="primary" :disabled="loading" @click="search">搜索</a-button>
      </a-form-item>
    </a-form>
  </McpSheet>
</template>

<style scoped>
.pageHead { margin-bottom: 12px; }
.pageTitle { font-size: 16px; font-weight: 600; }
.formItem { margin-bottom: 10px; }
</style>
