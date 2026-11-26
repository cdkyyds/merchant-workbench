<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'

const { loading, errorText, call } = useZzbCall()
const picker = ref(null)
const shopIds = ref([])
const pickerReady = ref(false)
const activeTab = ref('main')
const goodsIds = ref('')
const goodsRows = ref([])
const goodsLoading = ref(false)
const mainForm = reactive({ action: 'replace', position: 1, positions: [1], swapFrom: 1, swapTo: 2, image: '' })
const skuForm = reactive({ action: 'replace_all', keyword: '', matchType: 'contains', mainPicIndex: 1, image: '' })
const preview = ref(null)
const pending = ref(null)
const task = ref(null)
const notice = ref('')
let timer = 0

const shopName = computed(() => {
  const id = shopIds.value[0]
  if (!id) return ''
  const shop = (picker.value?.getShops?.() || []).find((item) => String(item.shopId) === String(id))
  return shop?.shopName || ''
})
const currentForm = computed(() => (activeTab.value === 'main' ? mainForm : skuForm))
const positionOptions = Array.from({ length: 10 }, (_, i) => ({ label: `第 ${i + 1} 张`, value: i + 1 }))
const mainPicOptions = Array.from({ length: 5 }, (_, i) => ({ label: `第 ${i + 1} 张`, value: i + 1 }))
const resultRows = computed(() => preview.value?.rows || task.value?.rows || [])

function readImage(event, target) {
  const file = event.target.files?.[0]
  if (!file) return
  if (file.size > 3 * 1024 * 1024) {
    errorText.value = '图片不能超过 3MB'
    event.target.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    target.image = String(reader.result || '')
  }
  reader.readAsDataURL(file)
  event.target.value = ''
}

async function loadGoods() {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  const ids = splitList(goodsIds.value)
  if (!ids.length) {
    errorText.value = '请先填写商品ID'
    return
  }
  goodsLoading.value = true
  try {
    const result = await call('list_pdd_goods', { shopId: shopIds.value[0], goodsIds: ids, pageSize: 50 })
    if (!result) return
    goodsRows.value = result.data.rows || []
  } finally {
    goodsLoading.value = false
  }
}

function buildArgs() {
  const shopId = shopIds.value[0]
  const ids = splitList(goodsIds.value)
  if (!ids.length) throw new Error('请先填写商品ID')
  if (activeTab.value === 'main') {
    const args = { shopId, goodsIds: ids, action: mainForm.action }
    if (mainForm.action === 'replace') {
      if (!mainForm.image) throw new Error('请上传或填写新主图')
      args.position = Number(mainForm.position) || 1
      args.image = mainForm.image
    } else if (mainForm.action === 'delete') {
      if (!mainForm.positions.length) throw new Error('请选择要删除的主图')
      args.positions = mainForm.positions.map(Number)
    } else {
      args.swapFrom = Number(mainForm.swapFrom) || 1
      args.swapTo = Number(mainForm.swapTo) || 2
    }
    return { tool: 'preview_pdd_goods_main_pic', args }
  }
  const args = { shopId, goodsIds: ids, action: skuForm.action }
  if (skuForm.action === 'replace_by_keyword') {
    if (!skuForm.keyword.trim()) throw new Error('请填写 SKU 关键词')
    if (!skuForm.image) throw new Error('请上传或填写新 SKU 图')
    args.keyword = skuForm.keyword.trim()
    args.matchType = skuForm.matchType
    args.image = skuForm.image
  } else if (skuForm.action === 'replace_all') {
    if (!skuForm.image) throw new Error('请上传或填写新 SKU 图')
    args.image = skuForm.image
  } else {
    args.mainPicIndex = Number(skuForm.mainPicIndex) || 1
  }
  return { tool: 'preview_pdd_goods_sku_pic', args }
}

async function previewImage() {
  let payload
  try {
    payload = buildArgs()
  } catch (err) {
    errorText.value = err.message
    return
  }
  errorText.value = ''
  const result = await call(payload.tool, payload.args)
  if (!result) return
  preview.value = { rows: result.data.rows || [], token: result.data.confirmToken }
  pending.value = null
  task.value = null
}

