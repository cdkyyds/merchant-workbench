<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'

const { loading, errorText, call } = useZzbCall()
const picker = ref(null)
const shopIds = ref([])
const pickerReady = ref(false)
const mode = ref('unified')
const goodsIds = ref('')
const goodsRows = ref([])
const goodsLoading = ref(false)
const unified = reactive({ images: [], foodLicenseNo: '', urlInput: '' })
const perRows = ref([])
const rules = ref(null)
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
const resultRows = computed(() => preview.value?.rows || task.value?.rows || [])
const remaining = computed(() => Math.max(0, 10 - unified.images.length))

function addUnifiedUrl() {
  const value = unified.urlInput.trim()
  if (!value) return
  if (unified.images.length >= 10) {
    errorText.value = '最多 10 张标签图'
    return
  }
  unified.images.push(value)
  unified.urlInput = ''
}

function readFiles(event) {
  const files = [...(event.target.files || [])]
  event.target.value = ''
  for (const file of files) {
    if (unified.images.length >= 10) {
      errorText.value = '最多 10 张标签图'
      break
    }
    if (file.size > 3 * 1024 * 1024) {
      errorText.value = '单张图片不能超过 3MB'
      continue
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (unified.images.length < 10) unified.images.push(String(reader.result || ''))
    }
    reader.readAsDataURL(file)
  }
}

function removeUnified(index) {
  unified.images.splice(index, 1)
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
    perRows.value = goodsRows.value.map((row) => ({ goodsId: String(row.goodsId), goodsName: row.goodsName, image: row.image, labelImage: '', foodLicenseNo: '' }))
  } finally {
    goodsLoading.value = false
  }
}

async function queryRules() {
  if (!shopIds.value[0]) {
    errorText.value = '请先在左侧勾选一家在线店铺'
    return
  }
  const ids = splitList(goodsIds.value)
  if (!ids.length) {
    errorText.value = '请先填写商品ID'
    return
  }
  const result = await call('get_pdd_label_pic_rules', { shopId: shopIds.value[0], goodsIds: ids })
  if (!result) return
  rules.value = result.data
}

function readPerImage(event, row) {
  const file = event.target.files?.[0]
  if (!file) return
  if (file.size > 3 * 1024 * 1024) {
    errorText.value = '单张图片不能超过 3MB'
    event.target.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    row.labelImage = String(reader.result || '')
  }
  reader.readAsDataURL(file)
  event.target.value = ''
}

function buildPayload() {
  const shopId = shopIds.value[0]
  const ids = splitList(goodsIds.value)
  if (!ids.length) throw new Error('请先填写商品ID')
  if (mode.value === 'unified') {
    if (!unified.images.length) throw new Error('请上传或填写标签图')
    if (unified.foodLicenseNo && !/^SC[0-9]{14}$/.test(unified.foodLicenseNo)) throw new Error('食品生产许可证编号须为 SC + 14 位数字')
    return {
      shopId,
      goodsIds: ids,
      images: [...unified.images],
      ...(unified.foodLicenseNo ? { foodLicenseNo: unified.foodLicenseNo } : {}),
    }
  }
  const items = perRows.value
    .filter((row) => row.labelImage)
    .map((row) => ({
      goodsId: String(row.goodsId),
      images: [row.labelImage],
      ...(row.foodLicenseNo ? { foodLicenseNo: row.foodLicenseNo } : {}),
    }))
  if (!items.length) throw new Error('请至少给一件商品上传标签图')
  return { shopId, goodsIds: ids, perGoodsItems: items }
}

async function previewLabel() {
  let payload
  try {
    payload = buildPayload()
  } catch (err) {
    errorText.value = err.message
    return
  }
  errorText.value = ''
  const result = await call('preview_pdd_goods_label_pic', payload)
  if (!result) return
  preview.value = { rows: result.data.rows || [], token: result.data.confirmToken }
  pending.value = null
  task.value = null
}

