<script setup>
import { computed, reactive, ref, watch } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'
import AiSummary from '@/components/zzb/AiSummary.vue'
import { useAiSummary } from '@/composables/useAiSummary.js'
import { isAiConfigured } from '@/store/ai.js'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import { pddPageById } from './pages.js'
import VideoReviewModal from './VideoReviewModal.vue'
import MonitorEditModal from './MonitorEditModal.vue'

const props = defineProps({
  pageId: { type: String, required: true },
})

const { text: aiText, loading: aiLoading, error: aiError, summarize, reset: resetAi } = useAiSummary()
const aiReady = computed(() => isAiConfigured())

const toolKeys = {
  list_pdd_coupons: ['shopId', 'status', 'keyword', 'page', 'pageSize'],
  list_pdd_coupon_goods: ['shopId', 'goodsIds', 'keyword', 'page', 'pageSize'],
  list_pdd_disabled_coupon_goods: ['shopId', 'goodsIds', 'keyword', 'page', 'pageSize'],
  preview_pdd_coupon_action: ['shopId', 'action', 'goodsIds', 'batchSns', 'saleType', 'discountValue'],
  list_pdd_marketing_activities: ['shopId', 'status', 'page', 'pageSize'],
  list_pdd_activity_goods: ['shopId', 'activityType', 'goodsIds', 'page', 'pageSize'],
  preview_pdd_activity_create: ['shopId', 'goodsIds', 'activityType', 'promoMode', 'stages'],
  preview_pdd_activity_stop: ['shopId', 'items'],
  list_pdd_goods: ['shopId', 'status', 'keyword', 'goodsIds', 'page', 'pageSize'],
  preview_pdd_goods_sale: ['shopId', 'goodsIds', 'action'],
  list_pdd_draft_goods: ['shopId', 'status', 'goodsIds', 'keyword', 'page', 'pageSize'],
  preview_pdd_goods_delete: ['shopId', 'goodsIds', 'source', 'draftStatus', 'onSalePolicy'],
  preview_pdd_goods_price: ['shopId', 'goodsIds', 'mode', 'newPrice', 'decimal', 'skuRange'],
  preview_pdd_goods_title: ['shopId', 'goodsIds', 'targetType', 'rules'],
  preview_pdd_goods_main_pic: ['shopId', 'goodsIds', 'action', 'position', 'positions', 'image', 'swapFrom', 'swapTo'],
  preview_pdd_goods_sku_pic: ['shopId', 'goodsIds', 'action', 'image'],
  get_pdd_label_pic_rules: ['shopId', 'goodsIds'],
  preview_pdd_goods_label_pic: ['shopId', 'goodsIds', 'images', 'foodLicenseNo'],
  start_pdd_no_traffic_analysis: ['shopId', 'flowCycle', 'status', 'maxPageViews', 'maxTotalSales'],
  get_pdd_video_stats: ['shopId', 'dateRange', 'statType'],
  list_pdd_videos: ['shopId', 'tab', 'page', 'pageSize'],
  preview_pdd_video_manage: ['shopId', 'action', 'feedIds'],
  list_pdd_recommend_promotion_goods: ['shopId', 'keyword', 'page', 'pageSize'],
  preview_pdd_promotion_create: ['shopId', 'goodsIds', 'bidType', 'bidValue'],
  get_pdd_trusteeship_info: ['shopId', 'listType', 'keyword', 'page', 'pageSize'],
  preview_pdd_trusteeship_action: ['shopId', 'action', 'goodsIds', 'adIds', 'maxCost', 'planTargetRoi'],
  list_pdd_throttled_plans: ['shopId', 'keyword', 'page', 'pageSize'],
  preview_pdd_unthrottle: ['shopId', 'adIds'],
  list_pdd_creative_library: ['shopId', 'mode', 'adId', 'page', 'pageSize'],
  preview_pdd_creative_delivery: ['shopId', 'adIds', 'images', 'action'],
  list_pdd_promotion_plans: ['shopId', 'keyword', 'adStatus', 'dateRange', 'page', 'pageSize'],
  preview_pdd_promotion_manage: ['shopId', 'adIds', 'action', 'maxCost', 'bidValue'],
  list_pdd_promotion_monitors: ['shopId'],
  create_pdd_promotion_monitor: ['shopId', 'monitorName', 'goodsIds', 'rules', 'actions'],
  update_pdd_promotion_monitor_status: ['shopId', 'monitorId', 'action'],
}

