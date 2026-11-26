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

const selectedShopIds = ref([])
const pickerReady = ref(false)
const dateRange = ref('last7')
const promotionType = ref('all')
const loading = ref(false)
const errorText = ref('')
const notice = ref('')
const updatedAt = ref('')
const report = ref(null)
const balance = ref(null)

// 与源页面「推广统计」三个页签一致
const typeOptions = [
  { label: '全部', value: 'all' },
  { label: '稳定成本推广', value: 'stable_cost' },
  { label: '全店托管', value: 'full_store' },
]
const dateOptions = [
  { label: '今日', value: 'today' },
  { label: '昨日', value: 'yesterday' },
  { label: '近7日', value: 'last7' },
  { label: '近30日', value: 'last30' },
]

// 顶部总览卡片：账户总余额 + 源页面主页关键指标
const cards = computed(() => {
  const m = report.value?.metrics || {}
  const b = balance.value?.balance || {}
  return [
    { title: '账户总余额', color: Number(b.totalBalance) < 0 ? '#FF2A00' : '#3244DF', display: `￥${money(b.totalBalance)}` },
    { title: '成交花费（元）', color: '#FF7D00', display: money(m.orderSpend) },
    { title: '实际花费（元）', color: '#FF7D00', display: money(m.actualSpend) },
    { title: '总花费（元）', color: '#FF7D00', display: money(m.spend) },
    { title: '净交易额（元）', color: '#3244DF', display: money(m.netGmvAmount) },
    { title: '净实际投产比', color: '#1D2129', display: num(m.orderSpendNetRoi) },
    { title: '净成交笔数', color: '#1D2129', display: num(m.netOrderNum) },
    { title: '每笔净成交花费（元）', color: '#1D2129', display: money(m.orderSpendNetCostPerOrder) },
  ]
})

// 明细列：取自源页面 table_info.js 的展开列
const columns = [
  { title: '净交易额占比', key: 'netGmvRate', suffix: '%' },
  { title: '退款豁免率', key: 'refundImmunityRate', suffix: '%' },
  { title: '结算金额', key: 'settlementAmount', money: true },
  { title: '曝光量', key: 'impression' },
  { title: '点击量', key: 'click' },
  { title: '点击率', key: 'ctr', suffix: '%' },
  { title: '转化率', key: 'cvr', suffix: '%' },
  { title: '成交金额', key: 'gmv', money: true },
  { title: '直接成交金额', key: 'directGmv', money: true },
  { title: '间接成交金额', key: 'indirectGmv', money: true },
  { title: '成交笔数', key: 'orderNum' },
  { title: '每笔成交花费', key: 'costPerOrder', money: true },
  { title: '客单价', key: 'avgPayAmount', money: true },
  { title: '统一投产比', key: 'orderSpendRoiUnified' },
  { title: '退款率', key: 'refundRate', suffix: '%' },
]

function money(value) {
  if (value == null || value === '') return '0.00'
  const n = Number(value)
  return Number.isFinite(n) ? n.toFixed(2) : String(value)
}
function num(value) {
  if (value == null || value === '') return '—'
  const n = Number(value)
  return Number.isFinite(n) ? String(Number(n.toFixed(3))) : String(value)
}
function rangeLabel() {
  return report.value?.dateRange || ''
}

async function call(tool, args) {
  const token = await connection.ensureZzbToken()
  if (!token) throw new Error(connection.zzbMessage || '请先打开并登录小尊宝。')
  const data = await callZzbTool(tool, args || {}, token)
  if (data?.ok === false) throw new Error(data.message || '调用失败')
  return data
}

