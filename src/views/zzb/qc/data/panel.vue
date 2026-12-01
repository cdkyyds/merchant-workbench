<script setup>
import { computed, ref, watch } from 'vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

const props = defineProps({
  shop: { type: Object, default: null },
  mode: { type: String, default: 'promotion' },
})

const ranges = [
  { id: 'today', label: '今日' },
  { id: 'yesterday', label: '昨日' },
  { id: 'last7', label: '近7日' },
  { id: 'last30', label: '近30日' },
]
const bids = [
  { id: 'all', label: '全部总览' },
  { id: 'volume', label: '放量投放' },
  { id: 'cost', label: '控成本投放' },
]

const connection = useConnectionStore()
const range = ref('today')
const startDate = ref('')
const endDate = ref('')
const bidNote = ref('')
const loading = ref(false)
const errorText = ref('')
const payload = ref(null)

const toolName = computed(() => (props.mode === 'overall' ? 'get_qc_overall_promotion_data' : 'get_qc_promotion_data'))
const data = computed(() => payload.value?.data || {})
const labels = computed(() => data.value.metricLabels || {})
const metricKeys = computed(() => Object.keys(labels.value))
const rows = computed(() => (Array.isArray(data.value.list) ? data.value.list : []))
const balance = computed(() => data.value.totalBalance || {})
const total = computed(() => data.value.total || {})

function money(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `¥${number.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function metricText(key, value) {
  if (value == null || value === '') return '—'
  const number = Number(value)
  if (!Number.isFinite(number)) return String(value)
  if (/count/.test(key) && !/rate/.test(key)) return number.toLocaleString('zh-CN')
  if (/rate/.test(key)) return `${number.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
  return money(number)
}

function pickRange(id) {
  range.value = id
  startDate.value = ''
  endDate.value = ''
}

function pickBid(id) {
  bidNote.value = id === 'all' ? '' : '放量投放和控成本投放要在至尊宝原页面切换。这里的查询固定为全部总览。'
}

async function load() {
  if (!connection.zzbOnline) {
    errorText.value = connection.zzbMessage || '至尊宝没有连上。'
    payload.value = null
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const args = {}
    if (startDate.value && endDate.value) {
      args.startDate = startDate.value
      args.endDate = endDate.value
    } else {
      args.dateRange = range.value
    }
    if (props.shop?.aavid) args.aavid = props.shop.aavid
    const outcome = await callZzbTool(toolName.value, args, connection.zzbToken)
    payload.value = outcome
    if (outcome?.ok === false) errorText.value = outcome.message || '查询失败'
  } catch (error) {
    payload.value = null
    errorText.value = error instanceof Error ? error.message : '查询失败'
  } finally {
    loading.value = false
  }
}

watch(() => [props.shop?.aavid, range.value, startDate.value, endDate.value, props.mode, connection.zzbOnline], load, { immediate: true })
</script>

<template>
  <section class="qc-data">
    <div class="balance-card">
      <div>
        <p>账户总余额（元）</p>
        <strong>{{ balance.totalBalance == null ? '—' : money(balance.totalBalance) }}</strong>
        <span>账户总余额（元）= 可用余额（元）+ 不可用余额（元）</span>
      </div>
      <div class="balance-split">
        <p>
          <span>可用余额（元）</span>
          <strong>{{ money(balance.totalValidBalance) }}</strong>
          <span>= 非赠款可用余额 {{ money(balance.nonGrantValidBalance) }} + 赠款可用余额 {{ money(balance.grantValidBalance) }}</span>
        </p>
        <p>
          <span>不可用余额（元）</span>
          <strong>{{ money(balance.totalNonValidBalance) }}</strong>
          <span>= 冻结余额 {{ money(balance.frozenBalance) }} + 下单占用 {{ money(balance.orderBalance) }}</span>
        </p>
      </div>
    </div>

    <div class="qc-toolbar">
      <div v-if="mode === 'promotion'" class="bid-switch" role="group" aria-label="投放方式">
        <button
          v-for="item in bids"
          :key="item.id"
          type="button"
          :class="{ active: item.id === 'all' }"
          :aria-pressed="item.id === 'all'"
          @click="pickBid(item.id)"
        >
          {{ item.label }}
        </button>
      </div>
      <div class="date-switch" role="group" aria-label="日期">
        <button
          v-for="item in ranges"
          :key="item.id"
          type="button"
          :class="{ active: range === item.id && !(startDate && endDate) }"
          :aria-pressed="range === item.id && !(startDate && endDate)"
          @click="pickRange(item.id)"
        >
          {{ item.label }}
        </button>
        <label>开始<input v-model="startDate" type="date" /></label>
        <label>结束<input v-model="endDate" type="date" /></label>
        <button type="button" class="ghost" :disabled="loading" @click="load">{{ loading ? '查询中' : '刷新' }}</button>
      </div>
    </div>
    <p v-if="bidNote" class="hint">{{ bidNote }}</p>
    <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
    <p v-else-if="data.note" class="warn">{{ data.note }}</p>
    <p v-else-if="loading" class="status">正在获取千川账号数据，请耐心等待</p>

    <div v-if="metricKeys.length" class="metric-grid">
      <article v-for="key in metricKeys" :key="key">
        <span>{{ labels[key] }}</span>
        <strong>{{ metricText(key, total[key]) }}</strong>
      </article>
    </div>

    <div class="table-wrap zzb-sheet">
      <table>
        <thead>
          <tr>
            <th>千川账号信息</th>
            <th>店铺</th>
            <th>账号总余额</th>
            <th>可用余额</th>
            <th>不可用余额</th>
            <th v-for="key in metricKeys" :key="key">{{ labels[key] }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!rows.length">
            <td :colspan="5 + metricKeys.length">没有查到千川账号数据</td>
          </tr>
          <tr v-for="row in rows" :key="row.aavid || row.qcShopName">
            <td class="name">{{ row.qcShopName || '—' }}</td>
            <td>{{ row.shopName || '—' }}</td>
            <td>{{ money(row.balance?.totalBalance) }}</td>
            <td>{{ money(row.balance?.totalValidBalance) }}</td>
            <td>{{ money(row.balance?.totalNonValidBalance) }}</td>
            <td v-for="key in metricKeys" :key="key">{{ metricText(key, row.metrics?.[key]) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.qc-data { display: grid; gap: 12px; margin-top: 12px; }
.balance-card {
  display: grid;
  gap: 12px;
  padding: 16px;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  background: #f7f8ff;
}
.balance-card p { margin: 0; color: #86909c; }
.balance-card strong { display: block; margin: 4px 0; color: #1d2129; font-size: 24px; font-variant-numeric: tabular-nums; }
.balance-split { display: grid; gap: 8px; }
.balance-split p { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; }
.balance-split strong { margin: 0; color: #3244df; font-size: 16px; }
.qc-toolbar { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; }
.bid-switch, .date-switch { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
.bid-switch button, .date-switch button {
  height: 32px;
  padding: 0 12px;
  border: 1px solid #e5e6eb;
  border-radius: 3px;
  background: #fff;
  color: #1d2129;
}
.bid-switch button.active, .date-switch button.active { border-color: #3244df; color: #3244df; background: #f2f3ff; }
.date-switch label { display: grid; gap: 4px; color: #86909c; font-size: 12px; }
.metric-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; }
.metric-grid article { padding: 12px; border: 1px solid #e5e6eb; border-radius: 8px; background: #fff; }
.metric-grid span { color: #86909c; font-size: 12px; }
.metric-grid strong { display: block; margin-top: 6px; color: #1d2129; font-size: 18px; font-variant-numeric: tabular-nums; }
</style>
