<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { DownOutlined, UpOutlined, WarningFilled } from '@ant-design/icons-vue'
import { splitList, useZzbCall } from '@/composables/useZzbCall.js'
import ZzbShopPicker from '@/components/zzb/ZzbShopPicker.vue'

const { loading, errorText, call } = useZzbCall()

const picker = ref(null)
const shopIds = ref([])
const pickerReady = ref(false)
const filters = reactive({ status: 'on_sale', keyword: '', goodsIds: '' })
const searchMode = ref('range')
const pageSize = 50
const pageNo = ref(1)

const rows = ref([])
const total = ref(0)
const hasMore = ref(false)
const selectedKeys = ref([])
// 与源页面一致：默认改 SKU 规格名
const targetType = ref('sku')
const submitMode = ref('publish')
const skuKeywordChecked = ref(false)
const skuKeywords = ref('')
const ruleList = reactive([
  { key: 'replace', label: '替换关键词', checked: false, first: '', second: '', placeholder1: '请输入需替换内容', placeholder2: '请输入替换内容' },
  { key: 'affix', label: '增加前后缀', checked: true, first: '', second: '', placeholder1: '请输入前缀', placeholder2: '请输入后缀', tip: '多个规格情况下，新增前后缀是每个规格都会新增设置的前后缀内容' },
  { key: 'remove_words', label: '删除关键词', checked: false, first: '', placeholder: '多个关键词需要空格分割，例如：鞋子 超级 ....' },
  { key: 'filter', label: '过滤内容', checked: false, modes: [2, 3, 4, 5], options: [
    { label: '去除英文', value: 1 },
    { label: '去除数字', value: 2 },
    { label: '去除空格', value: 3 },
    { label: '去除逗号', value: 4 },
    { label: '去除英文逗号', value: 5 },
  ] },
])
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
const modeMap = { 1: 'english', 2: 'digits', 3: 'spaces', 4: 'all_commas', 5: 'en_comma' }

const shopName = computed(() => {
  const id = shopIds.value[0]
  if (!id) return ''
  const shop = (picker.value?.getShops?.() || []).find((item) => String(item.shopId) === String(id))
  return shop?.shopName || ''
})

const displayRows = computed(() => (preview.value ? preview.value.rows : rows.value))
const pendingCount = computed(() => (preview.value ? preview.value.rows.filter((row) => row.result === 'pending').length : 0))
const skippedCount = computed(() => (preview.value ? preview.value.rows.filter((row) => row.result === 'skipped').length : 0))
const failedCount = computed(() => (preview.value ? preview.value.rows.filter((row) => row.result === 'failed').length : 0))
const allChecked = computed(() => displayRows.value.length > 0 && displayRows.value.every((row) => selectedKeys.value.includes(String(row.goodsId))))
const someChecked = computed(() => selectedKeys.value.length > 0 && !allChecked.value)
const submitLabel = computed(() => (submitMode.value === 'draft' ? '保存草稿' : '立即修改'))
const taskStateText = computed(() => {
  const state = task.value?.state
  if (state === 'completed') return '已完成'
  if (state === 'failed') return '失败'
  return '执行中'
})
const resultText = { submitted: '已提交', failed: '失败', unknown: '未知', pending: '待处理', skipped: '已跳过' }

function rowKey(row) {
  return String(row.goodsId || '')
}

function displayId(row) {
  return String(row.goodsId || '')
}

function rowAfter(row) {
  if (!preview.value) return null
  if (row.result === 'skipped') return { type: 'none', text: row.message || '无变化' }
  if (row.result === 'failed') return { type: 'fail', text: row.message || '无法修改' }
  if (targetType.value === 'goods') return { type: 'ok', text: row.afterName || '—' }
  return { type: 'ok', text: `${(row.skuChanges || []).length} 个规格` }
}

function moveRule(index, step) {
  const next = index + step
  if (next < 0 || next >= ruleList.length) return
  const list = [...ruleList]
  const [item] = list.splice(index, 1)
  list.splice(next, 0, item)
  ruleList.splice(0, ruleList.length, ...list)
}

