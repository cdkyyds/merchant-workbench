<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { useZzbCall } from '@/composables/useZzbCall.js'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'

const { loading, errorText, call } = useZzbCall()
const picker = ref(null)
const shopIds = ref([])
const pickerReady = ref(false)
const form = reactive({
  flowCycle: 'last30',
  status: 'on_sale',
  maxTotalSales: 0,
  maxPageViews: 0,
  maxPaidItems: 0,
  maxFavCount: undefined,
  maxOrderCount: undefined,
  maxOrderAmount: undefined,
  stockMin: undefined,
  stockMax: undefined,
  priceMin: undefined,
  priceMax: undefined,
})
const analysis = ref(null)
const running = ref(false)
const selectedKeys = ref([])
const preview = ref(null)
const pending = ref(null)
const task = ref(null)
let timer = 0

const shopName = computed(() => {
  const id = shopIds.value[0]
  if (!id) return ''
  const shop = (picker.value?.getShops?.() || []).find((item) => String(item.shopId) === String(id))
  return shop?.shopName || ''
})
const rows = computed(() => analysis.value?.rows || [])
const resultRows = computed(() => preview.value?.rows || task.value?.rows || [])
const allChecked = computed(() => rows.value.length > 0 && rows.value.every((row) => selectedKeys.value.includes(String(row.goodsId))))
const someChecked = computed(() => selectedKeys.value.length > 0 && !allChecked.value)
const selectedCount = computed(() => selectedKeys.value.length)

function rowKey(row) {
  return String(row.goodsId)
}
function toggleAll(event) {
  selectedKeys.value = event.target.checked ? rows.value.map(rowKey) : []
}
function toggleOne(row, event) {
  const key = rowKey(row)
  const next = new Set(selectedKeys.value)
  if (event.target.checked) next.add(key)
  else next.delete(key)
  selectedKeys.value = [...next]
}

function buildArgs() {
  const args = { shopId: shopIds.value[0], flowCycle: form.flowCycle, status: form.status }
  for (const key of ['maxTotalSales', 'maxPageViews', 'maxPaidItems', 'maxFavCount', 'maxOrderCount', 'maxOrderAmount', 'stockMin', 'stockMax', 'priceMin', 'priceMax']) {
    const value = form[key]
    if (value !== undefined && value !== null && value !== '') args[key] = Number(value)
  }
  return args
}

async function startAnalysis() {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  errorText.value = ''
  const result = await call('start_pdd_no_traffic_analysis', buildArgs())
  if (!result) return
  analysis.value = result.data
  selectedKeys.value = []
  preview.value = null
  task.value = null
  running.value = true
  pollAnalysis()
}

async function pollAnalysis() {
  if (!analysis.value?.taskId) return
  const result = await call('get_pdd_no_traffic_analysis', { taskId: analysis.value.taskId })
  if (!result) return
  analysis.value = result.data
  if (!['completed', 'failed'].includes(String(result.data.state || ''))) {
    timer = window.setTimeout(pollAnalysis, 3000)
  } else {
    running.value = false
  }
}

function selectedGoodsIds() {
  return rows.value.filter((row) => selectedKeys.value.includes(rowKey(row))).map((row) => String(row.goodsId))
}

async function previewSale() {
  const ids = selectedGoodsIds()
  if (!ids.length) {
    errorText.value = '请先勾选要处理的无流量商品'
    return
  }
  const result = await call('preview_pdd_goods_sale', { shopId: shopIds.value[0], goodsIds: ids, action: 'off_sale' })
  if (!result) return
  preview.value = { rows: result.data.rows || [], token: result.data.confirmToken, kind: 'sale', taskTool: 'get_pdd_goods_sale_task' }
}
async function previewDelete() {
  const ids = selectedGoodsIds()
  if (!ids.length) {
    errorText.value = '请先勾选要处理的无流量商品'
    return
  }
  const result = await call('preview_pdd_goods_delete', { shopId: shopIds.value[0], goodsIds: ids, source: 'goods', onSalePolicy: 'skip' })
  if (!result) return
  preview.value = { rows: result.data.rows || [], token: result.data.confirmToken, kind: 'delete', taskTool: 'get_pdd_goods_delete_task' }
}