const nameOf = {
  shopId: '店铺ID',
  shopName: '店铺名称',
  goodsId: '商品ID',
  goodsName: '商品名称',
  loginStatus: '登录状态',
  groupName: '分组',
  onSale: '在售',
  quantity: '库存',
  status: '状态',
  adId: '推广ID',
  activityId: '活动ID',
  activityName: '活动名称',
  activityType: '活动类型',
  batchId: '券ID',
  batchSn: '批次号',
  batchName: '券名称',
  discountYuan: '优惠金额',
  initQuantity: '发行量',
  takenQuantity: '已领取',
  minGroupPriceYuan: '拼单价',
  recommendCouponYuan: '推荐券额',
  filteredReason: '不可开券原因',
  commitId: '草稿ID',
  soldQuantity: '销量',
  goodsPv: '浏览量',
  payOrdrGoodsQty: '支付件数',
  goodsFavCnt: '收藏数',
  payOrdrCnt: '支付订单',
  payOrdrAmt: '支付金额',
  priceRangeYuan: '价格区间',
  bidType: '出价类型',
  bidValue: '出价',
  maxCost: '日限额',
  enableAssist: '极速起量',
  spend: '花费',
  orderSpend: '成交花费',
  roi: 'ROI',
  impression: '曝光',
  click: '点击',
  title: '标题',
  desc: '描述',
  videoCount: '视频数',
  canDelete: '可删除',
  monitorId: '监控ID',
  monitorName: '监控名称',
  goodsCount: '商品数',
  handledCount: '已处理',
  rules: '触发条件',
  actions: '执行动作',
  msgLog: '日志',
  modifyTime: '更新时间',
  monitorStartTime: '开始时间',
  monitorEndTime: '结束时间',
  beforeName: '原标题',
  afterName: '新标题',
  result: '结果',
  message: '说明',
  reason: '原因',
  imageCount: '图片数',
  foodLicenseNo: '食品许可证',
  outGoodsSn: '商品编码',
  total: '合计',
  overview: '概览',
  trend: '趋势',
  progressText: '进度',
  totalMatched: '命中数',
}

const statusText = {
  on_sale: '在售',
  off_sale: '已下架',
  sold_out: '已售罄',
  running: '推广中',
  paused: '已暂停',
  active: '生效中',
  ended: '已结束',
  pending: '待处理',
  upcoming: '未开始',
  draft: '草稿箱',
  publishing: '发布中',
  rejected: '已驳回',
  completed: '已完成',
  unknown: '未知',
  valid: '有效',
  expired: '失效',
  managed: '已托管',
  unmanaged: '未托管',
  goods: '普通商品',
  sku: 'SKU',
  all: '全部',
  merchant: '商家视频',
  talent: '达人视频',
  content: '内容视频',
  review: '待审核',
  failed: '失败',
  skipped: '已跳过',
  submitted: '已提交',
}

const searchKeys = new Set(['keyword', 'status', 'dateRange', 'statType', 'tab', 'flowCycle', 'activityType', 'maxPageViews', 'maxTotalSales', 'adStatus', 'listType'])

const propsPage = computed(() => pddPageById(props.pageId))
const { loading, errorText, call } = useZzbCall()
const form = reactive({})
const shopIds = ref([])
const pickerReady = ref(false)
const payload = ref(null)
const pending = ref(null)
const dialog = ref(null)
const notice = ref('')
const selectedKeys = ref([])
const pageNo = ref(1)
const pageSize = 20
const activeQuery = ref(null)

const searchFields = computed(() => propsPage.value.fields.filter((field) => field.type !== 'shop' && (field.search || searchKeys.has(field.key))))
const operateFields = computed(() => propsPage.value.fields.filter((field) => field.type !== 'shop' && !field.search && !searchKeys.has(field.key) && field.key !== 'goodsIds' && field.key !== 'adIds' && field.key !== 'feedIds' && field.key !== 'batchSns'))
function isListQuery(button) {
  return !button.confirm && !button.tool.startsWith('preview_') && !button.tool.startsWith('create_') && !button.tool.startsWith('update_') && !button.tool.startsWith('start_')
}