function buildRules() {
  const rules = []
  for (const item of ruleList) {
    if (!item.checked) continue
    if (item.key === 'replace') {
      if (!item.first.trim()) return { error: '替换关键词：请填写需替换内容' }
      rules.push({ type: 'replace', search: item.first, replaceWith: item.second })
    } else if (item.key === 'affix') {
      if (!item.first && !item.second) return { error: '增加前后缀：请至少填写前缀或后缀' }
      rules.push({ type: 'affix', prefix: item.first, suffix: item.second })
    } else if (item.key === 'remove_words') {
      if (!item.first.trim()) return { error: '删除关键词：请填写要删除的关键词' }
      rules.push({ type: 'remove_words', words: item.first.trim() })
    } else if (item.key === 'filter') {
      if (!item.modes.length) return { error: '过滤内容：请至少选择一项' }
      rules.push({ type: 'filter', modes: item.modes.map((value) => modeMap[value]) })
    }
  }
  if (!rules.length) return { error: '请至少勾选一条修改规则' }
  return { rules }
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
    if (searchMode.value === 'ids') {
      const ids = splitList(filters.goodsIds)
      if (!ids.length) {
        notice.value = '请先填写商品ID'
        return
      }
      args.goodsIds = ids.slice(0, 50)
    } else {
      if (filters.status) args.status = filters.status
      if (filters.keyword.trim()) args.keyword = filters.keyword.trim()
    }
    const result = await call('list_pdd_goods', args)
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
    errorText.value = '请先勾选要修改标题的商品'
    return
  }
  const built = buildRules()
  if (built.error) {
    errorText.value = built.error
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
      targetType: targetType.value,
      submitMode: submitMode.value,
      rules: built.rules,
    }
    if (targetType.value === 'sku' && skuKeywordChecked.value) {
      const keywords = splitList(skuKeywords.value)
      if (!keywords.length) {
        errorText.value = '关键词筛选中：请填写 SKU 关键词'
        return
      }
      args.skuKeywords = keywords
    }
    const result = await call('preview_pdd_goods_title', args)
    if (!result) return
    preview.value = result.data
    pending.value = { confirmToken: result.data?.confirmToken }
    notice.value = `预览已生成：${pendingCount.value} 件将修改，${skippedCount.value} 件无变化${failedCount.value ? `，${failedCount.value} 件不可修改` : ''}`
  } finally {
    loading.value = false
  }
}

function backToEdit() {
  clearPreview()
  resetSelection()
  notice.value = '已返回修改设置'
}

