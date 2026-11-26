<script setup>
import { computed, reactive, ref, watch } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'
import ZzbRefresh from '@/components/zzb/ZzbRefresh.vue'
import AiSummary from '@/components/zzb/AiSummary.vue'
import { useAiSummary } from '@/composables/useAiSummary.js'

const connection = useConnectionStore()
const { text: aiText, loading: aiLoading, error: aiError, summarize } = useAiSummary()

const loginOptions = [
  { label: '在线', value: 'online' },
  { label: '离线', value: 'offline' },
]
const buyOptions = [
  { label: '有效', value: 'valid' },
  { label: '无效', value: 'expired' },
]

const filters = reactive({ keyword: '', featureStatus: undefined, loginStatus: undefined })
const rows = ref([])
const allRows = ref([])
const groupFilter = ref([])
const groupOpen = ref(false)
const updatedAt = ref('')
const loading = ref(false)
const errorText = ref('')
const notice = ref('')
const selected = ref([])

const allChecked = computed(() => rows.value.length > 0 && selected.value.length === rows.value.length)

const groupOptions = computed(() => {
  const map = new Map()
  for (const row of allRows.value) {
    const name = row.groupName || '未分组'
    map.set(name, (map.get(name) || 0) + 1)
  }
  return [...map.entries()].map(([name, count]) => ({ name, count }))
})

async function call(tool, args) {
  const token = await connection.ensureZzbToken()
  if (!token) throw new Error(connection.zzbMessage || '请先打开并登录小尊宝。')
  const data = await callZzbTool(tool, args || {}, token)
  if (data?.ok === false) throw new Error(data.message || '调用失败')
  return data
}

function argsFromFilters(refresh) {
  const args = {}
  const keyword = filters.keyword.trim()
  if (keyword) args.keyword = keyword
  if (filters.loginStatus) args.status = filters.loginStatus
  if (filters.featureStatus) args.featureStatus = filters.featureStatus
  if (refresh) args.refreshLogin = true
  return args
}

async function load(refresh = false) {
  if (!connection.zzbOnline) {
    errorText.value = connection.zzbMessage || '小尊宝没有连上。'
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const data = await call('list_pdd_shops_detail', argsFromFilters(refresh))
    allRows.value = data.data?.rows || []
    rows.value = applyGroupFilter(allRows.value)
    updatedAt.value = data.data?.更新时间 || formatNow()
    selected.value = selected.value.filter((id) => rows.value.some((row) => row.shopId === id))
    summarize({
      feature: '拼多多店铺列表',
      tool: 'list_pdd_shops_detail',
      args: argsFromFilters(refresh),
      data: data.data,
    })
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '读取店铺失败'
  } finally {
    loading.value = false
  }
}

function applyGroupFilter(list) {
  if (!groupFilter.value.length) return list
  return list.filter((row) => groupFilter.value.includes(row.groupName || '未分组'))
}

function toggleGroupName(name) {
  const next = new Set(groupFilter.value)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  groupFilter.value = [...next]
  rows.value = applyGroupFilter(allRows.value)
  selected.value = selected.value.filter((id) => rows.value.some((row) => row.shopId === id))
}

function formatNow() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

function search() {
  load(false)
}

function reset() {
  filters.keyword = ''
  filters.featureStatus = undefined
  filters.loginStatus = undefined
  groupFilter.value = []
  load(false)
}

function refresh() {
  load(true)
}

function toggleAll(event) {
  selected.value = event.target.checked ? rows.value.map((row) => row.shopId) : []
}

function toggleOne(id, event) {
  const next = new Set(selected.value)
  if (event.target.checked) next.add(id)
  else next.delete(id)
  selected.value = [...next]
}

function isOnline(row) {
  return row.loginStatus === 'online' || row.status === 1
}

function loginText(row) {
  if (row.loginStatus === 'unknown') return '状态未知'
  return isOnline(row) ? '在线' : '离线'
}

