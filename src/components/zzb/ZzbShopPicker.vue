<script setup>
// 拼多多「店铺选择」：还原至尊宝客户端左侧店铺面板（搜索 / 全选 / 店铺勾选 / 生效状态），
// 额外限制单次最多勾选 5 家（对应 get_pdd_store_assets、get_pdd_shop_statistics 的 shopIds 上限）。
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'
import { rememberShops } from '@/store/pageShop.js'

const props = defineProps({
  // 已选店铺 ID 列表（v-model）
  modelValue: { type: Array, default: () => [] },
  // 单次最多勾选店铺数
  max: { type: Number, default: 5 },
  // 单选：商品、营销、直通车这些接口一次只收一家店
  single: { type: Boolean, default: false },
  // 记忆已勾选店铺的本地存储键，两个页面共用同一份勾选结果
  storageKey: { type: String, default: 'zzb-pdd-shop-picker' },
})

const emit = defineEmits(['update:modelValue', 'change', 'ready'])

const connection = useConnectionStore()
const shops = ref([])
const selected = ref([])
const keyword = ref('')
const loading = ref(false)
const errorText = ref('')
// 勾选被 5 家上限拒绝时 +1，用于强制重渲染勾选框（勾选框是受控的，值没变不会自动回滚）
const renderTick = ref(0)
// 用户是否手动改过勾选：手动改过之后刷新店铺列表不再自动补默认店铺
const touched = ref(false)

function isOnline(shop) {
  return shop.loginStatus === 'online'
}

// 资产/统计接口都要求「商品管理功能包」有效
function packValid(shop) {
  return shop.goodsPack?.status === 'valid'
}

function packTip(shop) {
  const time = shop.goodsPack?.expiresTime
  return time ? `商品管理功能包有效期：${time}` : '商品管理功能包未开通或已过期'
}

// 在线优先、有效功能包优先，与客户端排序一致
const orderedShops = computed(() => {
  const weight = (shop) => {
    if (!isOnline(shop)) return 2
    return packValid(shop) ? 0 : 1
  }
  return shops.value
    .map((shop, index) => ({ shop, index }))
    .sort((a, b) => weight(a.shop) - weight(b.shop) || a.index - b.index)
    .map((item) => item.shop)
})

const visibleShops = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) return orderedShops.value
  return orderedShops.value.filter((shop) =>
    String(shop.shopName || '').toLowerCase().includes(key) || String(shop.shopId).includes(key),
  )
})

const selectableIds = computed(() => orderedShops.value.filter(isOnline).map((shop) => shop.shopId))

// 在线店铺全部被勾选时才算全选（在线店铺多于上限时永远显示「全选」，提示用户还有未选店铺）
const allSelected = computed(() => {
  const pool = selectableIds.value
  return pool.length > 0 && pool.every((id) => selected.value.includes(id))
})

function readStored() {
  try {
    const raw = localStorage.getItem(props.storageKey)
    // 没有存过返回 null；存过空数组说明用户主动清空了勾选，需要保留这个意图
    if (raw == null) return null
    const list = JSON.parse(raw)
    return Array.isArray(list) ? list.map(String) : null
  } catch {
    return null
  }
}

function persist(list) {
  try {
    localStorage.setItem(props.storageKey, JSON.stringify(list))
  } catch {
    /* 本地存储不可用时忽略，不影响查询 */
  }
}

function defaultIds() {
  const limit = props.single ? 1 : props.max
  return orderedShops.value
    .filter(isOnline)
    .slice(0, limit)
    .map((shop) => shop.shopId)
}

function commit(next, fromUser = true) {
  const limit = props.single ? 1 : props.max
  const unique = [...new Set(next.filter(Boolean))].slice(0, limit)
  const changed = unique.length !== selected.value.length || unique.some((id, index) => id !== selected.value[index])
  selected.value = unique
  if (fromUser) touched.value = true
  persist(unique)
  emit('update:modelValue', unique)
  rememberShops(shops.value)
  if (changed && fromUser) emit('change', unique)
}

