<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { WarningFilled } from '@ant-design/icons-vue'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'

const { loading, errorText, call } = useZzbCall()

const picker = ref(null)
const shopIds = ref([])
const pickerReady = ref(false)
const filters = reactive({ source: 'goods', status: 'on_sale', draftStatus: 'draft', keyword: '', goodsIds: '' })
const searchMode = ref('range')
const pageSize = 50
const pageNo = ref(1)

const rows = ref([])
const total = ref(0)
const hasMore = ref(false)
const selectedKeys = ref([])
// 与源页面一致：1=遇到在售商品不删除（skip），0=遇到在售商品删除（off_sale_and_delete）
const onSalePolicy = ref('skip')
const preview = ref(null)
const pending = ref(null)
const task = ref(null)
const confirmOpen = ref(false)
const notice = ref('')
let taskTimer = 0

const goodsStatusOptions = [
  { label: '在售', value: 'on_sale' },
  { label: '下架', value: 'off_sale' },
  { label: '售罄', value: 'sold_out' },
]
const draftStatusOptions = [
  { label: '草稿箱', value: 'draft' },
  { label: '发布中', value: 'publishing' },
  { label: '已驳回', value: 'rejected' },
]
const sourceOptions = [
  { label: '普通商品', value: 'goods' },
  { label: '草稿类', value: 'draft' },
]
const statusOptions = computed(() => (filters.source === 'draft' ? draftStatusOptions : goodsStatusOptions))

const shopName = computed(() => {
  const id = shopIds.value[0]
  if (!id) return ''
  const shop = (picker.value?.getShops?.() || []).find((item) => String(item.shopId) === String(id))
  return shop?.shopName || ''
})

const displayRows = computed(() => (preview.value ? preview.value.rows : rows.value))
const pendingCount = computed(() => (preview.value ? preview.value.rows.filter((row) => row.result === 'pending').length : 0))
const skippedCount = computed(() => (preview.value ? preview.value.rows.filter((row) => row.result === 'skipped').length : 0))
const allChecked = computed(() => displayRows.value.length > 0 && displayRows.value.every((row) => selectedKeys.value.includes(rowKey(row))))
const someChecked = computed(() => selectedKeys.value.length > 0 && !allChecked.value)
const targetLabel = computed(() => (filters.source === 'draft' ? '删除草稿' : (onSalePolicy.value === 'skip' ? '删除（在售跳过）' : '删除（在售先下架）')))
const taskStateText = computed(() => {
  const state = task.value?.state
  if (state === 'completed') return '已完成'
  if (state === 'failed') return '失败'
  return '执行中'
})
const resultText = { submitted: '已提交', failed: '失败', unknown: '未知', pending: '待处理', skipped: '已跳过' }
const draftStatusText = { draft: '草稿箱', publishing: '发布中', rejected: '已驳回' }

function rowKey(row) {
  return filters.source === 'draft' ? String(row.commitId || '') : String(row.goodsId || '')
}

function beforeStatus(row) {
  if (filters.source === 'draft') return draftStatusText[row.status] || row.status || '—'
  if (row.onSale === true) return Number(row.quantity) === 0 ? '已售罄' : '上架'
  if (row.onSale === false) return '下架'
  return '—'
}

function afterStatus(row) {
  if (preview.value) {
    if (row.result === 'skipped') return { label: '不删除', cls: 'none' }
    return { label: '删除', cls: 'danger' }
  }
  if (!selectedKeys.value.includes(rowKey(row))) return null
  return { label: '删除', cls: 'danger' }
}

function displayId(row) {
  return filters.source === 'draft' ? String(row.commitId || row.goodsId || '') : String(row.goodsId || '')
}

function clearPreview() {
  preview.value = null
  pending.value = null
  task.value = null
  stopPolling()
}

function resetSelection() {
  selectedKeys.value = rows.value.map(rowKey).filter(Boolean)
}