const queryButtons = computed(() => {
  const listed = propsPage.value.buttons.filter(isListQuery)
  return listed.length ? listed : propsPage.value.buttons.slice(0, 1)
})
const writeButtons = computed(() => propsPage.value.buttons.filter((button) => !queryButtons.value.includes(button)))

const rows = computed(() => {
  const data = payload.value
  if (!data) return []
  if (Array.isArray(data.rows)) return data.rows
  if (Array.isArray(data.list)) return data.list
  if (data.overview && typeof data.overview === 'object') {
    return Object.entries(data.overview).map(([key, value]) => ({ name: nameOf[key] || key, value }))
  }
  return []
})

const couponKind = computed(() => {
  const tool = activeQuery.value?.tool
  if (props.pageId !== 'pdd-coupon') return ''
  if (tool === 'list_pdd_coupon_goods') return 'goods'
  if (tool === 'list_pdd_disabled_coupon_goods') return 'disabled'
  return ''
})

function yuan(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : null
}

function priceSpan(min, max) {
  if (min == null && max == null) return '—'
  if (min == null || max == null || min === max) return `¥${min ?? max}`
  return `¥${min}-¥${max}`
}

function couponView(record) {
  const min = yuan(record.minPriceYuan ?? record.minGroupPriceYuan)
  const max = yuan(record.maxPriceYuan ?? record.minPriceYuan ?? record.minGroupPriceYuan)
  const recommend = yuan(record.recommendCouponYuan)
  const saleType = form.saleType || 'recommend'
  let face = recommend
  if (saleType === 'amount') face = yuan(form.discountValue)
  if (saleType === 'discount' && min != null && yuan(form.discountValue) != null) {
    face = Math.round(min - (min * Number(form.discountValue)) / 10)
  }
  const limitMin = yuan(record.couponLimitMinYuan)
  const limitMax = yuan(record.couponLimitMaxYuan)
  let hint = ''
  if (face != null && ((limitMin != null && face < limitMin) || (limitMax != null && face > limitMax))) {
    hint = limitMax != null ? `面额需在 ${limitMin ?? 0}～${limitMax} 元之间` : `面额需不低于 ${limitMin} 元`
  }
  return {
    group: priceSpan(min, max),
    after: face == null ? '—' : priceSpan(min == null ? null : min - face, max == null ? null : max - face),
    face: face == null ? '—' : `${face}元`,
    hint,
  }
}

const columns = computed(() => {
  const first = rows.value[0]
  if (!first || typeof first !== 'object') return []
  return Object.keys(first)
    .filter((key) => !['confirmToken', 'partition', 'skus', 'skuChanges', 'image'].includes(key))
    .map((key) => ({ title: nameOf[key] || key, dataIndex: key, key }))
})

const totalText = computed(() => {
  const data = payload.value
  if (!data) return ''
  if (data.total != null) return `共 ${data.total} 条`
  if (rows.value.length) return `本页 ${rows.value.length} 条`
  return ''
})

const loadedGoodsCount = computed(() => (couponKind.value === 'goods' ? Number(payload.value?.total ?? rows.value.length) || 0 : 0))

function runCoupon(tool) {
  const button = queryButtons.value.find((item) => item.tool === tool)
  if (button) runList(button)
}

function rowKey(record, index) {
  return String(record.goodsId || record.adId || record.feedId || record.batchSn || record.commitId || record.monitorId || index)
}

function resetForm() {
  Object.keys(form).forEach((key) => delete form[key])
  propsPage.value.fields.forEach((field) => {
    form[field.key] = field.type === 'json' || field.type === 'ids' ? '' : undefined
  })
  payload.value = null
  pending.value = null
  notice.value = ''
  selectedKeys.value = []
  pageNo.value = 1
  activeQuery.value = null
  resetAi()
}

watch(() => props.pageId, () => {
  pickerReady.value = false
  resetForm()
})