async function confirmTitle() {
  if (!pending.value?.confirmToken) return
  loading.value = true
  errorText.value = ''
  try {
    const result = await call('confirm_pdd_goods_title', {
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
    const result = await call('get_pdd_goods_title_task', { taskId: task.value.taskId })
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
    <div class="pdd_title">
      <ZzbShopPicker
        ref="picker"
        v-model="shopIds"
        single
        storage-key="zzb-pdd-single-shop"
        @change="onShopChange"
        @ready="onPickerReady"
      />
      <div class="pdd_title_main">
        <section class="step-card">
          <div class="step-header">
            <span class="step-number">01</span>
            <strong>筛选商品</strong>
          </div>
          <div class="card-content">
            <a-radio-group v-model:value="searchMode" button-style="solid" class="mode_tabs">
              <a-radio-button value="range">按范围搜索</a-radio-button>
              <a-radio-button value="ids">商品ID导入</a-radio-button>
            </a-radio-group>
            <a-form layout="inline" :colon="false">
              <a-form-item v-if="searchMode === 'range'" class="formItem" label="商品状态">
                <a-select v-model:value="filters.status" :options="goodsStatusOptions" style="width: 140px" allow-clear />
              </a-form-item>
              <a-form-item v-if="searchMode === 'range'" class="formItem" label="关键词">
                <a-input v-model:value="filters.keyword" placeholder="商品名称" style="width: 200px" allow-clear @press-enter="query(1)" />
              </a-form-item>
              <a-form-item v-else class="formItem" label="商品ID">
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
            <a-radio-group v-model:value="targetType" option-type="button" button-style="solid" style="margin-bottom: 16px">
              <a-radio-button value="goods">商品标题</a-radio-button>
              <a-radio-button value="sku">SKU标题</a-radio-button>
            </a-radio-group>

            <div v-if="targetType === 'sku'" class="sku_keyword_line">
              <a-checkbox v-model:checked="skuKeywordChecked" />
              <span class="label">包含关键词</span>
              <a-input
                v-model:value="skuKeywords"
                :disabled="!skuKeywordChecked"
                placeholder="筛选包含关键词的sku，多个关键词之间用逗号分隔"
                style="width: 420px"
              />
            </div>

            <div class="rule_list">
              <div v-for="(item, index) in ruleList" :key="item.key" class="rule_item">
                <div class="rule_main">
                  <a-checkbox v-model:checked="item.checked" />
                  <span class="rule_label">{{ item.label }}</span>
                  <template v-if="item.key === 'replace'">
                    <a-input v-model:value="item.first" :disabled="!item.checked" :placeholder="item.placeholder1" style="width: 220px" />
                    <span class="rule_divider">替换为</span>
                    <a-input v-model:value="item.second" :disabled="!item.checked" :placeholder="item.placeholder2" style="width: 220px" />
                  </template>
                  <template v-else-if="item.key === 'affix'">
                    <a-input v-model:value="item.first" :disabled="!item.checked" :placeholder="item.placeholder1" style="width: 220px" />
                    <span class="rule_divider">&amp;</span>
                    <a-input v-model:value="item.second" :disabled="!item.checked" :placeholder="item.placeholder2" style="width: 220px" />
                  </template>
                  <template v-else-if="item.key === 'remove_words'">
                    <a-input v-model:value="item.first" :disabled="!item.checked" :placeholder="item.placeholder" style="width: 460px" />
                  </template>
                  <template v-else-if="item.key === 'filter'">
                    <a-checkbox-group v-model:value="item.modes" :disabled="!item.checked" :options="item.options" />
                  </template>
                </div>
                <div class="rule_ops">
                  <a-button type="text" size="small" :disabled="index === 0" @click="moveRule(index, -1)"><UpOutlined /></a-button>
                  <a-button type="text" size="small" :disabled="index === ruleList.length - 1" @click="moveRule(index, 1)"><DownOutlined /></a-button>
                </div>
              </div>
            </div>

            <div class="submit_mode_line">
              <span class="label">提交方式</span>
              <a-radio-group v-model:value="submitMode">
                <a-radio value="publish">立即修改发布</a-radio>
                <a-radio value="draft">仅保存为草稿</a-radio>
              </a-radio-group>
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
                      <th v-if="targetType === 'goods'" class="col_before">原标题</th>
                      <th class="col_after" data-key="afterName">{{ targetType === 'goods' ? '调整后标题' : 'SKU 变更' }}</th>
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
                            <div class="goods_name" :title="row.goodsName">{{ row.goodsName || row.beforeName || '—' }}</div>
                            <div class="goods_id">ID: {{ displayId(row) }}</div>
                          </div>
                        </div>
                      </td>
                      <td class="col_shop">{{ shopName || '—' }}</td>
                      <td v-if="targetType === 'goods'" class="col_before">
                        <div class="before_title" :title="preview ? row.beforeName : (row.goodsName || '')">
                          {{ preview ? (row.beforeName || '—') : (row.goodsName || '—') }}
                        </div>
                      </td>
                      <td class="col_after">
                        <template v-if="targetType === 'goods'">
                          <template v-if="rowAfter(row)">
                            <span :class="['after_title', rowAfter(row).type]">{{ rowAfter(row).text }}</span>
                          </template>
                          <span v-else class="vm_sub">—</span>
                        </template>
                        <template v-else>
                          <template v-if="preview && row.skuChanges && row.skuChanges.length">
                            <div v-for="change in row.skuChanges" :key="change.skuId" class="sku_change">
                              <span class="sku_before">{{ change.beforeSpec }}</span>
                              <span class="sku_arrow">→</span>
                              <span class="sku_after">{{ change.afterSpec }}</span>
                            </div>
                          </template>
                          <span v-else-if="preview" class="vm_sub">{{ row.message || '无变化' }}</span>
                          <span v-else class="vm_sub">—</span>
                        </template>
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
                <li v-for="row in task.rows" :key="row.goodsId">
                  {{ row.goodsId }} · {{ resultText[row.result] || row.result }}
                  <span v-if="row.message">· {{ row.message }}</span>
                </li>
              </ul>
              <div class="task_tip">
                {{ submitMode === 'draft' ? '草稿模式只保存到拼多多草稿箱，不会发布上线。' : '每件商品间隔 6 秒提交，请刷新列表确认最终标题。' }}
              </div>
            </div>
          </div>
        </section>

        <div class="operate_btn_box">
          <template v-if="preview">
            <a-button :disabled="loading" @click="backToEdit">返回上一级</a-button>
            <a-button type="primary" :disabled="loading || !pendingCount" @click="confirmOpen = true">
              {{ submitLabel }}({{ pendingCount }})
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
        :title="submitMode === 'draft' ? '确认保存草稿' : '确认改标题'"
        :ok-text="submitMode === 'draft' ? '确定保存' : '确定修改'"
        cancel-text="取消"
        :confirm-loading="loading"
        @cancel="confirmOpen = false"
        @ok="confirmTitle"
      >
        <p>
          本次将修改 <b>{{ pendingCount }}</b> 件{{ targetType === 'goods' ? '商品标题' : '商品 SKU 规格名' }}，提交方式：
          <b>{{ submitMode === 'draft' ? '仅保存为草稿' : '立即修改发布' }}</b>。请核对预览内容。
        </p>
      </a-modal>
    </div>
  </a-config-provider>
</template>

<style scoped>
.pdd_title { display: flex; align-items: flex-start; gap: 16px; }
.pdd_title_main { flex: 1; min-width: 0; display: flex; flex-direction: column; }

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

.sku_keyword_line { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.sku_keyword_line .label { color: #1d2129; }

.rule_list { display: flex; flex-direction: column; gap: 10px; }
.rule_item { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.rule_main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.rule_label { min-width: 84px; color: #1d2129; }
.rule_divider { color: #86909c; }
.rule_ops { display: flex; align-items: center; }

.submit_mode_line { display: flex; align-items: center; gap: 8px; margin-top: 16px; }
.submit_mode_line .label { color: #1d2129; }

.tips { display: flex; align-items: flex-start; margin-bottom: 16px; color: #1d2129; }
.tips_icon { margin-top: 4px; margin-right: 6px; color: #ff7d00; }
.table_tip { display: flex; align-items: center; }
.has_dashed { border-bottom: 1px dashed #3244df; padding-bottom: 1px; color: #3244df; margin: 0 4px; }
.tips_comma { margin-left: 4px; }

.table-wrap { overflow: auto; }
.sale_table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.sale_table th,
.sale_table td { padding: 12px 10px; border-bottom: 1px solid #f0f0f0; font-size: 13px; text-align: left; vertical-align: top; }
.sale_table th { background: #f8f8f8; font-weight: 500; color: #1d2129; }
.sale_table tbody tr:hover td { background: #f7f8fa; }
.col_check { width: 52px; text-align: center !important; }
.col_goods { width: auto; }
.col_shop { width: 130px; }
.col_before { width: 220px; }
.col_after { width: auto; }
.col_ops { width: 80px; }

.goods_info_box { display: flex; align-items: center; width: 100%; }
.goods_img { width: 44px; height: 44px; margin-right: 8px; border-radius: 4px; background: #f2f3f5; flex: none; object-fit: cover; display: block; }
.mode_tabs { margin-bottom: 12px; }
.name_id { display: flex; flex-direction: column; justify-content: space-between; height: 40px; width: calc(100% - 50px); }
.goods_name { width: 100%; height: 20px; font-size: 14px; color: #1d2129; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.goods_id { height: 17px; font-size: 12px; color: #86909c; }
.before_title { color: #4e5969; word-break: break-all; }
.after_title { color: #1d2129; word-break: break-all; }
.after_title.none { color: #86909c; }
.after_title.fail { color: #f53f3f; }
.sku_change { margin-bottom: 6px; color: #4e5969; word-break: break-all; }
.sku_before { color: #86909c; }
.sku_arrow { margin: 0 6px; color: #86909c; }
.sku_after { color: #1d2129; }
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
