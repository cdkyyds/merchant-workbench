<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'

const { loading, errorText, call } = useZzbCall()

const picker = ref(null)
const shopIds = ref([])
const pickerReady = ref(false)
const activeTab = ref('create')
const notice = ref('')

const shopName = computed(() => {
  const id = shopIds.value[0]
  if (!id) return ''
  const shop = (picker.value?.getShops?.() || []).find((item) => String(item.shopId) === String(id))
  return shop?.shopName || ''
})

/* ---------------- 活动管理 ---------------- */
const manage = reactive({ status: 'active', keyword: '' })
const pageSize = 20
const pageNo = ref(1)
const rows = ref([])
const total = ref(0)
const hasMore = ref(false)
const selectedKeys = ref([])
const typeText = { 3: '限量', 12: '限时' }
const statusText = { 1: '已结束', 2: '进行中', 4: '已删除', 5: '待开始' }
const canPrev = computed(() => pageNo.value > 1)
const canNext = computed(() => hasMore.value)

const filteredRows = computed(() => {
  const keyword = manage.keyword.trim().toLowerCase()
  if (!keyword) return rows.value
  return rows.value.filter((row) =>
    String(row.activityName || '').toLowerCase().includes(keyword) ||
    String(row.goodsName || '').toLowerCase().includes(keyword) ||
    String(row.goodsId || '').includes(keyword))
})

const allChecked = computed(() => filteredRows.value.length > 0 && filteredRows.value.every((row) => selectedKeys.value.includes(rowKey(row))))
const someChecked = computed(() => selectedKeys.value.length > 0 && !allChecked.value)
const selectedCount = computed(() => selectedKeys.value.length)

function rowKey(row) {
  return `${row.activityId}:${row.goodsId}`
}

async function loadActivities(page = 1) {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  notice.value = ''
  const args = { shopId: shopIds.value[0], status: manage.status, page, pageSize }
  const result = await call('list_pdd_marketing_activities', args)
  if (!result) return
  rows.value = result.data.rows || []
  total.value = Number(result.data.total) || rows.value.length
  hasMore.value = Boolean(result.data.hasMore)
  pageNo.value = page
  selectedKeys.value = []
}

function toggleAll(event) {
  selectedKeys.value = event.target.checked ? filteredRows.value.map(rowKey) : []
}

function toggleOne(row, event) {
  const key = rowKey(row)
  const next = new Set(selectedKeys.value)
  if (event.target.checked) next.add(key)
  else next.delete(key)
  selectedKeys.value = [...next]
}

const stopPreview = ref(null)
const stopPending = ref(null)
const stopTask = ref(null)
let taskTimer = 0

const stopRows = computed(() => stopPreview.value?.rows || stopTask.value?.rows || [])

async function previewStop() {
  if (!selectedCount.value) {
    errorText.value = '请先勾选要结束的活动'
    return
  }
  const items = rows.value.filter((row) => selectedKeys.value.includes(rowKey(row)))
    .map((row) => ({ activityId: String(row.activityId), goodsId: String(row.goodsId) }))
  const result = await call('preview_pdd_activity_stop', { shopId: shopIds.value[0], items })
  if (!result) return
  stopPreview.value = { rows: result.data.rows || [], token: result.data.confirmToken }
  stopPending.value = null
  stopTask.value = null
}

async function confirmStop() {
  if (!stopPreview.value?.token) return
  const result = await call('confirm_pdd_activity_stop', { confirmToken: stopPreview.value.token, confirmed: true })
  if (!result) return
  stopPending.value = { taskId: result.data.taskId }
  stopPreview.value = null
  pollStop()
}

async function pollStop() {
  if (!stopPending.value?.taskId) return
  const result = await call('get_pdd_activity_task', { taskId: stopPending.value.taskId })
  if (!result) return
  stopTask.value = result.data
  if (!['completed', 'failed'].includes(String(result.data.state || ''))) {
    taskTimer = window.setTimeout(pollStop, 3000)
  }
}