function valueOf(field) {
  const raw = form[field.key]
  if (raw == null || raw === '') return undefined
  if (field.type === 'ids') {
    const list = splitList(raw)
    return list.length ? list : undefined
  }
  if (field.type === 'number') {
    const number = Number(raw)
    return Number.isFinite(number) ? number : undefined
  }
  if (field.type === 'json') {
    try {
      return JSON.parse(raw)
    } catch {
      throw new Error(`${field.label}不是合法的 JSON`)
    }
  }
  return raw
}

function selectedRows() {
  const keys = new Set(selectedKeys.value)
  return rows.value.filter((record, index) => keys.has(rowKey(record, index)))
}

function idsOf(list, key) {
  return list.map((item) => item[key]).filter((item) => item != null && item !== '').map(String)
}

function buildTitleRules(raw) {
  const rules = []
  if (raw.titleSearch) rules.push({ type: 'replace', search: raw.titleSearch, replaceWith: raw.titleReplace || '' })
  if (raw.titlePrefix || raw.titleSuffix) rules.push({ type: 'affix', prefix: raw.titlePrefix || '', suffix: raw.titleSuffix || '' })
  if (raw.titleRemove) rules.push({ type: 'remove_words', words: raw.titleRemove })
  delete raw.titleSearch
  delete raw.titleReplace
  delete raw.titlePrefix
  delete raw.titleSuffix
  delete raw.titleRemove
  if (rules.length) raw.rules = rules
}

function argsFor(button, { page } = {}) {
  const raw = { ...(button.extra || {}) }
  if (shopIds.value[0]) raw.shopId = shopIds.value[0]
  for (const field of propsPage.value.fields) {
    if (field.type === 'shop') continue
    const value = valueOf(field)
    if (value !== undefined) raw[field.key] = value
  }
  const picked = selectedRows()
  if (!raw.goodsIds) {
    const ids = idsOf(picked, 'goodsId')
    if (ids.length) raw.goodsIds = ids
  }
  if (!raw.adIds) {
    const ids = idsOf(picked, 'adId')
    if (ids.length) raw.adIds = ids
  }
  if (!raw.feedIds) {
    const ids = idsOf(picked, 'feedId')
    if (ids.length) raw.feedIds = ids
  }
  if (!raw.batchSns) {
    const ids = idsOf(picked, 'batchSn')
    if (ids.length) raw.batchSns = ids
  }
  if (!raw.monitorId && picked[0]?.monitorId) raw.monitorId = picked[0].monitorId
  // 素材库按推广单元查：接口必填 adId，页面用「推广ID」第一项
  if (button.tool === 'list_pdd_creative_library' && !raw.adId && Array.isArray(raw.adIds) && raw.adIds.length) {
    raw.adId = String(raw.adIds[0])
  }
  if (!raw.items && picked.some((item) => item.activityId && item.goodsId)) {
    raw.items = picked.filter((item) => item.activityId && item.goodsId).map((item) => ({ activityId: item.activityId, goodsId: item.goodsId }))
  }
  buildTitleRules(raw)
  if (button.build === 'activityStage') {
    const stage = {}
    if (raw.discountValue != null) stage.discountValue = Number(raw.discountValue)
    if (raw.quantity != null) stage.quantity = Number(raw.quantity)
    delete raw.discountValue
    delete raw.quantity
    delete raw.status
    if (Object.keys(stage).length) raw.stages = [stage]
  }
  if (button.build === 'labelImages' && raw.image) {
    raw.images = Array.isArray(raw.image) ? raw.image : splitList(String(raw.image))
    delete raw.image
  }
  if (button.tool === 'preview_pdd_goods_main_pic' && raw.action === 'delete' && raw.position != null) {
    raw.positions = [Number(raw.position)]
    delete raw.position
  }
  if (button.build === 'bidTypeNumber' && raw.bidType != null) raw.bidType = Number(raw.bidType)
  if (button.build === 'monitorAction' && raw.monitorAction) {
    raw.action = raw.monitorAction
    delete raw.monitorAction
  }
  if (raw.status && button.tool === 'preview_pdd_goods_delete') {
    raw.draftStatus = raw.status
    delete raw.status
  }
  if (page) {
    raw.page = pageNo.value
    raw.pageSize = pageSize
  }
  const allow = toolKeys[button.tool]
  if (!allow) return raw
  const args = {}
  allow.forEach((key) => {
    if (raw[key] !== undefined && raw[key] !== '') args[key] = raw[key]
  })
  return args
}

