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

// 左侧店铺选择勾选的店铺 ID：资产接口 shopIds 单次最多 5 家
const selectedShopIds = ref([])
const pickerReady = ref(false)

// 勾选的店铺发生变化时重新查询
function onShopChange() {
  if (pickerReady.value) load()
}

// 汇总卡片：中文名 + 原字段名 + 数值颜色/前缀后缀，取自至尊宝原生 store_assets 顶栏配置
const summaryCards = [
  { title: '待签收货款', key: 'notPayOrderAmount', color: '#FF7D00', unit: '￥' },
  { title: '可提现金额', key: 'canUseBalance', color: '#00B42A', unit: '￥' },
  { title: '最近提现金额', key: 'tixianPrice', color: '#1D2129', unit: '￥' },
  { title: '店铺保证金', key: 'depositAmount', color: '#1D2129', unit: '￥' },
  { title: '活动保证金', key: 'activeDepositAmount', color: '#1D2129', unit: '￥' },
]

// 表格列：中文表头 + 原字段名 + 对齐/颜色，取自原生 table_info.js
const moneyKeys = new Set(['notPayOrderAmount', 'canUseBalance', 'yingxiaoBalance', 'depositAmount', 'activeDepositAmount', 'tixianPrice', 'frozenBalance'])

const columns = [
  { title: '店铺名称', key: 'shopName', align: 'left', width: 200 },
  { title: '开店时间', key: 'openTime', align: 'center' },
  { title: '主营类目', key: 'category', align: 'center' },
  { title: '待签收货款', key: 'notPayOrderAmount', align: 'center', color: '#FF7D00', money: true },
  { title: '可提现金额', key: 'canUseBalance', align: 'center', color: '#00B42A', money: true },
  { title: '营销账户', key: 'yingxiaoBalance', align: 'center', money: true },
  { title: '店铺保证金', key: 'depositAmount', align: 'center', money: true },
  { title: '活动保证金', key: 'activeDepositAmount', align: 'center', money: true },
  { title: '提现账户', key: 'tixianUser', align: 'center' },
  { title: '最近提现', key: 'tixianPrice', align: 'center', money: true },
  { title: '操作', key: 'operation', align: 'center', width: 100 },
]

const rows = ref([])
const summary = ref([])
const skipped = ref([])
const updatedAt = ref('')
const loading = ref(false)
const errorText = ref('')
const notice = ref('')

// 汇总接口只返回 title/value/unit，这里按原生配置补上颜色和后缀，保证与客户端观感一致
const summaryCardsView = computed(() => {
  const map = new Map(summary.value.map((item) => [item.title, item]))
  return summaryCards.map((card) => {
    const hit = map.get(card.title)
    const num = Number(hit ? hit.value : 0)
    return { ...card, display: `${card.unit}${Number.isFinite(num) ? num.toFixed(2) : '0.00'}` }
  })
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
  // 没有任何可查询店铺时不必调接口（接口会报「有效店铺超过 5 家」或返回空）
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
    // shopIds 为左侧勾选的店铺；接口只统计「在线 + 商品管理功能包有效」的店铺，其余进入 skippedShops
    const data = await call('get_pdd_store_assets', { shopIds: selectedShopIds.value })
    const result = data.data || {}
    rows.value = Array.isArray(result.rows) ? result.rows : []
    summary.value = Array.isArray(result.summary) ? result.summary : []
    skipped.value = Array.isArray(result.skippedShops) ? result.skippedShops : []
    updatedAt.value = formatNow()
    if (!rows.value.length) notice.value = data.message || '暂无数据，请确认店铺已登录且开通商品管理功能包。'
    summarize({
      feature: '店铺资产',
      tool: 'get_pdd_store_assets',
      args: { shopIds: selectedShopIds.value },
      data: result,
    })
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '加载店铺资产失败'
  } finally {
    loading.value = false
  }
}

function text(value) {
  if (value == null || value === '') return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function display(col, record) {
  const raw = record[col.key]
  if (raw == null || raw === '') return '—'
  if (col.money) {
    const num = Number(raw)
    return Number.isFinite(num) ? num.toFixed(2) : String(raw)
  }
  if (col.key === 'tixianUser' && Number(raw) === 0) return '未绑卡'
  return text(raw)
}

function cellStyle(col, record) {
  const style = { textAlign: col.align || 'center' }
  if (col.color && record[col.key] != null && record[col.key] !== '') style.color = col.color
  return style
}

async function goWithdraw(record) {
  notice.value = ''
  errorText.value = ''
  try {
    const data = await call('open_pdd_shop_backend', { shopId: record.shopId })
    notice.value = data.data?.opened
      ? `已打开「${record.shopName || record.shopId}」的店铺后台，请到收银台提现。`
      : (data.message || '店铺登录已失效，请在至尊宝客户端重新登录。')
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '没有打开后台'
  }
}

// 店铺列表加载完成 / 落库勾选校正后，第一次拿到勾选结果再查询
function onPickerReady(ids) {
  pickerReady.value = true
  selectedShopIds.value = Array.isArray(ids) ? ids : []
  load()
}

</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="store_assets">
      <ZzbShopPicker
        v-model="selectedShopIds"
        :max="5"
        storage-key="zzb-pdd-shop-picker"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="store_assets_main">
      <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
      <div class="data_sum_card">
        <div class="sum_head">
          <span class="sum_title">店铺资产总览</span>
          <ZzbRefresh :update-time="updatedAt" :disabled="loading" @click="load" />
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
          <span class="table_title">店铺资产列表</span>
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
                  <td v-for="col in columns" :key="col.key" :style="cellStyle(col, record)">
                    <a v-if="col.key === 'operation'" class="link" @click="goWithdraw(record)">去提现</a>
                    <template v-else>{{ display(col, record) }}</template>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="emptyTip">暂无数据，请确认店铺在线并已开通商品管理功能包</div>
        </a-spin>
      </div>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.store_assets { display: flex; flex-direction: row; align-items: flex-start; gap: 16px; }
.store_assets_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }

.data_sum_card {
  border-radius: 8px;
  padding: 16px;
  background: #f5f8ff url('https://static2.zzbtool.com/static/zzb_client/data_management_header_data_view_bg.png') no-repeat right top;
  background-size: auto 100%;
}
.sum_head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.sum_title { font-size: 14px; font-weight: 600; color: #1d2129; }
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

.link { color: #3244df; cursor: pointer; }
.link:hover { text-decoration: underline; }
.warn { margin: 0 0 8px; padding: 4px 8px; border-radius: 3px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.ok-line { margin: 0 0 8px; color: #86909c; }
.skipTip { margin: 0 0 8px; color: #ff7d00; font-size: 12px; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
</style>
