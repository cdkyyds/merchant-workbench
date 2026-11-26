<script setup>
import { computed, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { formulas } from '../roi/formulas.js'

const tab = ref('roi')
const fields = [
  { key: 'sellingPrice', label: '商品售价', unit: '元', required: true },
  { key: 'productCost', label: '商品成本', unit: '元', required: true },
  { key: 'shippingCost', label: '运费', unit: '元' },
  { key: 'returnRate', label: '退货率', unit: '%' },
  { key: 'serviceRate', label: '平台服务费率', unit: '%' },
  { key: 'otherCost', label: '其他成本', unit: '元' },
]
const form = reactive({ sellingPrice: '', productCost: '', shippingCost: '', returnRate: '', serviceRate: '', otherCost: '' })
const result = ref(null)
const search = ref('')
const category = ref('all')
const categories = [
  ['all', '全部公式'],
  ['gmv', 'GMV相关'],
  ['profit', '利润相关'],
  ['conversion', '转化率相关'],
  ['traffic', '流量相关'],
  ['advertising', '广告相关'],
  ['operational', '运营相关'],
]
const states = reactive(Object.fromEntries(formulas.map((formula) => [formula.id, {
  values: Object.fromEntries(formula.fields.map((field) => [field.key, String(field.initial ?? '')])),
  output: null,
}])))

const resultItems = computed(() => [
  ['毛利润', result.value?.grossProfit, '元'],
  ['纯利润', result.value?.netProfit, '元'],
  ['毛利润率', result.value?.grossProfitMargin, '%'],
  ['纯利润率', result.value?.netProfitMargin, '%'],
  ['预估ROI', result.value?.estimatedROI, ''],
  ['保本ROI', result.value?.breakEvenROI, ''],
])
const bids = computed(() => [
  ['0.8倍出价', (result.value?.netProfit || 0) * 0.8],
  ['0.9倍出价', (result.value?.netProfit || 0) * 0.9],
  ['1.0倍出价', result.value?.netProfit || 0],
  ['1.1倍出价', (result.value?.netProfit || 0) * 1.1],
])
const visible = computed(() => {
  const word = search.value.trim().toLowerCase()
  return formulas.filter((formula) => {
    const hit = !word || formula.title.toLowerCase().includes(word) || formula.expression.toLowerCase().includes(word)
    const group = category.value === 'all' || formula.category === category.value
    return word ? hit : group
  })
})

function money(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number.toFixed(3) : '0.000'
}

function calculate() {
  const sellingPrice = parseFloat(form.sellingPrice) || 0
  const productCost = parseFloat(form.productCost) || 0
  if (sellingPrice <= 0) return message.warning('请输入商品售价')
  if (productCost <= 0) return message.warning('请输入商品成本')
  const shippingCost = parseFloat(form.shippingCost) || 0
  const returnRate = parseFloat(form.returnRate) || 0
  const serviceRate = parseFloat(form.serviceRate) || 0
  const otherCost = parseFloat(form.otherCost) || 0
  const actualRate = (100 - returnRate) / 100
  const grossProfit = sellingPrice - productCost
  const netProfit = (grossProfit - shippingCost - otherCost - (sellingPrice * serviceRate) / 100) * actualRate
  result.value = {
    grossProfit,
    netProfit,
    grossProfitMargin: (grossProfit / sellingPrice) * 100,
    netProfitMargin: (netProfit * 100) / (sellingPrice * actualRate),
    estimatedROI: grossProfit > 0 ? sellingPrice / grossProfit : 0,
    breakEvenROI: netProfit > 0 ? sellingPrice / netProfit : 0,
  }
}

function reset() {
  Object.keys(form).forEach((key) => { form[key] = '' })
  result.value = null
}

function runFormula(formula) {
  const output = formula.calculate(states[formula.id].values)
  if (output.error) {
    message.warning(output.error)
    return
  }
  states[formula.id].output = output
}
</script>

<template>
  <div class="xf-card">
    <div class="tabs">
      <button type="button" :class="{ on: tab === 'roi' }" @click="tab = 'roi'">ROI计算器</button>
      <button type="button" :class="{ on: tab === 'formula' }" @click="tab = 'formula'">电商计算公式</button>
    </div>
    <div v-if="tab === 'roi'" class="roi">
      <div class="pane">
        <label v-for="field in fields" :key="field.key">
          <span><i v-if="field.required">*</i>{{ field.label }}</span>
          <a-input v-model:value="form[field.key]" :suffix="field.unit" @press-enter="calculate" />
        </label>
        <div class="xf-row">
          <a-button type="primary" @click="calculate">计算</a-button>
          <a-button @click="reset">重置</a-button>
        </div>
      </div>
      <div class="pane">
        <h3>计算结果</h3>
        <div class="metrics">
          <div v-for="item in resultItems" :key="item[0]"><span>{{ item[0] }}</span><strong>{{ money(item[1]) }}{{ item[2] }}</strong></div>
        </div>
        <h3>随心推/千川投流出价</h3>
        <div class="metrics">
          <div v-for="item in bids" :key="item[0]"><span>{{ item[0] }}</span><strong>{{ money(item[1]) }}元</strong></div>
        </div>
      </div>
    </div>
    <div v-else>
      <div class="xf-row">
        <a-input v-model:value="search" placeholder="搜索计算公式" style="width: 240px" />
        <button v-for="item in categories" :key="item[0]" type="button" class="chip" :class="{ on: category === item[0] }" @click="category = item[0]; search = ''">{{ item[1] }}</button>
      </div>
      <div class="formulas">
        <article v-for="formula in visible" :key="formula.id">
          <h4>{{ formula.title }}</h4>
          <p>{{ formula.expression }}</p>
          <label v-for="field in formula.fields" :key="field.key">
            <span>{{ field.label }}</span>
            <a-input v-model:value="states[formula.id].values[field.key]" :suffix="field.unit" />
          </label>
          <a-button size="small" type="primary" @click="runFormula(formula)">计算</a-button>
          <strong v-if="states[formula.id].output">{{ states[formula.id].output.value }} {{ states[formula.id].output.unit }}</strong>
        </article>
      </div>
    </div>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 8px 16px 16px; }
.tabs { display: flex; gap: 16px; border-bottom: 1px solid #f0f0f0; margin-bottom: 16px; }
.tabs button { border: 0; background: transparent; height: 40px; cursor: pointer; color: #4e5969; }
.tabs button.on { color: #0068ff; box-shadow: inset 0 -2px 0 #0068ff; }
.roi { display: grid; grid-template-columns: 280px 1fr; gap: 16px; }
.pane { border-radius: 8px; box-shadow: 0 0 6px #01146c12; padding: 12px 16px; }
label { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; color: #1d2129; font-size: 13px; font-weight: 600; }
label i { color: #f5222d; font-style: normal; margin-right: 2px; }
.xf-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.metrics div { background: #f4f6f8; border-radius: 4px; padding: 12px 16px; }
.metrics span { display: block; color: #86909c; font-size: 12px; }
.chip { height: 32px; border: 1px solid #e5e6eb; background: #fafafa; border-radius: 8px; cursor: pointer; }
.chip.on { background: #0068ff; color: #fff; border-color: #0068ff; }
.formulas { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; margin-top: 12px; }
article { border: 1px solid #f0f0f0; border-radius: 8px; padding: 12px; }
h3, h4 { margin: 0 0 8px; }
p { color: #86909c; font-size: 12px; }
@media (max-width: 800px) { .roi { grid-template-columns: 1fr; } }
</style>