function takePayload(result, button) {
  const data = result?.data || {}
  payload.value = data
  selectedKeys.value = []
  const bits = []
  const couponGoods = button.tool === 'list_pdd_coupon_goods' || button.tool === 'list_pdd_disabled_coupon_goods'
  // 不可开券商品：接口 total 是「商品总数」，命中数要看本页行数，否则会出现「共 453 条、表格为空」
  if (button.tool === 'list_pdd_disabled_coupon_goods') {
    bits.push(`本页命中 ${data.rows?.length ?? 0} 件`)
    if (data.goodsTotal != null) bits.push(`店铺商品共 ${data.goodsTotal} 件`)
  } else if (data.total != null && !couponGoods) {
    bits.push(`共 ${data.total} 条`)
  }
  if (data.totalMatched != null) bits.push(`命中 ${data.totalMatched} 件`)
  if (data.progressText) bits.push(data.progressText)
  if (data.dateRange) bits.push(`日期 ${data.dateRange}`)
  if (Array.isArray(data.summary)) {
    bits.push(data.summary.map((item) => `${item.title || ''} ${item.value ?? ''}${item.unit || ''}`).join('　'))
  }
  if (data.message) bits.push(data.message)
  notice.value = bits.filter(Boolean).join('　')
  pending.value = null
  if (data.confirmToken && button.confirm) {
    pending.value = { kind: 'confirm', token: data.confirmToken, confirm: button.confirm, task: button.task }
    notice.value = [notice.value, '请核对下方预览后确认执行'].filter(Boolean).join('　')
  } else if (data.taskId && button.task) {
    pending.value = { kind: 'task', taskId: data.taskId, task: button.task }
  }
}

async function run(button, options) {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  resetAi()
  if (button.dialog) {
    openActionDialog(button)
    return
  }
  let args
  try {
    args = argsFor(button, options)
  } catch (error) {
    errorText.value = error.message
    return
  }
  // 素材库按推广单元查询：接口必填 adId，没有就不发请求，直接提示先填推广ID
  if (button.tool === 'list_pdd_creative_library' && !args.adId) {
    errorText.value = ''
    notice.value = '素材库按推广单元查询，请先在「推广ID」里填写要查看的推广单元'
    return
  }
  const result = await call(button.tool, args)
  if (result) {
    takePayload(result, button)
    summarize({
      feature: propsPage.value?.title || props.pageId,
      tool: button.tool,
      args,
      data: result.data,
      mode: result.data?.confirmToken ? 'preview' : result.data?.taskId ? 'task' : 'query',
    })
  }
}

function openActionDialog(button) {
  errorText.value = ''
  if (button.dialog === 'videoReview') {
    const rows = selectedRows().filter((record) => record.feedId)
    const feedIds = splitList(form.feedIds)
    if (rows.length && (form.tab || 'content') !== 'review') {
      errorText.value = '请先把「列表」切到「待审核讲解」并重新查询，再勾选视频提交审核'
      return
    }
    dialog.value = { kind: 'videoReview', rows, feedIds }
    return
  }
  if (button.dialog === 'monitorEdit') {
    const monitor = selectedRows().find((record) => record.monitorId) ||
      (String(form.monitorId || '').trim() ? { monitorId: String(form.monitorId).trim() } : null)
    if (!monitor) {
      errorText.value = '请先在列表里勾选一条监控任务，或在「监控ID」里填写'
      return
    }
    dialog.value = { kind: 'monitorEdit', monitor }
  }
}

function onDialogClose() {
  dialog.value = null
  const query = activeQuery.value
  if (query) runList(query)
}

function currentQuery() {
  return activeQuery.value || queryButtons.value[0]
}

async function runList(button) {
  pageNo.value = 1
  activeQuery.value = button
  await run(button, { page: true })
}

async function search() {
  const query = queryButtons.value[0]
  if (query) await runList(query)
}

async function turnPage(step) {
  const next = pageNo.value + step
  if (next < 1) return
  pageNo.value = next
  const query = currentQuery()
  if (query) await run(query, { page: true })
}