async function query(page = 1) {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  loading.value = true
  errorText.value = ''
  notice.value = ''
  clearPreview()
  try {
    const args = { shopId: shopIds.value[0], page, pageSize }
    const tool = filters.source === 'draft' ? 'list_pdd_draft_goods' : 'list_pdd_goods'
    args.status = filters.source === 'draft' ? filters.draftStatus : filters.status
    if (tool === 'list_pdd_goods') {
      if (searchMode.value === 'ids') {
        const ids = splitList(filters.goodsIds)
        if (!ids.length) {
          notice.value = '请先填写商品ID'
          return
        }
        args.goodsIds = ids.slice(0, 50)
        delete args.status
      } else if (filters.keyword.trim()) {
        args.keyword = filters.keyword.trim()
      }
    }
    const result = await call(tool, args)
    if (!result) return
    const data = result.data || {}
    rows.value = Array.isArray(data.rows) ? data.rows : []
    total.value = Number(data.total) || rows.value.length
    hasMore.value = Boolean(data.hasMore)
    pageNo.value = page
    resetSelection()
    if (!rows.value.length) notice.value = '没有符合条件的商品，请调整筛选条件后重试'
  } finally {
    loading.value = false
  }
}

function onShopChange() {
  if (pickerReady.value) query(1)
}

function onPickerReady(ids) {
  pickerReady.value = true
  shopIds.value = Array.isArray(ids) ? ids : []
  if (shopIds.value[0]) query(1)
}

function onSourceChange() {
  if (pickerReady.value) query(1)
}

function toggleAll(event) {
  selectedKeys.value = event.target.checked ? displayRows.value.map(rowKey).filter(Boolean) : []
}

function toggleOne(row, event) {
  const key = rowKey(row)
  if (!key) return
  const next = new Set(selectedKeys.value)
  if (event.target.checked) next.add(key)
  else next.delete(key)
  selectedKeys.value = [...next]
}

function removeRow(row) {
  const key = rowKey(row)
  rows.value = rows.value.filter((item) => rowKey(item) !== key)
  selectedKeys.value = selectedKeys.value.filter((item) => item !== key)
  if (preview.value) {
    clearPreview()
    notice.value = '已移除商品，请重新预览'
  }
}

async function startPreview() {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  const ids = selectedKeys.value.slice()
  if (!ids.length) {
    errorText.value = '请先勾选要删除的商品'
    return
  }
  loading.value = true
  errorText.value = ''
  notice.value = ''
  clearPreview()
  try {
    const args = {
      shopId: shopIds.value[0],
      goodsIds: ids,
      source: filters.source,
      onSalePolicy: onSalePolicy.value,
    }
    if (filters.source === 'draft') args.draftStatus = filters.draftStatus
    const result = await call('preview_pdd_goods_delete', args)
    if (!result) return
    preview.value = result.data
    pending.value = { confirmToken: result.data?.confirmToken }
    notice.value = `预览已生成：${pendingCount.value} 件将删除，${skippedCount.value} 件跳过`
  } finally {
    loading.value = false
  }
}

function backToEdit() {
  clearPreview()
  resetSelection()
  notice.value = '已返回修改设置'
}

async function confirmDelete() {
  if (!pending.value?.confirmToken) return
  loading.value = true
  errorText.value = ''
  try {
    const result = await call('confirm_pdd_goods_delete', {
      confirmToken: pending.value.confirmToken,
      confirmed: true,
    })
    if (!result) return
    confirmOpen.value = false
    pending.value = null
    task.value = result.data
    if (task.value?.taskId) startPolling()
  } finally {
    loading.value = false
  }
}

function startPolling() {
  stopPolling()
  const tick = async () => {
    if (!task.value?.taskId) return
    const result = await call('get_pdd_goods_delete_task', { taskId: task.value.taskId })
    if (result) task.value = result.data
    const state = task.value?.state
    if (!result || state === 'running' || state === 'pending') taskTimer = setTimeout(tick, 2000)
  }
  taskTimer = setTimeout(tick, 2000)
}

function stopPolling() {
  if (!taskTimer) return
  clearTimeout(taskTimer)
  taskTimer = 0
}