function packsOf(row) {
  const list = []
  if (row.throughTrainPack) list.push({ name: 'PDD直通车功能包', pack: row.throughTrainPack })
  if (row.goodsPack) list.push({ name: '商品管理功能包', pack: row.goodsPack })
  return list
}

function packValid(pack) {
  return pack?.status === 'valid'
}

async function openBackend(row) {
  notice.value = ''
  errorText.value = ''
  const relogin = !isOnline(row)
  try {
    const data = await call('open_pdd_shop_backend', { shopId: row.shopId, relogin })
    const online = isOnline(row)
    notice.value = data.data?.opened
      ? `已打开「${row.shopName || row.shopId}」的${online ? '店铺后台' : '重新登录窗口'}。`
      : (data.message || '店铺登录已失效，请在小尊宝客户端里重新登录。')
    if (data.data?.needsRelogin && data.data?.loginUrl) notice.value = `${row.shopName || row.shopId} 登录已失效，登录页：${data.data.loginUrl}`
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '没有打开后台'
  }
}

watch(() => connection.zzbOnline, (online) => {
  if (online) load(false)
}, { immediate: true })
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="pdd_shop_list">
      <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
      <div class="search_bar">
        <div class="zzbSearFormBox search_item">
          <a-form layout="inline" :label-col="{ style: { fontWeight: 'none', fontSize: '14px' } }" label-align="right" :colon="false">
            <a-row :gutter="[14, 0]">
              <a-col>
                <a-form-item class="formItem" label="店铺信息" :colon="false">
                  <a-input v-model:value="filters.keyword" placeholder="请输入店铺名称或店铺ID" allow-clear @press-enter="search" />
                </a-form-item>
              </a-col>
              <a-col>
                <a-form-item class="formItem" label="订购信息" :colon="false">
                  <a-select v-model:value="filters.featureStatus" placeholder="请选择" :options="buyOptions" allow-clear />
                </a-form-item>
              </a-col>
              <a-col>
                <a-form-item class="formItem" label="登录状态" :colon="false">
                  <a-select v-model:value="filters.loginStatus" placeholder="请选择店铺状态" :options="loginOptions" allow-clear />
                </a-form-item>
              </a-col>
              <a-col>
                <a-form-item class="formItem" :colon="false">
                  <a-space :size="8">
                    <a-button type="primary" :disabled="loading" @click="search">
                      <template #icon><i class="icon-a-zu6695 searchIcon" /></template>
                      搜索
                    </a-button>
                    <a-button :disabled="loading" @click="reset">
                      <template #icon><i class="icon-shuaxin resetIcon" /></template>
                      重置
                    </a-button>
                  </a-space>
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </div>
      </div>

      <div class="content">
        <div class="handler_box">
          <div class="handler_left">
            <div class="select_num_box">已勾选<span class="sel_num">{{ selected.length || 0 }}</span>项</div>
            <a-space :size="12">
              <a-tooltip title="当前 MCP 未提供批量订购，请在小尊宝客户端操作">
                <a-button type="link" disabled>
                  <template #icon><span class="icon-a-zu1409712 btnIcon" /></template>
                  批量订购
                </a-button>
              </a-tooltip>
              <a-tooltip title="当前 MCP 未提供加入分组，请在小尊宝客户端操作">
                <a-button type="link" disabled>
                  <template #icon><span class="icon-run-in btnIcon" /></template>
                  加入分组
                </a-button>
              </a-tooltip>
              <a-tooltip title="当前 MCP 未提供删除店铺，请在小尊宝客户端操作">
                <a-button type="link" danger disabled>
                  <template #icon><span class="icon-shanchu btnIcon" /></template>
                  批量删除
                </a-button>
              </a-tooltip>

            </a-space>
          </div>
          <a-space class="handler_right" :size="8">
            <ZzbRefresh :update-time="updatedAt" :disabled="loading" @click="refresh" />
            <a-tooltip title="当前 MCP 未提供工作台导入与添加店铺，请在小尊宝客户端操作">
              <a-button disabled>添加店铺</a-button>
            </a-tooltip>
          </a-space>
        </div>

        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
        <p v-if="notice" class="ok-line">{{ notice }}</p>

        <div class="shopTable">
          <div class="zzb_table">
            <div class="zzb_tr zzb_tr_head">
              <div class="zzb_tr_item check"><a-checkbox :checked="allChecked" @change="toggleAll" /></div>
              <div class="zzb_tr_item" data-key="shopName">店铺名称
                <a-popover v-model:open="groupOpen" trigger="click" placement="bottomLeft" :arrow="false" overlay-class-name="zzbGroupPop">
                  <template #content>
                    <div class="group_panel">
                      <div class="group_panel_head">
                        <span>分组</span>
                        <a class="light-color" @click="groupFilter = []; rows = applyGroupFilter(allRows)">清空</a>
                      </div>
                      <div class="group_panel_body">
                        <label v-for="item in groupOptions" :key="item.name" class="group_panel_item">
                          <a-checkbox :checked="groupFilter.includes(item.name)" @change="toggleGroupName(item.name)" />
                          <span class="group_panel_name">{{ item.name }}</span>
                          <span class="light-color">({{ item.count }})</span>
                        </label>
                        <div v-if="!groupOptions.length" class="light-color">暂无分组数据</div>
                      </div>
                    </div>
                  </template>
                  <div class="group_entry" :class="{ active: groupFilter.length }">
                    {{ groupFilter.length ? `已选：${groupFilter.length}` : '分组' }}
                    <span class="icon-a-zu12842 group_entry_icon" />
                  </div>
                </a-popover>
              </div>
              <div class="zzb_tr_item" data-key="shopId">店铺ID</div>
              <div class="zzb_tr_item" data-key="loginStatus">登录状态</div>
              <div class="zzb_tr_item" data-key="groupName">分组名</div>
              <div class="zzb_tr_item" data-key="goodsPack">功能包状态</div>
              <div class="zzb_tr_item ops_col">操作</div>
            </div>
            <div v-if="!rows.length" class="emptyTip">暂无店铺数据</div>
            <div
              v-for="row in rows"
              :key="row.shopId"
              class="zzb_tr"
              :class="{ grayBgColor: !isOnline(row) }"
            >
              <div class="zzb_tr_item check"><a-checkbox :checked="selected.includes(row.shopId)" @change="toggleOne(row.shopId, $event)" /></div>
              <div class="zzb_tr_item">{{ row.shopName || '—' }}</div>
              <div class="zzb_tr_item">{{ row.shopId }}</div>
              <div class="zzb_tr_item">
                <a-badge v-if="loginText(row) === '在线'" status="processing" text="在线" />
                <a-badge v-else-if="loginText(row) === '离线'" status="error" text="离线" />
                <a-badge v-else status="default" text="状态未知" />
              </div>
              <div class="zzb_tr_item">{{ row.groupName || '未分组' }}</div>
              <div class="zzb_tr_item">
                <div v-if="!packsOf(row).length">--</div>
                <div v-else class="pack_list">
                  <template v-for="item in packsOf(row)" :key="item.name">
                    <a-tooltip v-if="packValid(item.pack)" placement="top" :title="`有效期:${item.pack.expiresTime || ''}`">
                      <a-space :size="12">
                        <div>{{ item.name }}</div>
                        <div class="feature_status" type="success">有效</div>
                      </a-space>
                    </a-tooltip>
                    <a-space v-else :size="12">
                      <div>{{ item.name }}</div>
                      <div class="feature_status" type="warn">无效</div>
                    </a-space>
                  </template>
                </div>
              </div>
              <div class="zzb_tr_item ops_col">
                <a-space>
                  <a-button type="link" :disabled="loading" @click="openBackend(row)">
                    {{ isOnline(row) ? '打开后台' : '登录' }}
                  </a-button>
                  <a-tooltip title="当前 MCP 未提供删除店铺，请在小尊宝客户端操作">
                    <a-button type="link" danger disabled>删除</a-button>
                  </a-tooltip>
                </a-space>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.pdd_shop_list { width: 100%; height: 100%; box-sizing: border-box; padding: 16px; }