function now() {
  const d = new Date()
  const p = (v) => String(v).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

async function load() {
  if (!connection.zzbOnline) {
    errorText.value = connection.zzbMessage || '小尊宝没有连上。'
    return
  }
  const shopId = selectedShopIds.value[0]
  if (!shopId) {
    report.value = null
    balance.value = null
    notice.value = '请在左侧「店铺选择」里勾选一家店铺'
    return
  }
  loading.value = true
  errorText.value = ''
  notice.value = ''
  try {
    const args = { shopId, dateRange: dateRange.value, promotionType: promotionType.value }
    const [reportData, balanceData] = await Promise.all([
      call('get_pdd_promotion_report', args),
      call('get_pdd_promotion_account_balance', { shopId }),
    ])
    report.value = reportData.data || {}
    balance.value = balanceData.data || {}
    updatedAt.value = now()
    summarize({ feature: '拼多多推广统计', tool: 'get_pdd_promotion_report', args, data: report.value })
  } catch (error) {
    errorText.value = friendly(error) || '加载推广统计失败'
  } finally {
    loading.value = false
  }
}

function friendly(error) {
  const msg = error instanceof Error ? error.message : String(error || '')
  if (msg.includes('未知工具')) {
    return '当前小尊宝客户端版本没有推广统计工具（get_pdd_promotion_report），请使用包含直通车 MCP 的客户端构建（feature/直通车MCP 分支）'
  }
  return msg
}

function onShopChange() {
  if (pickerReady.value) load()
}
function onPickerReady(ids) {
  pickerReady.value = true
  selectedShopIds.value = Array.isArray(ids) ? ids : []
  load()
}
function switchRange(value) {
  dateRange.value = value
  load()
}
function switchType(value) {
  promotionType.value = value
  load()
}
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="car_stats">
      <ZzbShopPicker
        v-model="selectedShopIds"
        :max="1"
        storage-key="zzb-pdd-car-shop-picker"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="car_stats_main">
        <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
        <div class="data_sum_card">
          <div class="sum_head">
            <span class="sum_title">推广统计总览</span>
            <div class="sum_tools">
              <span v-if="rangeLabel()" class="range_tip">{{ rangeLabel() }}</span>
              <a-radio-group :value="dateRange" :disabled="loading" button-style="solid" size="small" @update:value="switchRange">
                <a-radio-button v-for="item in dateOptions" :key="item.value" :value="item.value">{{ item.label }}</a-radio-button>
              </a-radio-group>
              <ZzbRefresh :update-time="updatedAt" :disabled="loading" @click="load" />
            </div>
          </div>
          <div class="sum_grid">
            <div v-for="card in cards" :key="card.title" class="sum_item">
              <span class="sum_label">{{ card.title }}</span>
              <strong class="sum_value" :style="{ color: card.color }">{{ card.display }}</strong>
            </div>
          </div>
        </div>

        <div class="table_card">
          <div class="table_head">
            <span class="table_title">推广明细</span>
            <a-radio-group :value="promotionType" :disabled="loading" size="small" button-style="solid" @update:value="switchType">
              <a-radio-button v-for="item in typeOptions" :key="item.value" :value="item.value">{{ item.label }}</a-radio-button>
            </a-radio-group>
          </div>
          <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
          <p v-if="notice" class="ok-line">{{ notice }}</p>
          <a-spin :spinning="loading">
            <div v-if="report" class="table-wrap">
              <table>
                <thead>
                  <tr><th v-for="col in columns" :key="col.key">{{ col.title }}</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td v-for="col in columns" :key="col.key">
                      {{ col.money ? money(report.metrics?.[col.key]) : num(report.metrics?.[col.key]) }}{{ col.suffix && report.metrics?.[col.key] != null ? col.suffix : '' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="emptyTip">暂无可展示的推广数据，请确认店铺在线、已开通直通车功能包</div>
          </a-spin>
          <p v-if="report?.unit" class="unit_tip">{{ report.unit }}</p>
        </div>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.car_stats { display: flex; flex-direction: row; align-items: flex-start; gap: 16px; }
.car_stats_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.data_sum_card {
  border-radius: 8px;
  padding: 16px;
  background: #f5f8ff url('https://static2.zzbtool.com/static/zzb_client/data_management_header_data_view_bg.png') no-repeat right top;
  background-size: auto 100%;
}
.sum_head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.sum_title { font-size: 14px; font-weight: 600; color: #1d2129; }
.sum_tools { display: flex; align-items: center; gap: 12px; }
.range_tip { font-size: 12px; color: #86909c; }
.sum_grid { display: flex; flex-wrap: wrap; gap: 12px 32px; }
.sum_item { display: flex; flex-direction: column; gap: 4px; min-width: 120px; }
.sum_label { font-size: 12px; color: #86909c; }
.sum_value { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.table_card { border-radius: 8px; padding: 16px; background: #fff; }
.table_head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.table_title { font-size: 14px; font-weight: 600; color: #1d2129; }
.table-wrap { overflow: auto; }
table { width: max-content; min-width: 100%; border-collapse: collapse; }
th, td { padding: 12px 16px; border: 1px solid #f0f0f0; font-size: 13px; white-space: nowrap; text-align: center; }
th { background: #f8f8f8; font-weight: 500; color: #1d2129; }
.warn { margin: 0 0 8px; padding: 4px 8px; border-radius: 3px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.ok-line { margin: 0 0 8px; color: #86909c; }
.unit_tip { margin: 8px 0 0; color: #86909c; font-size: 12px; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
</style>