async function confirmPending() {
  if (!pending.value) return
  const current = pending.value
  const result = await call(current.confirm, { confirmToken: current.token, confirmed: true })
  if (!result) return
  const data = result.data || {}
  payload.value = data
  notice.value = data.message || '已提交，正在等待平台处理'
  pending.value = data.taskId && current.task ? { kind: 'task', taskId: data.taskId, task: current.task } : null
  if (pending.value?.kind === 'task') await pollTask()
}

async function pollTask() {
  if (!pending.value?.taskId) return
  const result = await call(pending.value.task, { taskId: pending.value.taskId })
  if (result) {
    payload.value = result.data || {}
    notice.value = result.data?.message || result.data?.progressText || `任务 ${pending.value.taskId}`
    const state = result.data?.state || result.data?.status
    if (state && state !== 'running' && state !== 'pending') pending.value = null
  }
}

function toggleAll(event) {
  selectedKeys.value = event.target.checked ? rows.value.map((record, index) => rowKey(record, index)) : []
}

function toggleOne(key, event) {
  const next = new Set(selectedKeys.value)
  if (event.target.checked) next.add(key)
  else next.delete(key)
  selectedKeys.value = [...next]
}

function showCell(value) {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'number') return statusText[value] || String(value)
  if (typeof value === 'string' && statusText[value]) return statusText[value]
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'object' ? JSON.stringify(item) : showCell(item))).join('；') || '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function onShopChange() {
  if (pickerReady.value) search()
}