.search_bar {
  display: flex;
  flex-wrap: nowrap;
  width: 100%;
  min-height: 64px;
  background: #f9f9f9;
  border-radius: 8px;
  padding: 16px;
  box-sizing: border-box;
}
.search_item { display: flex; margin-right: 8px; margin-bottom: 0; }
.zzbSearFormBox :deep(.formItem) { margin-bottom: 6px; margin-inline-end: 0; }
.zzbSearFormBox :deep(.ant-form-item-label) { width: 62px; }
.zzbSearFormBox :deep(.ant-form-item-control-input) { width: 220px; }
.zzbSearFormBox :deep(.searchIcon) { font-size: 12px; margin-right: 6px; }
.zzbSearFormBox :deep(.resetIcon) { font-size: 14px; margin-right: 4px; }
.zzbSearFormBox :deep(.ant-input),
.zzbSearFormBox :deep(.ant-input-affix-wrapper) { border: none; background: #fff; }

.content { background: #fff; border-radius: 4px; padding-bottom: 16px; }

.handler_box {
  width: 100%;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin: 16px 0;
  padding: 0 16px;
  box-sizing: border-box;
}
.handler_left {
  flex: 1 1 420px;
  min-width: 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 8px 0;
}
.handler_left :deep(.ant-space) { flex-wrap: wrap; row-gap: 8px; }
.select_num_box { margin-right: 22px; white-space: nowrap; }
.sel_num { color: #3244df; padding: 0 5px; }
.handler_right { margin-left: auto; flex-shrink: 0; align-items: center; }.btnIcon { font-size: 14px; margin-right: 5px; }

.shopTable { padding: 0 16px; }
.zzb_table { width: 100%; overflow: auto; border: 1px solid #e5e6eb; border-radius: 4px; }
.zzb_tr { display: flex; min-width: 1040px; background: #fff; border-bottom: 1px solid #f0f0f0; }
.zzb_tr_head { background: #f8f8f8; font-size: 12px; }
.zzb_tr_head .zzb_tr_item { background: #f8f8f8; min-height: 40px; padding: 5px 16px; font-weight: 500; }
.zzb_tr_item {
  min-width: 120px;
  flex: 1;
  padding: 14px 16px;
  min-height: 66px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  background: #fff;
  word-break: break-all;
}
.zzb_tr_item.check { flex: none; width: 48px; min-width: 48px; justify-content: center; }
.zzb_tr_item.ops_col { flex: none; width: 190px; min-width: 190px; }
.zzb_tr_item:not(:last-child) { border-right: 1px solid #f0f0f0; }
.grayBgColor { background: rgba(229, 230, 235, 0.2); color: #86909c; }
.grayBgColor .zzb_tr_item { background: rgba(229, 230, 235, 0.2); color: #86909c; }
.pack_list { display: flex; flex-direction: column; gap: 10px; }
.group_entry {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 10px;
  color: #86909c;
  font-size: 12px;
  font-weight: 400;
  cursor: pointer;
  user-select: none;
}
.group_entry.active { color: #3244df; }
.group_entry_icon { font-size: 14px; }
.group_panel { width: 240px; }
.group_panel_head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 8px;
  border-bottom: 1px solid #e5e6eb;
  font-size: 12px;
}
.group_panel_body { max-height: 192px; overflow: auto; padding-top: 4px; }
.group_panel_item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 4px;
  margin: 0;
  font-size: 12px;
  cursor: pointer;
}
.group_panel_item:hover { background: rgba(229, 230, 235, 0.2); }
.group_panel_name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.feature_status[type='success'] { color: #00b42a; }
.feature_status[type='warn'] { color: #ff2a00; }
.emptyTip { padding: 24px; color: #86909c; text-align: center; }
.light-color { color: #86909c; font-size: 12px; }

.warn {
  margin: 0 16px 8px;
  padding: 4px 8px;
  border-radius: 3px;
  background: #fff6e4;
  color: #ff7d00;
  border: 1px solid #fddfb6;
}
.ok-line { margin: 0 16px 8px; color: #00b42a; }
</style>