async function confirmLabel() {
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
  perRows.value = []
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
    <div class="label_page">
      <ZzbShopPicker
        ref="picker"
        v-model="shopIds"
        single
        storage-key="zzb-pdd-single-shop"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="label_main">
        <section class="panel_card">
          <a-tabs v-model:activeKey="mode">
            <a-tab-pane key="unified" tab="按照统一图片上传" />
            <a-tab-pane key="per" tab="单个商品批量上传" />
          </a-tabs>

          <div class="form_row">
            <span class="field_label">商品ID</span>
            <a-textarea v-model:value="goodsIds" :rows="2" placeholder="多个用逗号或换行" style="width: 520px" />
            <a-button :loading="goodsLoading" @click="loadGoods">加载商品</a-button>
            <a-button :disabled="loading" @click="queryRules">查询图片要求</a-button>
          </div>

          <div v-if="rules" class="rules_box">
            <div>包装标签图：{{ rules.status === 'required' ? '必填' : rules.status === 'optional' ? '选填' : '未知' }}</div>
            <div>食品生产许可证：{{ rules.foodLicenseRequired === true ? '必填' : rules.foodLicenseRequired === false ? '不需要' : '未知' }}</div>
            <div v-if="rules.message" class="hint">{{ rules.message }}</div>
          </div>

          <template v-if="mode === 'unified'">
            <div class="form_row">
              <span class="field_label">标签图</span>
              <a-input v-model:value="unified.urlInput" placeholder="图片 URL，回车添加" style="width: 360px" @press-enter="addUnifiedUrl" />
              <a-button @click="addUnifiedUrl">添加</a-button>
              <input type="file" accept="image/*" multiple :disabled="remaining === 0" @change="readFiles" />
            </div>
            <div class="form_row">
              <span class="field_label">食品许可证</span>
              <a-input v-model:value="unified.foodLicenseNo" placeholder="SC + 14 位数字，不需要可留空" style="width: 320px" />
            </div>
            <div class="thumbs">
              <div v-for="(pic, index) in unified.images" :key="index" class="thumb">
                <img :src="pic" alt="" />
                <a class="thumb_del" @click="removeUnified(index)">删除</a>
              </div>
              <span class="hint">已上传 {{ unified.images.length }} / 10 张，单张 ≤ 3MB</span>
            </div>
          </template>

          <template v-else>
            <div v-if="perRows.length" class="table-wrap">
              <table class="label_table">
                <thead><tr><th class="col_goods" data-key="goodsName">商品信息</th><th class="col_pic" data-key="labelImage">标签图</th><th class="col_license" data-key="foodLicenseNo">食品许可证</th></tr></thead>
                <tbody>
                  <tr v-for="row in perRows" :key="row.goodsId">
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
                    <td class="col_pic">
                      <input type="file" accept="image/*" @change="readPerImage($event, row)" />
                      <img v-if="row.labelImage" class="label_thumb" :src="row.labelImage" alt="" />
                    </td>
                    <td class="col_license">
                      <a-input v-model:value="row.foodLicenseNo" placeholder="SC + 14 位数字，可留空" style="width: 200px" />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="emptyTip">先填商品ID并点「加载商品」</div>
          </template>

          <div class="actions">
            <a-button type="primary" :disabled="loading" @click="previewLabel">预览标签图</a-button>
            <span class="hint">批量上传会替换原有标签，单个上传是在原有基础上新增；预览确认后才提交。</span>
          </div>

          <p v-if="preview" class="preview_tip">
            已生成预览：{{ resultRows.filter((row) => row.result === 'pending').length }} 件待执行，
            {{ resultRows.filter((row) => row.result !== 'pending').length }} 件异常。
          </p>
          <div v-if="resultRows.length" class="table-wrap">
            <table class="label_table">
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
          <span>确认对 {{ resultRows.filter((row) => row.result === 'pending').length }} 件商品提交标签图？</span>
          <a-space>
            <a-button @click="preview = null">取消</a-button>
            <a-button type="primary" @click="confirmLabel">确认执行</a-button>
          </a-space>
        </section>
        <section v-if="task" class="task_bar">
          标签图任务：{{ task.state }}，成功 {{ task.summary?.submitted || 0 }}，失败 {{ task.summary?.failed || 0 }}
        </section>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.label_page { display: flex; align-items: flex-start; gap: 16px; }
.label_main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.panel_card { padding: 16px; border-radius: 8px; background: #fff; border: 1px solid #f0f0f0; }
.form_row { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
.form_row > .field_label { width: 90px; color: #4e5969; flex: none; }
.rules_box { margin-bottom: 14px; padding: 10px 12px; border-radius: 6px; background: #f7f9ff; border: 1px solid #e3e8ff; color: #4e5969; font-size: 13px; line-height: 1.8; }
.thumbs { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-left: 102px; }
.thumb { position: relative; }
.thumb img { width: 64px; height: 64px; object-fit: cover; border-radius: 4px; border: 1px solid #f0f0f0; }
.thumb_del { position: absolute; right: 0; bottom: 0; padding: 0 4px; font-size: 12px; color: #fff; background: rgba(0,0,0,.55); cursor: pointer; border-radius: 0 0 4px 0; }
.label_thumb { width: 48px; height: 48px; object-fit: cover; border-radius: 4px; margin-left: 8px; }
.actions { display: flex; align-items: center; gap: 12px; margin-top: 8px; }
.hint { color: #86909c; font-size: 12px; }
.goods_info_box { display: flex; align-items: center; gap: 8px; }
.goods_img { width: 48px; height: 48px; border-radius: 4px; object-fit: cover; flex: none; background: #f2f3f5; display: block; }
.name_id { min-width: 0; }
.goods_name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #1d2129; }
.goods_id { margin-top: 4px; color: #86909c; font-size: 12px; }
.table-wrap { overflow: auto; margin-top: 12px; }
.label_table { width: 100%; table-layout: fixed; border-collapse: collapse; }
.label_table th, .label_table td { border: none; border-bottom: 1px solid #f2f3f5; text-align: left; padding: 12px 16px; vertical-align: middle; }
.label_table th { background: #fafafa; font-weight: 400; color: #4e5969; }
.col_goods { width: 320px; }
.col_pic { width: 220px; }
.col_license { width: 240px; }
.col_status { width: 100px; }
.col_reason { width: 240px; }
.preview_tip { margin: 10px 0 0; color: #4e5969; font-size: 13px; }
.confirm_bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: 8px; background: #f5f8ff; color: #1d2129; }
.task_bar { padding: 10px 16px; border-radius: 8px; background: #f7f8fa; color: #1d2129; font-size: 13px; }
.emptyTip { padding: 24px; text-align: center; color: #86909c; }
.warn { margin: 0; padding: 6px 10px; border-radius: 4px; background: #fff6e4; color: #ff7d00; border: 1px solid #fddfb6; }
</style>