onBeforeUnmount(stopPolling)
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="pdd_delete">
      <ZzbShopPicker
        ref="picker"
        v-model="shopIds"
        single
        storage-key="zzb-pdd-single-shop"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="pdd_delete_main">
        <section class="step-card">
          <div class="step-header">
            <span class="step-number">01</span>
            <strong>筛选商品</strong>
          </div>
          <div class="card-content">
            <a-radio-group v-if="filters.source === 'goods'" v-model:value="searchMode" button-style="solid" class="mode_tabs">
              <a-radio-button value="range">按范围搜索</a-radio-button>
              <a-radio-button value="ids">商品ID导入</a-radio-button>
            </a-radio-group>
            <a-form layout="inline" :colon="false">
              <a-form-item class="formItem" label="商品来源">
                <a-select v-model:value="filters.source" :options="sourceOptions" style="width: 140px" @change="onSourceChange" />
              </a-form-item>
              <a-form-item v-if="filters.source === 'draft' || searchMode === 'range'" class="formItem" label="商品状态">
                <a-select
                  v-if="filters.source === 'draft'"
                  v-model:value="filters.draftStatus"
                  :options="draftStatusOptions"
                  style="width: 140px"
                />
                <a-select v-else v-model:value="filters.status" :options="statusOptions" style="width: 140px" allow-clear />
              </a-form-item>
              <a-form-item v-if="filters.source === 'goods' && searchMode === 'range'" class="formItem" label="关键词">
                <a-input v-model:value="filters.keyword" placeholder="商品名称" style="width: 200px" allow-clear @press-enter="query(1)" />
              </a-form-item>
              <a-form-item v-if="filters.source === 'goods' && searchMode === 'ids'" class="formItem" label="商品ID">
                <a-textarea v-model:value="filters.goodsIds" placeholder="多个用逗号或换行" :rows="1" style="width: 240px" />
              </a-form-item>
              <a-form-item class="formItem">
                <a-button type="primary" :loading="loading" @click="query(1)">查询</a-button>
              </a-form-item>
            </a-form>
          </div>
        </section>

        <section class="step-card">
          <div class="step-header">
            <span class="step-number">02</span>
            <strong>修改设置</strong>
          </div>
          <div class="card-content">
            <div class="operate_item">
              <div class="label">状态修改为</div>
              <a-radio-group v-model:value="onSalePolicy" :disabled="Boolean(preview) || filters.source === 'draft'">
                <a-radio value="skip">遇到在售商品不删除</a-radio>
                <a-radio value="off_sale_and_delete">遇到在售商品删除（先下架再删）</a-radio>
              </a-radio-group>
              <div v-if="filters.source === 'draft'" class="field_hint">草稿类商品不受该设置影响</div>
            </div>
          </div>
        </section>

        <section class="step-card step-card_grow">
          <div class="step-header">
            <span class="step-number">03</span>
            <strong>修改内容预览</strong>
          </div>
          <div class="preview_panel">
            <div class="tips">
              <WarningFilled class="tips_icon" />
              <div class="table_tip">
                根据商品筛选共获取
                <div class="has_dashed">{{ total }}</div>
                件商品
                <template v-if="preview">
                  <span class="tips_comma">，</span>
                  <span>本次预览</span>
                  <div class="has_dashed">{{ preview.rows.length }}</div>
                  <span>件</span>
                </template>
              </div>
            </div>

            <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
            <p v-if="notice" class="ok-line">{{ notice }}</p>

            <a-spin :spinning="loading">
              <div v-if="displayRows.length" class="table-wrap">
                <table class="sale_table">
                  <thead>
                    <tr>
                      <th class="col_check">
                        <a-checkbox :checked="allChecked" :indeterminate="someChecked" @change="toggleAll" />
                      </th>
                      <th class="col_goods" data-key="goodsName">商品信息</th>
                      <th class="col_shop" data-key="shopName">归属店铺</th>
                      <th class="col_before" data-key="onSale">初始状态</th>
                      <th class="col_after" data-key="result">调整后状态</th>
                      <th class="col_ops">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in displayRows" :key="rowKey(row)">
                      <td class="col_check">
                        <a-checkbox :checked="selectedKeys.includes(rowKey(row))" @change="toggleOne(row, $event)" />
                      </td>
                      <td class="col_goods">
                        <div class="goods_info_box">
                          <img v-if="row.image" class="goods_img" :src="row.image" alt="" />
                          <div v-else class="goods_img placeholder" />
                          <div class="name_id">
                            <div class="goods_name" :title="row.goodsName">{{ row.goodsName || '—' }}</div>
                            <div class="goods_id">ID: {{ displayId(row) }}</div>
                          </div>
                        </div>
                      </td>
                      <td class="col_shop">{{ shopName || '—' }}</td>
                      <td class="col_before">{{ beforeStatus(row) }}</td>
                      <td class="col_after">
                        <template v-if="afterStatus(row)">
                          <span class="status_tag" :class="afterStatus(row).cls">{{ afterStatus(row).label }}</span>
                        </template>
                        <span v-else class="vm_sub">—</span>
                      </td>
                      <td class="col_ops">
                        <a-button type="link" size="small" @click="removeRow(row)">移除</a-button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="emptyTip">暂无商品，请先筛选并查询</div>
            </a-spin>

            <div v-if="hasMore || pageNo > 1" class="pager">
              <a-button size="small" :disabled="loading || pageNo <= 1" @click="query(pageNo - 1)">上一页</a-button>
              <span>第 {{ pageNo }} 页</span>
              <a-button size="small" :disabled="loading || !hasMore" @click="query(pageNo + 1)">下一页</a-button>
            </div>

            <div v-if="task" class="task_box">
              <div class="task_title">
                执行结果：{{ taskStateText }}
                <span class="task_summary">
                  已提交 {{ task.summary?.submitted ?? 0 }} 件，失败 {{ task.summary?.failed ?? 0 }} 件，未知 {{ task.summary?.unknown ?? 0 }} 件
                </span>
              </div>
              <ul class="task_list">
                <li v-for="row in task.rows" :key="row.goodsId || row.commitId">
                  {{ row.goodsId || row.commitId }} · {{ resultText[row.result] || row.result }}
                  <span v-if="row.message">· {{ row.message }}</span>
                </li>
              </ul>
              <div class="task_tip">删除不可逆；已提交只代表平台接受请求，请刷新列表确认最终状态。</div>
            </div>
          </div>
        </section>

        <div class="operate_btn_box">
          <template v-if="preview">
            <a-button :disabled="loading" @click="backToEdit">返回上一级</a-button>
            <a-button type="primary" danger :disabled="loading || !pendingCount" @click="confirmOpen = true">
              立即删除({{ pendingCount }})
            </a-button>
          </template>
          <a-button v-else-if="task" type="primary" :disabled="loading" @click="query(1)">刷新列表</a-button>
          <a-button v-else type="primary" :disabled="loading || !shopIds.length" @click="startPreview">
            修改内容预览
          </a-button>
        </div>
      </div>

      <a-modal
        :open="confirmOpen"
        title="确认删除"
        ok-text="确定删除"
        cancel-text="取消"
        :ok-button-props="{ danger: true }"
        :confirm-loading="loading"
        @cancel="confirmOpen = false"
        @ok="confirmDelete"
      >
        <p>本次将删除 <b>{{ pendingCount }}</b> 件商品（{{ targetLabel }}）。<b>删除不可恢复</b>，请确认预览内容无误。</p>
      </a-modal>
    </div>
  </a-config-provider>