async function confirmImage() {
  if (!preview.value?.token) return
  const result = await call('confirm_pdd_goods_image_task', { confirmToken: preview.value.token, confirmed: true })
  if (!result) return
  pending.value = { taskId: result.data.taskId }
  preview.value = null
  poll()
}

async function poll() {
  if (!pending.value?.taskId) return
  const result = await call('get_pdd_goods_image_task', { taskId: pending.value.taskId })
  if (!result) return
  task.value = result.data
  if (!['completed', 'failed'].includes(String(result.data.state || ''))) {
    timer = window.setTimeout(poll, 3000)
  }
}

function onShopChange() {
  goodsRows.value = []
  preview.value = null
  task.value = null
}
function onPickerReady(ids) {
  pickerReady.value = true
  if (ids?.length) notice.value = ''
}
onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
})
</script>

<template>
  <a-config-provider :locale="zhCN">
    <div class="image_page">
      <ZzbShopPicker
        ref="picker"
        v-model="shopIds"
        single
        storage-key="zzb-pdd-single-shop"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="image_main">
        <section class="panel_card">
          <a-tabs v-model:activeKey="activeTab">
            <a-tab-pane key="main" tab="主图">
              <div class="form_row">
                <span class="field_label">操作</span>
                <a-radio-group v-model:value="mainForm.action">
                  <a-radio value="replace">批量替换主图</a-radio>
                  <a-radio value="delete">批量删除主图</a-radio>
                  <a-radio value="swap">批量交换主图顺序</a-radio>
                </a-radio-group>
              </div>
              <template v-if="mainForm.action === 'replace'">
                <div class="form_row">
                  <span class="field_label">替换位置</span>
                  <a-select v-model:value="mainForm.position" :options="positionOptions" style="width: 140px" />
                </div>
                <div class="form_row">
                  <span class="field_label">新主图</span>
                  <a-input v-model:value="mainForm.image" placeholder="图片 URL，或选择本地图片" style="width: 420px" />
                  <input type="file" accept="image/*" @change="readImage($event, mainForm)" />
                </div>
                <div v-if="mainForm.image" class="preview_thumb">
                  <img :src="mainForm.image" alt="" />
                </div>
              </template>
              <template v-else-if="mainForm.action === 'delete'">
                <div class="form_row">
                  <span class="field_label">删除位置</span>
                  <a-checkbox-group v-model:value="mainForm.positions" :options="positionOptions" />
                </div>
              </template>
              <template v-else>
                <div class="form_row">
                  <span class="field_label">交换</span>
                  <a-select v-model:value="mainForm.swapFrom" :options="positionOptions" style="width: 130px" />
                  <span>和</span>
                  <a-select v-model:value="mainForm.swapTo" :options="positionOptions" style="width: 130px" />
                  <span>互换</span>
                </div>
              </template>
            </a-tab-pane>

            <a-tab-pane key="sku" tab="SKU图">
              <div class="form_row">
                <span class="field_label">操作</span>
                <a-radio-group v-model:value="skuForm.action">
                  <a-radio value="replace_by_keyword">SKU关键词替换</a-radio>
                  <a-radio value="replace_all">SKU图全部替换</a-radio>
                  <a-radio value="from_main_pic">主图替换SKU图</a-radio>
                </a-radio-group>
              </div>
              <template v-if="skuForm.action === 'replace_by_keyword'">
                <div class="form_row">
                  <span class="field_label">匹配方式</span>
                  <a-radio-group v-model:value="skuForm.matchType">
                    <a-radio value="contains">包含关键词</a-radio>
                    <a-radio value="exact">精准匹配</a-radio>
                  </a-radio-group>
                </div>
                <div class="form_row">
                  <span class="field_label">关键词</span>
                  <a-input v-model:value="skuForm.keyword" placeholder="SKU 名称里的关键词" style="width: 240px" />
                </div>
              </template>
              <div v-if="skuForm.action !== 'from_main_pic'" class="form_row">
                <span class="field_label">新 SKU 图</span>
                <a-input v-model:value="skuForm.image" placeholder="图片 URL，或选择本地图片" style="width: 420px" />
                <input type="file" accept="image/*" @change="readImage($event, skuForm)" />
              </div>
              <div v-else class="form_row">
                <span class="field_label">使用主图</span>
                <a-select v-model:value="skuForm.mainPicIndex" :options="mainPicOptions" style="width: 140px" />
              </div>
              <div v-if="skuForm.image" class="preview_thumb">
                <img :src="skuForm.image" alt="" />
              </div>
            </a-tab-pane>
          </a-tabs>

          <div class="form_row">
            <span class="field_label">商品ID</span>
            <a-textarea v-model:value="goodsIds" :rows="2" placeholder="多个用逗号或换行" style="width: 520px" />
            <a-button :loading="goodsLoading" @click="loadGoods">加载商品</a-button>
          </div>

          <div class="actions">
            <a-button type="primary" :disabled="loading" @click="previewImage">预览改图</a-button>
            <span class="hint">预览只生成确认凭据，确认后才提交；单张图片不超过 3MB。</span>
          </div>

          <div v-if="goodsRows.length" class="table-wrap">
            <table class="img_table">
              <thead><tr><th class="col_goods" data-key="goodsName">商品信息</th><th class="col_status" data-key="status">状态</th></tr></thead>
              <tbody>
                <tr v-for="row in goodsRows" :key="row.goodsId">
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
                  <td class="col_status">{{ row.status || (row.onSale ? '在售' : '下架') }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-if="preview" class="preview_tip">
            已生成预览：{{ resultRows.filter((row) => row.result === 'pending').length }} 件待执行，
            {{ resultRows.filter((row) => row.result !== 'pending').length }} 件异常。
          </p>
          <div v-if="resultRows.length" class="table-wrap">
            <table class="img_table">
              <thead><tr><th class="col_goods" data-key="goodsName">商品信息</th><th class="col_status" data-key="result">结果</th><th class="col_reason" data-key="message">说明</th></tr></thead>
              <tbody>
                <tr v-for="row in resultRows" :key="row.goodsId">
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
                  <td class="col_status">{{ row.result === 'pending' ? '待执行' : (row.result || '—') }}</td>
                  <td class="col_reason">{{ row.message || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
        <section v-if="preview" class="confirm_bar">
          <span>确认对 {{ resultRows.filter((row) => row.result === 'pending').length }} 件商品执行改图？</span>
          <a-space>
            <a-button @click="preview = null">取消</a-button>
            <a-button type="primary" @click="confirmImage">确认执行</a-button>
          </a-space>
        </section>
        <section v-if="task" class="task_bar">
          改图任务：{{ task.state }}，成功 {{ task.summary?.submitted || 0 }}，失败 {{ task.summary?.failed || 0 }}
        </section>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.image_page { display: flex; align-items: flex-start; gap: 16px; }
.image_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.panel_card { padding: 16px; border-radius: 8px; background: #fff; border: 1px solid #f0f0f0; }
.form_row { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
.form_row > .field_label { width: 78px; color: #4e5969; flex: none; }
.preview_thumb img { width: 88px; height: 88px; object-fit: cover; border-radius: 6px; border: 1px solid #f0f0f0; margin-left: 90px; }
.actions { display: flex; align-items: center; gap: 12px; margin-top: 8px; }
.hint { color: #86909c; font-size: 12px; }
.goods_info_box { display: flex; align-items: center; gap: 8px; }
.goods_img { width: 52px; height: 52px; border-radius: 4px; object-fit: cover; flex: none; background: #f2f3f5; display: block; }
.name_id { min-width: 0; }
.goods_name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #1d2129; }
.goods_id { margin-top: 4px; color: #86909c; font-size: 12px; }
.table-wrap { overflow: auto; margin-top: 12px; }
.img_table { width: 100%; table-layout: fixed; border-collapse: collapse; }
.img_table th, .img_table td { border: none; border-bottom: 1px solid #f2f3f5; text-align: left; padding: 12px 16px; }
.img_table th { background: #fafafa; font-weight: 400; color: #4e5969; }
.col_goods { width: 360px; }
.col_status { width: 100px; }
.col_reason { width: 260px; }
.preview_tip { margin: 10px 0 0; color: #4e5969; font-size: 13px; }
.confirm_bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: 8px; background: #f5f8ff; color: #1d2129; }
.task_bar { padding: 10px 16px; border-radius: 8px; background: #f7f8fa; color: #1d2129; font-size: 13px; }
.warn { margin: 0; padding: 6px 10px; border-radius: 4px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
</style>
