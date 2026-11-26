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
const loading = ref(false)
const errorText = ref('')
const notice = ref('')
const updatedAt = ref('')
const flow = ref(null)

const dateOptions = [
  { label: '今日', value: 'today' },
  { label: '昨日', value: 'yesterday' },
  { label: '近7日', value: 'last7' },
  { label: '近30日', value: 'last30' },
]

// 列与源页面 tuiguang_liushui/table_info.js 一致
const columns = [
  { title: '店铺订单量', key: 'orderNum', group: 'business' },
  { title: '店铺销售额', key: 'sales', group: 'business', money: true, color: '#FF7D00' },
  { title: '店铺转化率', key: 'conversionRate', group: 'business', suffix: '%' },
  { title: '推广费用', key: 'spend', group: 'promotion', money: true, color: '#FF7D00' },
  { title: '费比', key: 'feeRatio', group: 'promotion', suffix: '%' },
  { title: '店铺ROI', key: 'roi', group: 'promotion' },
  { title: '客单价', key: 'avgOrderValue', group: 'promotion', money: true },
  { title: '成交成本', key: 'costPerOrder', group: 'promotion', money: true },
]

const shopName = computed(() => flow.value?.shop?.shopName || '')
const business = computed(() => flow.value?.business || {})
const promotion = computed(() => flow.value?.promotion || {})

function valueOf(col) {
  const source = col.group === 'business' ? business.value : promotion.value
  return source?.[col.key]
}
function show(col) {
  const raw = valueOf(col)
  if (raw == null || raw === '') return '—'
  const n = Number(raw)
  if (!Number.isFinite(n)) return String(raw)
  if (col.money) return n.toFixed(2)
  return String(Math.round(n * 1000) / 1000)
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
    flow.value = null
    notice.value = '请在左侧「店铺选择」里勾选一家店铺'
    return
  }
  loading.value = true
  errorText.value = ''
  notice.value = ''
  try {
    const args = { shopId, dateRange: dateRange.value }
    const data = await call('get_pdd_promotion_flow', args)
    flow.value = data.data || {}
    updatedAt.value = now()
    summarize({ feature: '拼多多推广流水', tool: 'get_pdd_promotion_flow', args, data: flow.value })
  } catch (error) {
    errorText.value = friendly(error) || '加载推广流水失败'
  } finally {
    loading.value = false
  }
}

function friendly(error) {
  const msg = error instanceof Error ? error.message : String(error || '')
  if (msg.includes('未知工具')) {
    return '当前小尊宝客户端版本没有推广流水工具（get_pdd_promotion_flow），请使用包含直通车 MCP 的客户端构建（feature/直通车MCP 分支）'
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
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="car_flow">
      <ZzbShopPicker
        v-model="selectedShopIds"
        :max="1"
        storage-key="zzb-pdd-car-shop-picker"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="car_flow_main">
        <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
        <div class="table_card">
          <div class="table_head">
            <div class="head_left">
              <span class="table_title">推广流水</span>
              <span v-if="flow?.dateRange" class="range_tip">{{ flow.dateRange }}</span>
            </div>
            <div class="head_right">
              <a-radio-group :value="dateRange" :disabled="loading" button-style="solid" size="small" @update:value="switchRange">
                <a-radio-button v-for="item in dateOptions" :key="item.value" :value="item.value">{{ item.label }}</a-radio-button>
              </a-radio-group>
              <ZzbRefresh :update-time="updatedAt" :disabled="loading" @click="load" />
            </div>
          </div>
          <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
          <p v-if="notice" class="ok-line">{{ notice }}</p>
          <a-spin :spinning="loading">
            <div v-if="flow" class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th class="shop_col">店铺名称</th>
                    <th v-for="col in columns" :key="col.key">{{ col.title }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="shop_col">{{ shopName || '—' }}</td>
                    <td v-for="col in columns" :key="col.key" :style="{ color: valueOf(col) != null && col.color ? col.color : undefined }">
                      {{ show(col) }}{{ col.suffix && valueOf(col) != null ? col.suffix : '' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="emptyTip">暂无推广流水，请确认店铺在线且已开通直通车功能包</div>
          </a-spin>
          <p v-if="flow?.unit" class="unit_tip">{{ flow.unit }}</p>
        </div>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.car_flow { display: flex; flex-direction: row; align-items: flex-start; gap: 16px; }
.car_flow_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.table_card { border-radius: 8px; padding: 16px; background: #fff; }
.table_head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.head_left { display: flex; align-items: baseline; gap: 10px; }
.head_right { display: flex; align-items: center; gap: 12px; }
.table_title { font-size: 14px; font-weight: 600; color: #1d2129; }
.range_tip { font-size: 12px; color: #86909c; }
.table-wrap { overflow: auto; }
table { width: max-content; min-width: 100%; border-collapse: collapse; }
th, td { padding: 12px 16px; border: 1px solid #f0f0f0; font-size: 13px; white-space: nowrap; text-align: center; }
th { background: #f8f8f8; font-weight: 500; color: #1d2129; }
.shop_col { text-align: left; }
.warn { margin: 0 0 8px; padding: 4px 8px; border-radius: 3px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.ok-line { margin: 0 0 8px; color: #86909c; }
.unit_tip { margin: 8px 0 0; color: #86909c; font-size: 12px; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
</style>
