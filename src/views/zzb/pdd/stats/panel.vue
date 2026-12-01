<script setup>
import { computed, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'
import ZzbRefresh from '@/components/zzb/ZzbRefresh.vue'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'
import AiSummary from '@/components/zzb/AiSummary.vue'
import { useAiSummary } from '@/composables/useAiSummary.js'

const connection = useConnectionStore()
const { text: aiText, loading: aiLoading, error: aiError, summarize } = useAiSummary()

// 左侧店铺选择勾选的店铺 ID：统计接口 shopIds 单次最多 5 家
const selectedShopIds = ref([])
const pickerReady = ref(false)

function onShopChange() {
  if (pickerReady.value) load()
}

function onPickerReady(ids) {
  pickerReady.value = true
  selectedShopIds.value = Array.isArray(ids) ? ids : []
  load()
}

// 日期范围的界面中文名（值是什么就不传，接口收到的是 these 值）
const dateOptions = [
  { label: '今日', value: 'today' },
  { label: '昨日', value: 'yesterday' },
  { label: '近7日', value: 'last7' },
  { label: '近30日', value: 'last30' },
]
const dateRange = ref('today')

// 汇总卡片：中文名 + 原字段名 + 颜色/前后缀，取自原生 shop_tongji 顶栏配置
const summaryCards = [
  { title: '访客数', key: 'visitor', color: '#1D2129', decimals: 0 },
  { title: '销售额', key: 'sale', color: '#3244DF', unit: '￥' },
  { title: '订单数', key: 'order', color: '#3244DF', decimals: 0 },
  { title: '推广花费 (元)', key: 'tuiguangfei', color: '#FF7D00', unit: '￥' },
  { title: '推广订单', key: 'orderNum', color: '#1D2129', decimals: 0 },
  { title: '推广ROI', key: 'promotionRoi', color: '#1D2129' },
  { title: '总退款额', key: 'refundPrice', color: '#FF2A00', unit: '￥' },
  { title: '退款额占比', key: 'refundRatio', color: '#1D2129', suffix: '%' },
]

// 表格列：中文表头 + 原字段名 + 对齐/颜色，取自原生 shop_tongji/table_info.js
const columns = [
  { title: '店铺名称', key: 'shopName', align: 'left', width: 200 },
  { title: '访客数', key: 'visitor', align: 'center' },
  { title: '订单数', key: 'order', align: 'center', color: '#3244DF' },
  { title: '销售额', key: 'sale', align: 'center', color: '#3244DF' },
  { title: '转化率', key: 'zhuanhuaRatio', align: 'center' },
  { title: '被访问商品数', key: 'goodsNum', align: 'center' },
  { title: '客单价', key: 'kedanPrice', align: 'center' },
  { title: '链接数', key: 'lianjieNum', align: 'center' },
  { title: '推广订单', key: 'orderNum', align: 'center' },
  { title: '推广花费', key: 'tuiguangfei', align: 'center', color: '#FF7D00' },
  { title: '推广ROI', key: 'promotionRoi', align: 'center' },
  { title: '成交花费', key: 'chengjiaofei', align: 'center' },
  { title: '推广费比', key: 'tuiguangfeiRatio', align: 'center' },
  { title: '退款订单', key: 'refundOrder', align: 'center' },
  { title: '退款金额', key: 'refundPrice', align: 'center', color: '#FF2A00' },
  { title: '退款比例', key: 'refundRatio', align: 'center' },
]

const moneyKeys = new Set(['sale', 'tuiguangfei', 'chengjiaofei', 'refundPrice', 'kedanPrice'])
const percentKeys = new Set(['zhuanhuaRatio', 'tuiguangfeiRatio', 'refundRatio'])
const intKeys = new Set(['visitor', 'order', 'goodsNum', 'lianjieNum', 'orderNum', 'refundOrder'])
const rows = ref([])
const summary = ref([])
const skipped = ref([])
const updatedAt = ref('')
const loading = ref(false)
const errorText = ref('')
const notice = ref('')

const summaryCardsView = computed(() => {
  const map = new Map(summary.value.map((item) => [item.title, item]))
  return summaryCards.map((card) => {
    const hit = map.get(card.title)
    const raw = hit ? hit.value : 0
    let shown
    if (card.decimals === 0) shown = Number(raw || 0).toFixed(0)
    else shown = typeof raw === 'number' ? raw.toFixed(2) : (raw ?? '0.00')
    return { ...card, display: `${card.unit || ''}${shown}${card.suffix || ''}` }
  })
})

const noDataTip = computed(() => {
  if (rows.value.length) return ''
  const label = dateOptions.find((item) => item.value === dateRange.value)?.label || ''
  return `暂无「${label}」的数据，请确认店铺在线且已开通商品管理功能包`
})

async function call(tool, args) {
  const token = await connection.ensureZzbToken()
  if (!token) throw new Error(connection.zzbMessage || '请先打开并登录至尊宝。')
  const data = await callZzbTool(tool, args || {}, token)
  if (data?.ok === false) throw new Error(data.message || '调用失败')
  return data
}

function formatNow() {
  const now = new Date()
  const pad = (v) => String(v).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

async function load() {
  if (!connection.zzbOnline) {
    errorText.value = connection.zzbMessage || '至尊宝没有连上。'
    return
  }
  if (!selectedShopIds.value.length) {
    rows.value = []
    summary.value = []
    skipped.value = []
    errorText.value = ''
    notice.value = '请在左侧「店铺选择」里勾选要查询的店铺（最多 5 家）'
    return
  }
  loading.value = true
  errorText.value = ''
  notice.value = ''
  try {
    // dateRange 传 today/yesterday/last7/last30；shopIds 为左侧勾选的店铺
    const data = await call('get_pdd_shop_statistics', {
      dateRange: dateRange.value,
      shopIds: selectedShopIds.value,
    })
    const result = data.data || {}
    rows.value = Array.isArray(result.rows) ? result.rows : []
    summary.value = Array.isArray(result.summary) ? result.summary : []
    skipped.value = Array.isArray(result.skippedShops) ? result.skippedShops : []
    updatedAt.value = formatNow()
    if (result.dateRange && !dateOptions.some((item) => item.value === result.dateRange)) {
      notice.value = `接口回报的日期范围：${result.dateRange}`
    }
    summarize({
      feature: '拼多多店铺统计',
      tool: 'get_pdd_shop_statistics',
      args: { dateRange: dateRange.value, shopIds: selectedShopIds.value },
      data: result,
    })
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '加载店铺统计失败'
  } finally {
    loading.value = false
  }
}

function switchRange(value) {
  dateRange.value = value
  load()
}

function text(value) {
  if (value == null || value === '') return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function display(col, record) {
  const raw = record[col.key]
  if (raw == null || raw === '') return '—'
  const num = Number(raw)
  if (!Number.isFinite(num)) return text(raw)
  if (moneyKeys.has(col.key)) return num.toFixed(2)
  if (percentKeys.has(col.key)) return `${num}%`
  if (intKeys.has(col.key)) return String(Math.round(num))
  return String(raw)
}

function cellStyle(col, record) {
  const style = { textAlign: col.align || 'center' }
  if (col.color && record[col.key] != null && record[col.key] !== '') style.color = col.color
  return style
}
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="shop_stats">
      <ZzbShopPicker
        v-model="selectedShopIds"
        :max="5"
        storage-key="zzb-pdd-shop-picker"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="shop_stats_main">
      <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
      <div class="data_sum_card">
        <div class="sum_head">
          <span class="sum_title">店铺经营总览</span>
          <div class="sum_tools">
            <a-radio-group :value="dateRange" :disabled="loading" button-style="solid" size="small" @update:value="switchRange">
              <a-radio-button v-for="item in dateOptions" :key="item.value" :value="item.value">{{ item.label }}</a-radio-button>
            </a-radio-group>
            <ZzbRefresh :update-time="updatedAt" :disabled="loading" @click="load" />
          </div>
        </div>
        <div class="sum_grid">
          <div v-for="card in summaryCardsView" :key="card.title" class="sum_item">
            <span class="sum_label">{{ card.title }}</span>
            <strong class="sum_value" :style="{ color: card.color }">{{ card.display }}</strong>
          </div>
        </div>
      </div>

      <div class="table_card">
        <div class="table_head">
          <span class="table_title">店铺统计列表</span>
        </div>
        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
        <p v-if="notice" class="ok-line">{{ notice }}</p>
        <p v-if="skipped.length" class="skipTip">
          已跳过 {{ skipped.length }} 家：{{ skipped.map((item) => `${item.shopName || item.shopId}（${item.reason || ''}）`).join('；') }}
        </p>

        <a-spin :spinning="loading">
          <div v-if="rows.length" class="table-wrap">
            <table>
              <thead>
                <tr><th v-for="col in columns" :key="col.key">{{ col.title }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="(record, index) in rows" :key="record.shopId || index">
                  <td v-for="col in columns" :key="col.key" :style="cellStyle(col, record)">{{ display(col, record) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="emptyTip">{{ noDataTip }}</div>
        </a-spin>
      </div>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.shop_stats { display: flex; flex-direction: row; align-items: flex-start; gap: 16px; }
.shop_stats_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }

.data_sum_card {
  border-radius: 8px;
  padding: 16px;
  background: #f5f8ff url('https://static2.zzbtool.com/static/zzb_client/data_management_header_data_view_bg.png') no-repeat right top;
  background-size: auto 100%;
}
.sum_head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.sum_title { font-size: 14px; font-weight: 600; color: #1d2129; }
.sum_tools { display: flex; align-items: center; gap: 12px; }
.sum_grid { display: flex; flex-wrap: wrap; gap: 12px 32px; }
.sum_item { display: flex; flex-direction: column; gap: 4px; min-width: 120px; }
.sum_label { font-size: 12px; color: #86909c; }
.sum_value { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }

.table_card { border-radius: 8px; padding: 16px; background: #fff; }
.table_head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.table_title { font-size: 14px; font-weight: 600; color: #1d2129; }

.table-wrap { overflow: auto; }
table { width: max-content; min-width: 100%; border-collapse: collapse; }
th, td { padding: 12px 16px; border: 1px solid #f0f0f0; font-size: 13px; white-space: nowrap; }
th { background: #f8f8f8; font-weight: 500; color: #1d2129; text-align: center; }
tbody tr:hover td { background: #f7f8fa; }

.warn { margin: 0 0 8px; padding: 4px 8px; border-radius: 3px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.ok-line { margin: 0 0 8px; color: #86909c; }
.skipTip { margin: 0 0 8px; color: #ff7d00; font-size: 12px; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
</style>
