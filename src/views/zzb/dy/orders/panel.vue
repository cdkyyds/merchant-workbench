<script setup>
import { computed, onMounted, ref } from 'vue'
import McpSheet from '@/components/zzb/McpSheet.vue'
import ZzbSearchMore from '@/components/zzb/ZzbSearchMore.vue'
import AiSummary from '@/components/zzb/AiSummary.vue'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import { useAiSummary } from '@/composables/useAiSummary.js'

const orderStatusOptions = [
  { label: '全部', value: '全部' },
  { label: '待支付', value: '待支付' },
  { label: '待发货', value: '待发货' },
  { label: '已发货', value: '已发货' },
  { label: '已完成', value: '已完成' },
  { label: '已关闭', value: '已关闭' },
]
const shipOptions = ['超时未发货及揽收', '24h内需发货及揽收', '48h内需发货及揽收', '今日需发货及揽收', '三天内需发货及揽收']
  .map((label) => ({ label, value: label }))
const packageOptions = ['即将揽收超时', '揽收超时', '揽收严重超时', '即将发运超时', '发运超时', '发运严重超时', '即将中转超时', '中转超时', '配送超时', '派签超时', '疑似遗失', '拦截返件']
  .map((label) => ({ label, value: label }))

const { loading, errorText, call } = useZzbCall()
const { text: aiText, loading: aiLoading, error: aiError, summarize } = useAiSummary()
const orderStatus = ref('待发货')
const expectShipTime = ref([])
const packageException = ref([])
const orderTime = ref([])
const orderIds = ref('')
const productIds = ref('')
const waybillIds = ref('')
const shopName = ref('')
const showMore = ref(false)
const data = ref(null)

const columns = computed(() => (data.value?.columns || []).map((title) => ({ title, dataIndex: title, key: title })))
const rows = computed(() => data.value?.rows || [])
const notice = computed(() => {
  const scope = data.value?.scope
  if (!scope) return ''
  return `订单状态：${scope.订单状态 || '—'}　更新时间：${scope.更新时间 || '—'}　共 ${data.value?.total ?? 0} 条`
})

function args(reload) {
  const query = {}
  if (orderStatus.value && orderStatus.value !== '全部') query.orderStatus = orderStatus.value
  if (expectShipTime.value.length) query.expectShipTime = expectShipTime.value
  if (packageException.value.length) query.packageException = packageException.value
  if (orderTime.value?.[0]) query.orderTimeStart = orderTime.value[0]
  if (orderTime.value?.[1]) query.orderTimeEnd = orderTime.value[1]
  const orders = splitList(orderIds.value)
  const products = splitList(productIds.value)
  const ways = splitList(waybillIds.value)
  if (orders.length) query.orderIds = orders
  if (products.length) query.productIds = products
  if (ways.length) query.waybillIds = ways
  if (shopName.value.trim()) query.shopName = shopName.value.trim()
  if (reload) query.reload = true
  return query
}

async function search(reload = false) {
  const result = await call('query_dy_on_sale_orders', args(reload))
  if (result) {
    data.value = result.data
    summarize({ feature: '抖店售中管理', tool: 'query_dy_on_sale_orders', args: args(reload), data: result.data })
  }
}

function reset() {
  orderStatus.value = '待发货'
  expectShipTime.value = []
  packageException.value = []
  orderTime.value = []
  orderIds.value = ''
  productIds.value = ''
  waybillIds.value = ''
  shopName.value = ''
}
onMounted(() => search())
</script>

<template>
  <McpSheet :columns="columns" :rows="rows" :loading="loading" :error-text="errorText" :notice="notice">
    <template #ai>
      <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
    </template>
    <div class="pageHead">
      <span class="pageTitle">售中管理</span>
      <a-space>
        <span class="muted">订单状态</span>
        <a-select v-model:value="orderStatus" :options="orderStatusOptions" size="small" style="width: 96px" :bordered="false" />
        <a-button type="primary" :disabled="loading" @click="search(true)">加载数据</a-button>
      </a-space>
    </div>
    <a-form layout="inline" :colon="false">
      <a-form-item class="formItem" label="所属店铺">
        <a-input v-model:value="shopName" placeholder="店铺名称" style="width: 234px" allow-clear />
      </a-form-item>
      <a-form-item class="formItem" label="承诺发货">
        <a-select v-model:value="expectShipTime" mode="multiple" :max-tag-count="1" placeholder="全部" style="width: 234px" allow-clear :options="shipOptions" />
      </a-form-item>
      <a-form-item class="formItem" label="包裹异常">
        <a-select v-model:value="packageException" mode="multiple" :max-tag-count="1" placeholder="全部" style="width: 234px" allow-clear :options="packageOptions" />
      </a-form-item>
      <a-form-item class="formItem" label="下单时间">
        <a-range-picker v-model:value="orderTime" value-format="YYYY-MM-DD" style="width: 234px" />
      </a-form-item>
      <a-form-item class="formItem" label="订单编号">
        <ZzbSearchMore input-placeholder="请输入订单编号" text-input-placeholder="一行一个订单编号" :text="orderIds" @change-search-str="orderIds = $event" />
      </a-form-item>
      <a-form-item v-show="showMore" class="formItem" label="商品ID">
        <ZzbSearchMore input-placeholder="请输入商品ID" text-input-placeholder="一行一个商品ID" :text="productIds" @change-search-str="productIds = $event" />
      </a-form-item>
      <a-form-item v-show="showMore" class="formItem" label="运单编号">
        <ZzbSearchMore input-placeholder="请输入运单编号" text-input-placeholder="一行一个运单编号" :text="waybillIds" @change-search-str="waybillIds = $event" />
      </a-form-item>
      <a-form-item>
        <a-space>
          <a-button type="primary" :disabled="loading" @click="search(false)">搜索</a-button>
          <a-button :disabled="loading" @click="reset">重置</a-button>
          <a-button type="link" @click="showMore = !showMore">{{ showMore ? '收起' : '展开' }}</a-button>
        </a-space>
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