/* ---------------- 活动创建 ---------------- */
const create = reactive({
  activityType: 'quantity_promo',
  activityName: '',
  promoMode: 'discount',
  stageCount: 1,
  autoCreate: false,
  enableFullSite: false,
  goodsIds: '',
})
const stages = reactive([
  { discountValue: null, quantity: null, startTime: '', endTime: '' },
  { discountValue: null, quantity: null, startTime: '', endTime: '' },
  { discountValue: null, quantity: null, startTime: '', endTime: '' },
])
const goodsRows = ref([])
const selectedGoods = ref([])
const goodsLoading = ref(false)
const createPreview = ref(null)
const createPending = ref(null)
const createTask = ref(null)

const isTimePromo = computed(() => create.activityType === 'time_promo')
const stageList = computed(() => stages.slice(0, Math.max(1, Math.min(3, Number(create.stageCount) || 1))))
const createRows = computed(() => createPreview.value?.rows || createTask.value?.rows || [])

function setType(type) {
  create.activityType = type
  if (type === 'time_promo' && create.stageCount !== 1) create.stageCount = 1
}

async function loadGoods() {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  goodsLoading.value = true
  try {
    const result = await call('list_pdd_activity_goods', {
      shopId: shopIds.value[0],
      activityType: create.activityType,
      isValid: true,
      page: 1,
      pageSize: 50,
    })
    if (!result) return
    goodsRows.value = result.data.rows || []
    selectedGoods.value = []
  } finally {
    goodsLoading.value = false
  }
}

function toggleGoods(row) {
  const id = String(row.goodsId)
  const next = new Set(selectedGoods.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedGoods.value = [...next]
}

const allGoodsChecked = computed(() => goodsRows.value.length > 0 && goodsRows.value.every((row) => selectedGoods.value.includes(String(row.goodsId))))
function toggleAllGoods() {
  selectedGoods.value = allGoodsChecked.value ? [] : goodsRows.value.map((row) => String(row.goodsId))
}

function buildStages() {
  const list = []
  for (let i = 0; i < Math.max(1, Math.min(3, Number(create.stageCount) || 1)); i++) {
    const row = stages[i]
    const discountValue = Number(row.discountValue)
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      throw new Error(`第 ${i + 1} 梯度请填写折扣或减价`)
    }
    if (create.promoMode === 'discount' && (discountValue < 1 || discountValue > 9.9)) {
      throw new Error(`第 ${i + 1} 梯度折扣须在 1~9.9`)
    }
    const stage = { discountValue }
    if (create.activityType === 'quantity_promo') {
      const quantity = Number(row.quantity)
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw new Error(`第 ${i + 1} 梯度请填写限量件数`)
      }
      stage.quantity = quantity
    } else {
      if (!row.startTime || !row.endTime) {
        throw new Error(`第 ${i + 1} 梯度请填写开始/结束时间`)
      }
      stage.startTime = row.startTime
      stage.endTime = row.endTime
    }
    list.push(stage)
  }
  return list
}

function createGoodsIds() {
  const picked = selectedGoods.value.filter(Boolean)
  if (picked.length) return picked
  return splitList(create.goodsIds)
}

async function previewCreate() {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  let goodsIds = []
  let stagePayload = []
  try {
    goodsIds = createGoodsIds()
    if (!goodsIds.length) throw new Error('请填写商品ID或勾选可选商品')
    stagePayload = buildStages()
  } catch (err) {
    errorText.value = err.message
    return
  }
  errorText.value = ''
  const result = await call('preview_pdd_activity_create', {
    shopId: shopIds.value[0],
    goodsIds,
    activityType: create.activityType,
    promoMode: create.promoMode,
    activityName: create.activityName.trim() || undefined,
    stages: stagePayload,
    autoCreate: Boolean(create.autoCreate),
    enableFullSite: Boolean(create.enableFullSite),
  })
  if (!result) return
  createPreview.value = { rows: result.data.rows || [], token: result.data.confirmToken }
  createPending.value = null
  createTask.value = null
}

async function confirmCreate() {
  if (!createPreview.value?.token) return
  const result = await call('confirm_pdd_activity_create', { confirmToken: createPreview.value.token, confirmed: true })
  if (!result) return
  createPending.value = { taskId: result.data.taskId }
  createPreview.value = null
  pollCreate()
}