function onPickerReady(ids) {
  pickerReady.value = true
  shopIds.value = Array.isArray(ids) ? ids : []
  if (shopIds.value[0]) search()
}
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="pdd_native">
      <ZzbShopPicker
        v-model="shopIds"
        single
        :max="1"
        storage-key="zzb-pdd-single-shop"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="pdd_main">
        <div class="search_bar">
          <a-form layout="inline" :colon="false">
            <a-form-item v-for="field in searchFields" :key="field.key" class="formItem" :label="field.label">
              <a-select
                v-if="field.type === 'select'"
                v-model:value="form[field.key]"
                :options="field.options"
                placeholder="请选择"
                style="width: 160px"
                allow-clear
              />
              <a-input-number v-else-if="field.type === 'number'" v-model:value="form[field.key]" :placeholder="field.placeholder || '可留空'" style="width: 140px" />
              <a-textarea v-else-if="field.type === 'ids'" v-model:value="form[field.key]" :placeholder="field.placeholder" :rows="2" style="width: 260px" />
              <a-input v-else v-model:value="form[field.key]" :placeholder="field.placeholder || '请输入'" style="width: 200px" allow-clear @press-enter="search" />
            </a-form-item>
            <a-form-item>
              <a-space>
                <a-button type="primary" :disabled="loading" @click="search">{{ queryButtons[0]?.label || '搜索' }}</a-button>
                <a-button
                  v-for="button in props.pageId === 'pdd-coupon' ? [] : queryButtons.slice(1)"
                  :key="button.label"
                  type="primary"
                  ghost
                  :disabled="loading"
                  @click="runList(button)"
                >
                  {{ button.label }}
                </a-button>
              </a-space>
            </a-form-item>
          </a-form>
        </div>

        <div v-if="operateFields.length || writeButtons.length" class="operate_card">
          <div class="operate_title">操作配置</div>
          <a-form layout="inline" :colon="false">
            <a-form-item v-for="field in operateFields" :key="field.key" class="formItem" :label="field.label">
              <a-select
                v-if="field.type === 'select'"
                v-model:value="form[field.key]"
                :options="field.options"
                placeholder="请选择"
                style="width: 160px"
                allow-clear
              />
              <a-input-number v-else-if="field.type === 'number'" v-model:value="form[field.key]" :placeholder="field.placeholder || '可留空'" style="width: 140px" />
              <a-textarea v-else-if="field.type === 'ids' || field.type === 'json'" v-model:value="form[field.key]" :placeholder="field.placeholder" :rows="2" style="width: 280px" />
              <a-input v-else v-model:value="form[field.key]" :placeholder="field.placeholder || '可留空'" style="width: 180px" allow-clear />
            </a-form-item>
          </a-form>
          <div class="handler_box">
            <span class="select_num">已勾选 <b>{{ selectedKeys.length }}</b> 项，未勾选时按上方填写的 ID 执行</span>
            <a-space :size="8">
              <a-button
                v-for="button in writeButtons"
                :key="button.label"
                :type="button.danger ? 'default' : 'primary'"
                :danger="button.danger"
                :disabled="loading"
                @click="run(button)"
              >
                {{ button.label }}
              </a-button>
            </a-space>
          </div>
        </div>

        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
        <p v-if="notice" class="ok-line">{{ notice }}</p>

        <AiSummary v-if="!aiReady || aiLoading || aiText || aiError" :loading="aiLoading" :text="aiText" :error="aiError" />

        <div class="table_card">
          <div v-if="props.pageId === 'pdd-coupon'" class="goods_toolbar">
            <a-button type="primary" :disabled="loading || !shopIds.length" @click="runCoupon('list_pdd_coupon_goods')">加载商品</a-button>
            <span class="load_count">已加载<span>{{ loadedGoodsCount }}</span>件商品</span>
            <a class="look_disabled" @click="runCoupon('list_pdd_disabled_coupon_goods')">查看不可开券商品</a>
          </div>
          <div v-else class="table_head">
            <span class="table_title">{{ propsPage.title }}</span>
            <span class="total">{{ totalText }}</span>
          </div>
          <a-spin :spinning="loading">
            <div v-if="rows.length && couponKind" class="table-wrap">
              <table class="goods_table">
                <thead>
                  <tr>
                    <th class="col_check"><a-checkbox :checked="rows.length > 0 && selectedKeys.length === rows.length" @change="toggleAll" /></th>
                    <th class="goods_col" data-key="goodsName">商品信息</th>
                    <th class="shop_col" data-key="shopName">所属店铺</th>
                    <template v-if="couponKind === 'goods'">
                      <th class="price_col" data-key="minGroupPriceYuan">拼单价</th>
                      <th class="price_col">券后价</th>
                      <th class="face_col" data-key="recommendCouponYuan">券面额</th>
                    </template>
                    <th v-else class="face_col">不可开券原因</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(record, index) in rows" :key="rowKey(record, index)">
                    <td class="col_check"><a-checkbox :checked="selectedKeys.includes(rowKey(record, index))" @change="toggleOne(rowKey(record, index), $event)" /></td>
                    <td class="goods_col">
                      <div class="goods_info">
                        <img v-if="record.image" class="goods_img" :src="record.image" alt="" />
                        <div v-else class="goods_img placeholder" />
                        <div class="goods_text">
                          <div class="goods_name" :title="record.goodsName">{{ record.goodsName || '—' }}</div>
                          <div class="goods_id">ID:{{ record.goodsId }}</div>
                        </div>
                      </div>
                    </td>
                    <td class="shop_col">{{ record.shopName || '—' }}</td>
                    <template v-if="couponKind === 'goods'">
                      <td class="price_col">{{ couponView(record).group }}</td>
                      <td class="price_col">{{ couponView(record).after }}</td>
                      <td class="face_col">
                        <div>{{ couponView(record).face }}</div>
                        <div v-if="couponView(record).hint" class="coupon_hint">{{ couponView(record).hint }}</div>
                      </td>
                    </template>
                    <td v-else class="reason">{{ record.filteredReason || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else-if="rows.length" class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th class="col_check"><a-checkbox :checked="rows.length > 0 && selectedKeys.length === rows.length" @change="toggleAll" /></th>
                    <th v-for="col in columns" :key="col.key" :data-key="col.dataIndex">{{ col.title }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(record, index) in rows" :key="rowKey(record, index)">
                    <td class="col_check"><a-checkbox :checked="selectedKeys.includes(rowKey(record, index))" @change="toggleOne(rowKey(record, index), $event)" /></td>
                    <td v-for="col in columns" :key="col.key">{{ showCell(record[col.dataIndex]) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="emptyTip">{{ shopIds.length ? (props.pageId === 'pdd-coupon' ? '暂无商品信息，请点击【加载商品】' : '暂无数据') : '请在左侧勾选一家在线店铺' }}</div>
          </a-spin>
          <div v-if="payload?.hasMore != null || pageNo > 1" class="pager">
            <a-button size="small" :disabled="loading || pageNo <= 1" @click="turnPage(-1)">上一页</a-button>
            <span>第 {{ pageNo }} 页</span>
            <a-button size="small" :disabled="loading || payload?.hasMore === false" @click="turnPage(1)">下一页</a-button>
          </div>
        </div>

        <div v-if="pending" class="confirm_bar">
          <span>{{ pending.kind === 'confirm' ? '预览已生成，确认后才会真正提交到拼多多。' : '任务已提交，可查询处理进度。' }}</span>
          <a-button v-if="pending.kind === 'confirm'" type="primary" :disabled="loading" @click="confirmPending">确认执行</a-button>
          <a-button v-else type="primary" :disabled="loading" @click="pollTask">查询进度</a-button>
        </div>

        <VideoReviewModal
          v-if="dialog?.kind === 'videoReview'"
          :open="true"
          :shop-id="shopIds[0] || ''"
          :rows="dialog.rows"
          :feed-ids="dialog.feedIds"
          @close="onDialogClose"
        />
        <MonitorEditModal
          v-else-if="dialog?.kind === 'monitorEdit'"
          :open="true"
          :shop-id="shopIds[0] || ''"
          :monitor="dialog.monitor"
          @close="onDialogClose"
        />
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.pdd_native { display: flex; align-items: flex-start; gap: 16px; }
.pdd_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.search_bar { padding: 16px 16px 6px; border-radius: 4px; background: rgba(244, 244, 244, 0.5); }
.formItem { margin-bottom: 10px; }
.operate_card, .table_card { padding: 16px; border-radius: 8px; background: #fff; border: 1px solid #f0f0f0; }
.operate_title, .table_title { font-size: 14px; font-weight: 600; color: #1d2129; }
.operate_title { margin-bottom: 12px; }
.handler_box { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 4px; }
.select_num { color: #4e5969; font-size: 13px; }
.select_num b { color: #3244df; margin: 0 2px; }
.table_head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.goods_toolbar { display: flex; align-items: center; margin-bottom: 16px; }
.load_count { margin: 0 20px; color: #1d2129; }
.load_count span { color: #3244df; margin: 0 4px; }
.look_disabled { color: #ff2a00; cursor: pointer; }
.total { color: #86909c; font-size: 12px; }
.table-wrap { overflow: auto; }
.goods_table { width: 100%; min-width: 0; table-layout: fixed; }
.goods_table td { white-space: normal; vertical-align: middle; }
.goods_col { width: auto; text-align: left !important; }
.shop_col { width: 120px; }
.price_col { width: 108px; }
.face_col { width: 148px; }
.goods_info { display: flex; align-items: center; gap: 8px; }
.goods_img { width: 52px; height: 52px; border-radius: 4px; object-fit: cover; flex: none; background: #f2f3f5; }
.goods_text { min-width: 0; }
.goods_name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #1d2129; }
.goods_id { margin-top: 4px; color: #86909c; font-size: 12px; }
.coupon_hint, .reason { color: #ff2a00; font-size: 12px; line-height: 1.35; margin-top: 4px; }
table { width: max-content; min-width: 100%; border-collapse: collapse; }
th, td { padding: 10px 12px; border: 1px solid #f0f0f0; font-size: 13px; white-space: nowrap; text-align: center; }
th { background: #f8f8f8; font-weight: 500; color: #1d2129; }
td:nth-child(2), th:nth-child(2) { text-align: left; }
tbody tr:hover td { background: #f7f8fa; }
.goods_table { width: 100%; min-width: 0; table-layout: fixed; }
.goods_table th,
.goods_table td { border: none; border-bottom: 1px solid #f2f3f5; text-align: left; padding: 12px 16px; }
.goods_table th { background: #fafafa; font-weight: 400; }
.goods_table .col_check { text-align: center; display: table-cell; }
.col_check { width: 42px; text-align: center; }
.warn { margin: 0; padding: 6px 10px; border-radius: 4px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.ok-line { margin: 0; color: #86909c; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
.pager { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 12px; color: #4e5969; }
.confirm_bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: 8px; background: #f5f8ff; color: #1d2129; }
</style>