// 刷新店铺后校正勾选：掉线店铺自动取消，首次加载或未手动改过时补默认最多 5 家
function restoreSelection() {
  const onlineSet = new Set(shops.value.filter(isOnline).map((shop) => shop.shopId))
  let next = selected.value.filter((id) => onlineSet.has(id))
  if (!next.length && !touched.value) {
    // 有本地记忆就按记忆恢复（空数组表示用户主动清空过），没有记忆则默认勾选最多 5 家在线店铺
    const stored = readStored()
    next = stored ? stored.filter((id) => onlineSet.has(id)) : defaultIds()
  }
  commit(next, false)
}

async function load(refreshLogin = false) {
  if (!connection.zzbOnline) {
    errorText.value = connection.zzbMessage || '至尊宝没有连上。'
    shops.value = []
    emit('ready', [])
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const token = await connection.ensureZzbToken()
    if (!token) throw new Error(connection.zzbMessage || '请先打开并登录至尊宝。')
    const data = await callZzbTool('list_pdd_shops_detail', refreshLogin ? { refreshLogin: true } : {}, token)
    if (data?.ok === false) throw new Error(data.message || '读取店铺失败')
    shops.value = Array.isArray(data.data?.rows) ? data.data.rows : []
    rememberShops(shops.value)
    restoreSelection()
    emit('ready', selected.value)
  } catch (error) {
    shops.value = []
    errorText.value = error instanceof Error ? error.message : '读取店铺失败'
    emit('ready', [])
  } finally {
    loading.value = false
  }
}

function toggleAll() {
  if (allSelected.value) {
    commit([], true)
    return
  }
  const pool = selectableIds.value
  if (!pool.length) {
    message.warning('没有在线店铺可勾选，请先在至尊宝客户端登录店铺')
    return
  }
  if (pool.length > props.max) message.info(`单次最多查询 ${props.max} 家店铺，已按顺序勾选前 ${props.max} 家`)
  commit(pool.slice(0, props.max), true)
}

function onCheck(shop, event) {
  const checked = event.target.checked
  if (props.single) {
    commit(checked ? [shop.shopId] : [], true)
    return
  }
  if (checked && selected.value.length >= props.max) {
    message.warning(`单次最多查询 ${props.max} 家店铺，请先取消其它店铺`)
    // 勾选框是受控的且值没变，递增 tick 换 key 强制回到未勾选状态
    renderTick.value += 1
    return
  }
  const next = new Set(selected.value)
  if (checked) next.add(shop.shopId)
  else next.delete(shop.shopId)
  commit([...next], true)
}

watch(
  () => connection.zzbOnline,
  (online) => {
    if (online) load()
    else {
      shops.value = []
      errorText.value = connection.zzbMessage || '至尊宝没有连上。'
      emit('ready', [])
    }
  },
  { immediate: true },
)

function getShops() {
  return shops.value
}

defineExpose({ load, selected, getShops })
</script>