</template>

<style scoped>
.pdd_delete { display: flex; align-items: flex-start; gap: 16px; }
.pdd_delete_main { flex: 1; min-width: 0; display: flex; flex-direction: column; }

.step-card {
  margin-bottom: 16px;
  padding: 16px;
  overflow: hidden;
  border-radius: 8px;
  border: 1px solid #ffffff;
  flex-shrink: 0;
  background-image:
    linear-gradient(180deg, rgba(219, 222, 255, 0.4) 0%, rgba(240, 243, 255, 0.6) 100%),
    url('https://static2.zzbtool.com/static/zzb_client/new_zzb_tool_app_imgs/goods_manage/img_bg_v2.png');
  background-size: 100% 100%;
  background-repeat: no-repeat;
}
.step-card_grow { flex-grow: 1; margin-bottom: 0; }
.step-header { display: flex; align-items: center; min-height: 24px; margin-bottom: 16px; gap: 10px; }
.step-header strong { font-size: 14px; font-weight: 600; color: #1d2129; }
.step-number {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  margin-right: 8px;
  flex-shrink: 0;
}
.step-number::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: #3244df;
  z-index: -1;
}
.step-number::after {
  content: '';
  position: absolute;
  top: 0;
  left: 10px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: rgba(50, 68, 223, 0.2);
  z-index: -2;
}
.card-content { position: relative; flex: 1; }
.preview_panel { padding: 16px; border-radius: 8px; background: #fff; }
.formItem { margin-bottom: 10px; }

.operate_item { min-height: 60px; }
.operate_item .label { margin-bottom: 14px; color: #1d2129; }
.field_hint { margin-top: 8px; color: #86909c; font-size: 12px; }

.tips { display: flex; align-items: flex-start; margin-bottom: 16px; color: #1d2129; }
.tips_icon { margin-top: 4px; margin-right: 6px; color: #ff7d00; }
.table_tip { display: flex; align-items: center; }
.has_dashed { border-bottom: 1px dashed #3244df; padding-bottom: 1px; color: #3244df; margin: 0 4px; }
.tips_comma { margin-left: 4px; }

.table-wrap { overflow: auto; }
.sale_table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.sale_table th,
.sale_table td { padding: 12px 10px; border-bottom: 1px solid #f0f0f0; font-size: 13px; text-align: left; }
.sale_table th { background: #f8f8f8; font-weight: 500; color: #1d2129; }
.sale_table tbody tr:hover td { background: #f7f8fa; }
.col_check { width: 52px; text-align: center !important; }
.col_goods { width: auto; }
.col_shop { width: 140px; }
.col_before { width: 110px; }
.col_after { width: 140px; }
.col_ops { width: 80px; }

.goods_info_box { display: flex; align-items: center; width: 100%; }
.goods_img { width: 44px; height: 44px; margin-right: 8px; border-radius: 4px; background: #f2f3f5; flex: none; object-fit: cover; display: block; }
.mode_tabs { margin-bottom: 12px; }
.name_id { display: flex; flex-direction: column; justify-content: space-between; height: 40px; width: calc(100% - 50px); }
.goods_name { width: 100%; height: 20px; font-size: 14px; color: #1d2129; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.goods_id { height: 17px; font-size: 12px; color: #86909c; }

.status_tag { display: inline-block; padding: 2px 10px; border-radius: 4px; font-size: 13px; }
.status_tag.danger { background: #ffece8; color: #f53f3f; }
.status_tag.none { background: #f3f4f5; color: #86909c; }
.vm_sub { color: #86909c; }

.warn { margin: 0 0 8px; padding: 4px 8px; border-radius: 3px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
.ok-line { margin: 0 0 8px; color: #86909c; }
.emptyTip { padding: 32px; text-align: center; color: #86909c; }
.pager { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 12px; color: #4e5969; }

.task_box { margin-top: 16px; padding: 12px; border-radius: 8px; background: #f5f8ff; }
.task_title { font-size: 14px; font-weight: 600; color: #1d2129; }
.task_summary { margin-left: 12px; font-size: 12px; font-weight: 400; color: #4e5969; }
.task_list { margin: 8px 0 0; padding-left: 18px; color: #4e5969; font-size: 12px; line-height: 1.8; }
.task_tip { margin-top: 8px; color: #86909c; font-size: 12px; }

.operate_btn_box {
  position: sticky;
  bottom: 0;
  z-index: 10;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  padding: 16px 0;
  background: #fff;
}
.operate_btn_box::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: 24px;
  background: #fff;
}
.operate_btn_box :deep(.ant-btn) { height: 42px; font-size: 16px; padding: 10px 16px; display: flex; align-items: center; }
</style>