async function confirmAction() {
  if (!preview.value?.token) return
  const tool = preview.value.kind === 'sale' ? 'confirm_pdd_goods_sale' : 'confirm_pdd_goods_delete'
  const result = await call(tool, { confirmToken: preview.value.token, confirmed: true })
  if (!result) return
  pending.value = { taskId: result.data.taskId, taskTool: preview.value.taskTool }
  preview.value = null
  pollTask()
}

async function pollTask() {
  if (!pending.value?.taskId) return
  const result = await call(pending.value.taskTool, { taskId: pending.value.taskId })
  if (!result) return
  task.value = result.data
  if (!['completed', 'failed'].includes(String(result.data.state || ''))) {
    timer = window.setTimeout(pollTask, 3000)
  }
}

function onShopChange() {
  analysis.value = null
  selectedKeys.value = []
  preview.value = null
  task.value = null
}
function onPickerReady() {
  pickerReady.value = true
}
onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
})
</script>

<template>
  <a-config-provider :locale="zhCN">
    <div class="clear_page">
      <ZzbShopPicker
        ref="picker"
        v-model="shopIds"
        single
        storage-key="zzb-pdd-single-shop"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="clear_main">
        <section class="panel_card">
          <div class="form_grid">
            <label class="field"><span>流量周期</span>
              <a-select v-model:value="form.flowCycle" style="width: 130px">
                <a-select-option value="yesterday">昨天</a-select-option>
                <a-select-option value="last7">近 7 天</a-select-option>
                <a-select-option value="last30">近 30 天</a-select-option>
              </a-select>
            </label>
            <label class="field"><span>商品来源</span>
              <a-select v-model:value="form.status" style="width: 130px">
                <a-select-option value="on_sale">售卖中</a-select-option>
                <a-select-option value="off_sale">已下架</a-select-option>
              </a-select>
            </label>
            <label class="field"><span>总销量 ≤</span><a-input-number v-model:value="form.maxTotalSales" :min="0" style="width: 120px" /></label>
            <label class="field"><span>浏览量 ≤</span><a-input-number v-model:value="form.maxPageViews" :min="0" style="width: 120px" /></label>
            <label class="field"><span>成交件数 ≤</span><a-input-number v-model:value="form.maxPaidItems" :min="0" style="width: 120px" /></label>
            <label class="field"><span>收藏用户 ≤</span><a-input-number v-model:value="form.maxFavCount" :min="0" style="width: 120px" /></label>
            <label class="field"><span>成交订单 ≤</span><a-input-number v-model:value="form.maxOrderCount" :min="0" style="width: 120px" /></label>
            <label class="field"><span>成交金额 ≤</span><a-input-number v-model:value="form.maxOrderAmount" :min="0" style="width: 120px" /></label>
            <label class="field"><span>库存区间</span><a-input-number v-model:value="form.stockMin" :min="0" style="width: 90px" /><span class="dash">-</span><a-input-number v-model:value="form.stockMax" :min="0" style="width: 90px" /></label>
            <label class="field"><span>价格区间</span><a-input-number v-model:value="form.priceMin" :min="0" style="width: 90px" /><span class="dash">-</span><a-input-number v-model:value="form.priceMax" :min="0" style="width: 90px" /></label>
          </div>
          <div class="actions">
            <a-button type="primary" :disabled="loading || running" @click="startAnalysis">开始分析</a-button>
            <span class="hint">不填阈值时，默认按总销量=0、浏览量=0、成交件数=0 筛选。</span>
          </div>
          <p v-if="analysis" class="progress_line">
            {{ analysis.state === 'completed' ? '分析完成' : analysis.state === 'failed' ? '分析失败' : '分析中' }}：
            {{ analysis.progressText || '' }}，命中 {{ analysis.totalMatched ?? rows.length }} 件。
          </p>
        </section>

        <section class="panel_card">
          <div class="table_head">
            <span>命中商品</span>
            <span class="selected_text">已勾选 {{ selectedCount }} 件</span>
            <a-button :disabled="!selectedCount || loading" @click="previewSale">预览下架</a-button>
            <a-button danger :disabled="!selectedCount || loading" @click="previewDelete">预览删除</a-button>
          </div>
          <a-spin :spinning="running">
            <div v-if="rows.length" class="table-wrap">
              <table class="clear_table">
                <thead>
                  <tr>
                    <th class="col_check"><a-checkbox :checked="allChecked" :indeterminate="someChecked" @change="toggleAll" /></th>
                    <th class="col_goods" data-key="goodsName">商品</th>
                    <th class="col_num" data-key="soldQuantity">总销量</th>
                    <th class="col_num" data-key="goodsPv">浏览量</th>
                    <th class="col_num" data-key="payOrdrGoodsQty">成交件数</th>
                    <th class="col_num" data-key="goodsFavCnt">收藏</th>
                    <th class="col_num" data-key="quantity">库存</th>
                    <th class="col_price" data-key="priceRangeYuan">价格</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in rows" :key="rowKey(row)">
                    <td class="col_check"><a-checkbox :checked="selectedKeys.includes(rowKey(row))" @change="toggleOne(row, $event)" /></td>
                    <td class="col_goods">
                      <div class="goods_name">{{ row.goodsName || '—' }}</div>
                      <div class="goods_id">ID: {{ row.goodsId }}</div>
                    </td>
                    <td class="col_num">{{ row.soldQuantity ?? '—' }}</td>
                    <td class="col_num">{{ row.goodsPv ?? '—' }}</td>
                    <td class="col_num">{{ row.payOrdrGoodsQty ?? '—' }}</td>
                    <td class="col_num">{{ row.goodsFavCnt ?? '—' }}</td>
                    <td class="col_num">{{ row.quantity ?? '—' }}</td>
                    <td class="col_price">{{ row.priceRangeYuan || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="emptyTip">暂无结果，设置条件后点「开始分析」</div>
          </a-spin>
        </section>

        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
        <section v-if="preview" class="confirm_bar">
          <span>确认{{ preview.kind === 'sale' ? '下架' : '删除' }}已勾选的 {{ resultRows.filter((row) => row.result === 'pending').length }} 件商品？{{ preview.kind === 'delete' ? '删除不可恢复。' : '' }}</span>
          <a-space>
            <a-button @click="preview = null">取消</a-button>
            <a-button :danger="preview.kind === 'delete'" type="primary" @click="confirmAction">确认{{ preview.kind === 'sale' ? '下架' : '删除' }}</a-button>
          </a-space>
        </section>
        <section v-if="task" class="task_bar">
          任务：{{ task.state }}，成功 {{ task.summary?.submitted || 0 }}，失败 {{ task.summary?.failed || 0 }}
        </section>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.clear_page { display: flex; align-items: flex-start; gap: 16px; }
.clear_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.panel_card { padding: 16px; border-radius: 8px; background: #fff; border: 1px solid #f0f0f0; }
.form_grid { display: grid; grid-template-columns: repeat(3, minmax(260px, 1fr)); gap: 12px 20px; }
.field { display: flex; align-items: center; gap: 8px; color: #4e5969; }
.field > span:first-child { width: 92px; flex: none; color: #4e5969; }
.dash { color: #86909c; }
.actions { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
.hint { color: #86909c; font-size: 12px; }
.progress_line { margin: 10px 0 0; color: #4e5969; font-size: 13px; }
.table_head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.selected_text { margin-left: auto; color: #4e5969; font-size: 13px; }
.table-wrap { overflow: auto; }
.clear_table { width: 100%; table-layout: fixed; border-collapse: collapse; }
.clear_table th, .clear_table td { border: none; border-bottom: 1px solid #f2f3f5; text-align: left; padding: 12px 16px; }
.clear_table th { background: #fafafa; font-weight: 400; color: #4e5969; }
.col_check { width: 42px; text-align: center !important; }
.col_goods { width: 360px; }
.col_num { width: 90px; }
.col_price { width: 120px; }
.goods_name { color: #1d2129; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.goods_id { margin-top: 4px; color: #86909c; font-size: 12px; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
.confirm_bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: 8px; background: #f5f8ff; color: #1d2129; }
.task_bar { padding: 10px 16px; border-radius: 8px; background: #f7f8fa; color: #1d2129; font-size: 13px; }
.warn { margin: 0; padding: 6px 10px; border-radius: 4px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
</style>
