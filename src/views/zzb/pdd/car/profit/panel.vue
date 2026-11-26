<script setup>
import { computed, reactive, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { message } from 'ant-design-vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

const connection = useConnectionStore()
const loading = ref(false)
const errorText = ref('')
const result = ref(null)

// 输入项与源页面 profit_and_loss_calc/handler.js 的 inputListConfig 一致
const rows = [
  [
    { title: '成本', type: 'cost', unit: '元', min: 0, placeholder: '请输入成本' },
    { title: '实际投产', type: 'actualRoi', unit: '元', min: 0, placeholder: '请输入实际投产' },
  ],
  [
    { title: '运费险', type: 'shippingInsurance', unit: '元', min: 0, placeholder: '请输入运费险' },
    { title: '退货率', type: 'returnRate', unit: '%', min: 0, max: 100, placeholder: '请输入退货率' },
  ],
  [
    { title: '销售', type: 'sales', unit: '元', min: 0, placeholder: '请输入销售' },
    { title: '花费', type: 'spend', unit: '元', min: 0, placeholder: '请输入花费' },
  ],
]
const form = reactive({ cost: null, actualRoi: null, shippingInsurance: null, returnRate: null, sales: null, spend: null })

// 结果项与源页面 countResultConfig 一致
const resultItems = [
  { title: '持平ROI', key: 'breakEvenRoi' },
  { title: '预估真实利润率', key: 'estimatedProfitRatePercent', suffix: '%' },
  { title: '预估付费盈利', key: 'estimatedPaidProfit', money: true },
  { title: '放量出价', key: 'scalingBid' },
  { title: '预计最佳出价', key: 'optimalBid' },
  { title: '保本出价', key: 'breakEvenBid' },
]

const canCalc = computed(() => form.cost != null && form.sales != null && Number(form.sales) > 0)

function shown(item) {
  const raw = result.value?.results?.[item.key]
  if (raw == null || raw === '') return '—'
  const n = Number(raw)
  if (!Number.isFinite(n)) return String(raw)
  return item.suffix ? String(Number(n.toFixed(3))) : n.toFixed(item.money ? 2 : 3)
}

async function calc() {
  if (!canCalc.value) {
    message.error('成本、销售为必填，且销售需大于 0')
    return
  }
  if (!connection.zzbOnline) {
    errorText.value = connection.zzbMessage || '小尊宝没有连上。'
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const token = await connection.ensureZzbToken()
    if (!token) throw new Error(connection.zzbMessage || '请先打开并登录小尊宝。')
    const args = { cost: Number(form.cost), sales: Number(form.sales) }
    if (form.shippingInsurance != null) args.shippingInsurance = Number(form.shippingInsurance)
    if (form.returnRate != null) args.returnRate = Number(form.returnRate)
    if (form.actualRoi != null) args.actualRoi = Number(form.actualRoi)
    if (form.spend != null) args.spend = Number(form.spend)
    const data = await callZzbTool('calc_pdd_profit_and_loss', args, token)
    if (data?.ok === false) throw new Error(data.message || '计算失败')
    result.value = data.data || {}
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error || '')
    errorText.value = msg.includes('未知工具')
      ? '当前小尊宝客户端版本没有盈亏计算工具（calc_pdd_profit_and_loss），请使用包含直通车 MCP 的客户端构建（feature/直通车MCP 分支）'
      : msg || '计算失败'
  } finally {
    loading.value = false
  }
}

function clearAll() {
  Object.keys(form).forEach((key) => { form[key] = null })
  result.value = null
  errorText.value = ''
}
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="profit_calc">
      <div class="top_card">
        <span class="title">直通车盈亏计算器</span>
        <div class="input_all_box">
          <div class="input_box">
            <div v-for="(row, rowIndex) in rows" :key="rowIndex" class="item_box">
              <div v-for="item in row" :key="item.type" class="item">
                <span class="item_label">{{ item.title }}:</span>
                <a-input-number
                  v-model:value="form[item.type]"
                  class="a_input"
                  :min="item.min"
                  :max="item.max"
                  :placeholder="item.placeholder"
                  :addon-after="item.unit"
                />
              </div>
            </div>
          </div>
          <div class="hander_btn">
            <a-button type="primary" class="zzb_btn" :loading="loading" @click="calc">开始计算</a-button>
            <a-button class="zzb_btn" @click="clearAll">清空</a-button>
          </div>
        </div>
        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
      </div>

      <div class="count_result_box">
        <div class="result_head">
          <span class="title">计算结果</span>
          <span class="tip">
            <span class="warn_icon">!</span>
            计算结果，仅作为参考使用
          </span>
        </div>
        <div class="result_grid">
          <div v-for="item in resultItems" :key="item.key" class="result_item">
            <span class="result_label">{{ item.title }}</span>
            <strong class="result_value">{{ shown(item) }}{{ item.suffix && result?.results?.[item.key] != null ? item.suffix : '' }}</strong>
          </div>
        </div>
        <p v-if="result?.notes?.length" class="unit_tip">{{ result.notes[0] }}</p>
        <p v-else class="unit_tip">实际投产与花费同时填写时，才会计算「预估付费盈利」。</p>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.profit_calc { display: flex; flex-direction: column; gap: 16px; }
.top_card {
  border-radius: 8px;
  padding: 16px 20px 20px;
  background: #f5f8ff url('https://static2.zzbtool.com/static/zzb_client/data_management_header_data_view_bg.png') no-repeat right top;
  background-size: auto 100%;
}
.title { font-size: 14px; font-weight: 600; color: #1d2129; }
.input_all_box { margin-top: 16px; display: flex; flex-direction: column; gap: 16px; }
.input_box { display: flex; flex-direction: column; gap: 12px; }
.item_box { display: flex; flex-wrap: wrap; gap: 16px 40px; }
.item { display: flex; align-items: center; gap: 10px; }
.item_label { font-weight: 600; color: #1d2129; min-width: 60px; }
.a_input { width: 200px; }
.hander_btn { display: flex; gap: 10px; }
.count_result_box { border-radius: 8px; padding: 16px 20px; background: #fff; }
.result_head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.tip { display: inline-flex; align-items: center; gap: 6px; color: #ff2b00; font-size: 12px; }
.warn_icon {
  width: 14px; height: 14px; border-radius: 50%; background: #ff2b00; color: #fff;
  font-size: 10px; display: inline-flex; align-items: center; justify-content: center;
}
.result_grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.result_item { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 6px; background: #f7f8fa; }
.result_label { font-size: 12px; color: #86909c; }
.result_value { font-size: 20px; font-weight: 600; color: #1d2129; font-variant-numeric: tabular-nums; }
.warn { margin: 12px 0 0; padding: 4px 8px; border-radius: 3px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.unit_tip { margin: 12px 0 0; color: #86909c; font-size: 12px; line-height: 1.6; }
</style>