<template>
  <aside class="zzb_shop_picker">
    <div class="picker_head">
      <span class="title">店铺选择</span>
      <a-tooltip title="至尊宝未提供通过工作台新增店铺的 MCP 能力，请在至尊宝客户端左侧「店铺选择 → 新店铺登录」里登录新店铺">
        <span class="text_btn disabled_like">新店铺登录</span>
      </a-tooltip>
    </div>

    <a-input v-model:value="keyword" class="search_shop" placeholder="请输入店铺名称或店铺ID" allow-clear>
      <template #suffix>
        <img
          class="search_icon"
          alt=""
          src="https://static2.zzbtool.com/static/zzb_client/sear_icon.png"
        />
      </template>
    </a-input>

    <div class="select_tools">
      <button v-if="!single" class="text_btn all_btn" :disabled="loading || !selectableIds.length" @click="toggleAll">
        {{ allSelected ? '取消全选' : '全选' }}
        <span class="count">{{ shops.length }}</span>
      </button>
      <span v-else class="limit_tip">单店操作</span>
      <div class="select_right">
        <span class="limit_tip">{{ single ? `已选 ${selected.length}/1` : `已选 ${selected.length}/${max}` }}</span>
        <button class="text_btn refresh_shop" :disabled="loading" title="重新读取店铺列表并检测登录状态" @click="load(true)">
          刷新店铺
        </button>
      </div>
    </div>

    <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>

    <a-spin :spinning="loading">
      <div class="shop_list">
        <div
          v-for="shop in visibleShops"
          :key="`${shop.shopId}-${renderTick}`"
          class="shop_item"
          :class="{ offline: !isOnline(shop) }"
        >
          <a-checkbox
            class="self_check_box"
            :checked="selected.includes(shop.shopId)"
            :disabled="!isOnline(shop)"
            @change="onCheck(shop, $event)"
          >
            <div class="shop_name" :title="shop.shopName">{{ shop.shopName || shop.shopId }}</div>
            <div class="shop_id_line">店铺ID：{{ shop.shopId }}</div>
          </a-checkbox>
          <div class="shop_state">
            <span v-if="!isOnline(shop)" class="state badge_offline">离线</span>
            <a-tooltip v-else-if="packValid(shop)" placement="top" :title="packTip(shop)">
              <span class="state badge_ok">生效</span>
            </a-tooltip>
            <a-tooltip v-else placement="top" :title="packTip(shop)">
              <span class="state badge_bad">无效</span>
            </a-tooltip>
          </div>
        </div>
        <div v-if="!visibleShops.length" class="emptyTip">
          {{ shops.length ? '没有匹配的店铺' : '暂无店铺，请先在至尊宝客户端登录拼多多店铺' }}
        </div>
      </div>
    </a-spin>

    <p class="foot_tip">{{ single ? '商品、营销、直通车按单店查询，请勾选一家在线店铺' : `店铺资产与统计接口单次最多查询 ${max} 家店铺` }}</p>
  </aside>
</template>

<style scoped>
.zzb_shop_picker {
  width: 246px;
  flex: none;
  box-sizing: border-box;
  padding: 16px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #f0f0f0;
}
.picker_head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 15px;
}
.picker_head .title {
  font-size: 16px;
  font-weight: 500;
  line-height: 22.4px;
  color: #1d2129;
}
.text_btn {
  border: 0;
  padding: 0;
  background: transparent;
  color: #3244df;
  font-size: 12px;
  cursor: pointer;
}
.text_btn:disabled {
  color: #c9cdd4;
  cursor: not-allowed;
}
.text_btn.disabled_like:hover {
  text-decoration: none;
}
.search_shop {
  border-radius: 4px;
}
.search_icon {
  width: 18px;
  height: 18px;
  cursor: pointer;
}
.select_tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid #e5e6eb;
}
.all_btn .count {
  margin-left: 4px;
  color: #86909c;
}
.limit_tip {
  font-size: 12px;
  color: #86909c;
}
.select_right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.disabled_like {
  color: #c9cdd4;
  cursor: not-allowed;
}
.refresh_shop {
  font-size: 12px;
}
.shop_list {
  max-height: calc(100vh - 380px);
  min-height: 120px;
  overflow: auto;
}
.shop_item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 10px 8px 10px 3px;
  border-bottom: 1px solid rgba(112, 112, 112, 0.1);
}
.shop_item.offline .shop_name,
.shop_item.offline .shop_id_line {
  color: #c9cdd4;
}
.self_check_box {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}
.shop_name {
  width: 138px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
  color: #1d2129;
}
.shop_id_line {
  margin-top: 2px;
  font-size: 12px;
  color: #c9cdd4;
}
.shop_state {
  flex: none;
  font-size: 12px;
}
.state.badge_ok {
  color: #00b42a;
}
.state.badge_bad {
  color: #ff2a00;
}
.state.badge_offline {
  color: #86909c;
}
.warn {
  margin: 8px 0 0;
  padding: 4px 8px;
  border-radius: 3px;
  background: #fff6e4;
  color: #ff7d00;
  border: 1px solid #fddfb6;
  font-size: 12px;
}
.foot_tip {
  margin: 8px 0 0;
  font-size: 12px;
  color: #86909c;
}
.emptyTip {
  padding: 24px 0;
  text-align: center;
  color: #86909c;
  font-size: 12px;
}
</style>