async function pollCreate() {
  if (!createPending.value?.taskId) return
  const result = await call('get_pdd_activity_create_task', { taskId: createPending.value.taskId })
  if (!result) return
  createTask.value = result.data
  if (!['completed', 'failed'].includes(String(result.data.state || ''))) {
    taskTimer = window.setTimeout(pollCreate, 3000)
  }
}

function onShopChange() {
  rows.value = []
  total.value = 0
  selectedKeys.value = []
  stopPreview.value = null
  stopTask.value = null
  goodsRows.value = []
  selectedGoods.value = []
  createPreview.value = null
  createTask.value = null
}

function priceText(min, max) {
  if (!min && !max) return '—'
  if (!max || min === max) return `￥${min}`
  return `￥${min} - ￥${max}`
}

function onPickerReady(ids) {
  pickerReady.value = true
  if (ids?.length) loadActivities(1)
}

onBeforeUnmount(() => {
  if (taskTimer) window.clearTimeout(taskTimer)
})
</script>

<template>
  <a-config-provider :locale="zhCN">
    <div class="limit_page">
      <ZzbShopPicker
        ref="picker"
        v-model="shopIds"
        single
        storage-key="zzb-pdd-single-shop"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="limit_main">
        <a-tabs v-model:activeKey="activeTab" class="limit_tabs">
          <a-tab-pane key="create" tab="活动创建">
            <section class="panel_card">
              <div class="type_row">
                <div class="type_card" :class="{ active: create.activityType === 'quantity_promo' }" @click="setType('quantity_promo')">
                  <div class="type_head"><strong>限量促销</strong><span class="type_tag orange">限量</span></div>
                  <p>对一定数量商品进行打折销售，售卖完毕后恢复原价</p>
                </div>
                <div class="type_card" :class="{ active: create.activityType === 'time_promo' }" @click="setType('time_promo')">
                  <div class="type_head"><strong>限时促销</strong><span class="type_tag blue">限时</span></div>
                  <p>在规定时间内对商品进行打折销售，时间结束后恢复原价</p>
                </div>
              </div>

              <div class="form_row">
                <label class="field_label">活动名称</label>
                <a-input v-model:value="create.activityName" placeholder="可留空，留空按「限量促销/限时促销」自动命名" style="width: 360px" allow-clear />
              </div>

              <div class="form_row">
                <label class="field_label">优惠模式</label>
                <a-radio-group v-model:value="create.promoMode">
                  <a-radio value="discount">折扣</a-radio>
                  <a-radio value="amount">减价</a-radio>
                </a-radio-group>
              </div>

              <div class="form_row">
                <label class="field_label">梯度优惠</label>
                <a-radio-group v-model:value="create.stageCount">
                  <a-radio :value="1">1 个梯度</a-radio>
                  <a-radio :value="2">2 个梯度</a-radio>
                  <a-radio :value="3">3 个梯度</a-radio>
                </a-radio-group>
              </div>

              <div class="stage_box">
                <div v-for="(stage, index) in stageList" :key="index" class="stage_row">
                  <span class="stage_label">梯度{{ ['一', '二', '三'][index] }}</span>
                  <a-input-number
                    v-model:value="stage.discountValue"
                    :min="create.promoMode === 'discount' ? 1 : 1"
                    :max="create.promoMode === 'discount' ? 9.9 : undefined"
                    :step="create.promoMode === 'discount' ? 0.1 : 1"
                    :placeholder="create.promoMode === 'discount' ? '折扣，如 8.5' : '减价，单位元'"
                    style="width: 180px"
                  />
                  <template v-if="create.activityType === 'quantity_promo'">
                    <a-input-number v-model:value="stage.quantity" :min="1" placeholder="限量件数" style="width: 160px" />
                  </template>
                  <template v-else>
                    <a-input v-model:value="stage.startTime" placeholder="开始时间 2026-11-25 00:00:00" style="width: 220px" />
                    <a-input v-model:value="stage.endTime" placeholder="结束时间 2026-11-26 00:00:00" style="width: 220px" />
                  </template>
                </div>
              </div>

              <div class="form_row">
                <label class="field_label">自动创建</label>
                <a-checkbox v-model:checked="create.autoCreate">活动结束后自动创建（仅单梯度）</a-checkbox>
              </div>
              <div class="form_row">
                <label class="field_label">全站营销</label>
                <a-checkbox v-model:checked="create.enableFullSite">创建后同步报名全站营销</a-checkbox>
              </div>

              <div class="goods_box">
                <div class="goods_head">
                  <label>活动商品</label>
                  <a-button size="small" :loading="goodsLoading" @click="loadGoods">加载可选商品</a-button>
                  <span class="selected_text">已选 {{ selectedGoods.length }} 件</span>
                </div>
                <a-textarea v-model:value="create.goodsIds" :rows="2" placeholder="也可以直接填商品ID，多个用逗号或换行" style="width: 520px" />
                <div v-if="goodsRows.length" class="goods_pick">
                  <div class="pick_head">
                    <a-checkbox :checked="allGoodsChecked" @change="toggleAllGoods">全选本页</a-checkbox>
                    <span class="hint">勾选后优先使用勾选商品</span>
                  </div>
                  <div class="pick_list">
                    <label v-for="row in goodsRows" :key="row.goodsId" class="pick_item">
                      <a-checkbox :checked="selectedGoods.includes(String(row.goodsId))" @change="toggleGoods(row)" />
                      <img v-if="row.image" class="goods_img" :src="row.image" alt="" />
                      <div v-else class="goods_img placeholder" />
                      <div class="goods_text">
                        <div class="goods_name" :title="row.goodsName">{{ row.goodsName || '—' }}</div>
                        <div class="goods_id">ID: {{ row.goodsId }} · 库存 {{ row.quantity ?? 0 }}</div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              <div class="actions">
                <a-button type="primary" :disabled="loading" @click="previewCreate">预览创建</a-button>
                <span class="hint">预览只生成确认凭据，不会创建活动；确认后才提交。</span>
              </div>

              <p v-if="createPreview" class="preview_tip">
                已生成创建预览：{{ createRows.filter((row) => row.result === 'pending').length }} 件待创建，
                {{ createRows.filter((row) => row.result !== 'pending').length }} 件异常。确认后提交。
              </p>

              <div v-if="createRows.length" class="table-wrap">
                <table class="limit_table">
                  <thead>
                    <tr>
                      <th class="col_goods" data-key="goodsName">商品信息</th>
                      <th class="col_status" data-key="result">结果</th>
                      <th class="col_reason" data-key="message">说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in createRows" :key="row.goodsId">
                      <td class="col_goods">
                        <div class="goods_info_box">
                          <img v-if="row.image" class="goods_img" :src="row.image" alt="" />
                          <div v-else class="goods_img placeholder" />
                          <div class="name_id">
                            <div class="goods_name">{{ row.goodsName || '—' }}</div>
                            <div class="goods_id">ID: {{ row.goodsId }}</div>
                          </div>
                        </div>
                      </td>
                      <td class="col_status">{{ row.result === 'pending' ? '待创建' : (row.result || '—') }}</td>
                      <td class="col_reason">{{ row.message || '—' }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </a-tab-pane>

          <a-tab-pane key="manage" tab="活动管理">
            <section class="panel_card">
              <div class="manage_bar">
                <a-select v-model:value="manage.status" style="width: 140px" @change="loadActivities(1)">
                  <a-select-option value="active">进行中</a-select-option>
                  <a-select-option value="upcoming">未开始</a-select-option>
                  <a-select-option value="ended">已结束</a-select-option>
                  <a-select-option value="all">全部</a-select-option>
                </a-select>
                <a-input v-model:value="manage.keyword" placeholder="活动名称 / 商品名称 / 商品ID" style="width: 260px" allow-clear />
                <a-button type="primary" :disabled="loading" @click="loadActivities(1)">加载数据</a-button>
                <span class="selected_text">已勾选 {{ selectedCount }} 项</span>
                <a-button danger :disabled="loading || !selectedCount" @click="previewStop">批量结束</a-button>
                <span class="total_text">共 {{ total }} 个活动</span>
              </div>

              <a-spin :spinning="loading">
                <div v-if="filteredRows.length" class="table-wrap">
                  <table class="limit_table">
                    <thead>
                      <tr>
                        <th class="col_check"><a-checkbox :checked="allChecked" :indeterminate="someChecked" @change="toggleAll" /></th>
                        <th class="col_activity" data-key="activityName">活动名称</th>
                        <th class="col_goods" data-key="goodsName">活动商品</th>
                        <th class="col_shop" data-key="shopName">所属店铺</th>
                        <th class="col_discount" data-key="discountRange">折扣</th>
                        <th class="col_price" data-key="minGroupPriceYuan">拼单价</th>
                        <th class="col_price" data-key="minActivityPriceYuan">活动价</th>
                        <th class="col_time">活动时间</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in filteredRows" :key="rowKey(row)">
                        <td class="col_check">
                          <a-checkbox :checked="selectedKeys.includes(rowKey(row))" @change="toggleOne(row, $event)" />
                        </td>
                        <td class="col_activity">
                          <div class="activity_name" :title="row.activityName">{{ row.activityName || '—' }}</div>
                          <div class="activity_meta">
                            <span class="type_tag" :class="row.activityType === 12 ? 'blue' : 'orange'">{{ typeText[row.activityType] || '—' }}</span>
                            <span class="status_tag" :class="'s' + row.status">{{ statusText[row.status] || '—' }}</span>
                          </div>
                        </td>
                        <td class="col_goods">
                          <div class="goods_info_box">
                            <img v-if="row.image" class="goods_img" :src="row.image" alt="" />
                            <div v-else class="goods_img placeholder" />
                            <div class="name_id">
                              <div class="goods_name" :title="row.goodsName">{{ row.goodsName || '—' }}</div>
                              <div class="goods_id">ID: {{ row.goodsId }}</div>
                            </div>
                          </div>
                        </td>
                        <td class="col_shop">{{ row.shopName || shopName || '—' }}</td>
                        <td class="col_discount">{{ row.discountRange || '—' }}</td>
                        <td class="col_price">{{ priceText(row.minGroupPriceYuan, row.maxGroupPriceYuan) }}</td>
                        <td class="col_price">{{ priceText(row.minActivityPriceYuan, row.maxActivityPriceYuan) }}</td>
                        <td class="col_time">
                          <template v-if="row.activityType === 12">
                            <div>{{ row.startTime || '—' }}</div>
                            <div class="sub">{{ row.endTime || '' }}</div>
                          </template>
                          <span v-else>—</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div v-else class="emptyTip">暂无活动，请点「加载数据」</div>
              </a-spin>

              <div class="pager">
                <a-button size="small" :disabled="!canPrev" @click="loadActivities(pageNo - 1)">上一页</a-button>
                <span>第 {{ pageNo }} 页</span>
                <a-button size="small" :disabled="!canNext" @click="loadActivities(pageNo + 1)">下一页</a-button>
              </div>
            </section>
          </a-tab-pane>
        </a-tabs>

        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
        <p v-if="notice" class="ok-line">{{ notice }}</p>

        <section v-if="stopPreview" class="confirm_bar">
          <span>确认结束已勾选的 {{ stopRows.length }} 个活动？结束后不可恢复。</span>
          <a-space>
            <a-button @click="stopPreview = null">取消</a-button>
            <a-button danger type="primary" @click="confirmStop">确认结束</a-button>
          </a-space>
        </section>
        <section v-if="createPreview" class="confirm_bar">
          <span>确认创建 {{ createRows.filter((row) => row.result === 'pending').length }} 件商品的活动？</span>
          <a-space>
            <a-button @click="createPreview = null">取消</a-button>
            <a-button type="primary" @click="confirmCreate">确认创建</a-button>
          </a-space>
        </section>
        <section v-if="stopTask" class="task_bar">
          结束任务：{{ stopTask.state }}，成功 {{ stopTask.summary?.submitted || 0 }}，失败 {{ stopTask.summary?.failed || 0 }}
        </section>
        <section v-if="createTask" class="task_bar">
          创建任务：{{ createTask.state }}，成功 {{ createTask.summary?.submitted || 0 }}，失败 {{ createTask.summary?.failed || 0 }}
        </section>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.limit_page { display: flex; align-items: flex-start; gap: 16px; }
.limit_main { flex: 1; min-width: 0; }
.limit_tabs { background: transparent; }
.panel_card { padding: 16px; border-radius: 8px; background: #fff; border: 1px solid #f0f0f0; }
.type_row { display: flex; gap: 16px; margin-bottom: 18px; }
.type_card { width: 300px; padding: 14px 16px; border: 1px solid #e5e6eb; border-radius: 6px; cursor: pointer; background: #fff; }
.type_card.active { border-color: #3244df; box-shadow: 0 0 0 1px #3244df inset; }
.type_head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; color: #1d2129; }
.type_card p { margin: 0; color: #86909c; font-size: 12px; line-height: 1.6; }
.type_tag { display: inline-block; padding: 0 6px; border-radius: 2px; font-size: 12px; line-height: 18px; }
.type_tag.orange { color: #ff7d00; background: #fff3e8; }
.type_tag.blue { color: #3244df; background: #eef1ff; }
.form_row { display: flex; align-items: center; gap: 16px; margin-bottom: 14px; }
.form_row > .field_label { width: 78px; color: #4e5969; flex: none; }
.stage_box { margin: 2px 0 16px 94px; padding: 12px; background: #f7f8fa; border-radius: 6px; }
.stage_row { display: flex; align-items: center; gap: 10px; }
.stage_row + .stage_row { margin-top: 10px; }
.stage_label { width: 48px; color: #4e5969; }
.goods_box { margin-top: 6px; }
.goods_head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.goods_head > label { width: 78px; color: #4e5969; }
.selected_text { color: #4e5969; font-size: 13px; }
.hint { color: #86909c; font-size: 12px; }
.goods_pick { margin-top: 10px; border: 1px solid #f0f0f0; border-radius: 6px; padding: 10px; }
.pick_head { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
.pick_list { max-height: 260px; overflow: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pick_item { display: flex; align-items: center; gap: 8px; padding: 6px; border-radius: 4px; }
.pick_item:hover { background: #f7f8fa; }
.actions { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
.preview_tip { margin: 10px 0 0; color: #4e5969; font-size: 13px; }
.goods_info_box { display: flex; align-items: center; gap: 8px; }
.goods_img { width: 52px; height: 52px; border-radius: 4px; object-fit: cover; flex: none; background: #f2f3f5; display: block; }
.name_id { min-width: 0; }
.goods_name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #1d2129; }
.goods_id { margin-top: 4px; color: #86909c; font-size: 12px; }
.table-wrap { overflow: auto; }
.limit_table { width: 100%; min-width: 0; table-layout: fixed; border-collapse: collapse; }
.limit_table th, .limit_table td { border: none; border-bottom: 1px solid #f2f3f5; text-align: left; padding: 12px 16px; }
.limit_table th { background: #fafafa; font-weight: 400; color: #4e5969; }
.col_check { width: 42px; text-align: center !important; }
.col_activity { width: 200px; }
.col_goods { width: 280px; }
.col_shop { width: 120px; }
.col_discount { width: 90px; }
.col_price { width: 120px; }
.col_time { width: 180px; }
.col_status { width: 90px; }
.col_reason { width: 220px; }
.activity_name { color: #1d2129; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.activity_meta { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
.status_tag { font-size: 12px; }
.status_tag.s2 { color: #00a870; }
.status_tag.s5 { color: #3244df; }
.status_tag.s1 { color: #86909c; }
.sub { color: #86909c; font-size: 12px; }
.manage_bar { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
.total_text { margin-left: auto; color: #86909c; font-size: 12px; }
.pager { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 12px; color: #4e5969; }
.confirm_bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: 8px; background: #f5f8ff; color: #1d2129; }
.task_bar { padding: 10px 16px; border-radius: 8px; background: #f7f8fa; color: #1d2129; font-size: 13px; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
.warn { margin: 0; padding: 6px 10px; border-radius: 4px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.ok-line { margin: 0; color: #86909c; }
</style>
