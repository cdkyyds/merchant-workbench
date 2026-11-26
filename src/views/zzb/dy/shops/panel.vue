<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'
import ZzbSearchMore from '@/components/zzb/ZzbSearchMore.vue'
import ZzbRefresh from '@/components/zzb/ZzbRefresh.vue'
import AiSummary from '@/components/zzb/AiSummary.vue'
import { useAiSummary } from '@/composables/useAiSummary.js'

const connection = useConnectionStore()
const { text: aiText, loading: aiLoading, error: aiError, summarize } = useAiSummary()
const filters = reactive({
  keyword: '',
  loginStatus: undefined,
  authStatus: undefined,
  featureStatus: undefined,
  powerMin: null,
  powerMax: null,
})
const searchRef = ref(null)
const loginOptions = [{ label: '在线', value: '在线' }, { label: '离线', value: '离线' }]
const authOptions = [{ label: '已授权', value: '已授权' }, { label: '未授权', value: '未授权' }]
const featureOptions = [{ label: '有效', value: '有效' }, { label: '无效', value: '无效' }]
const rows = ref([])
const updatedAt = ref('')
const loading = ref(false)
const errorText = ref('')
const notice = ref('')
const selected = ref([])
const dialog = ref(null)

const allChecked = computed(() => rows.value.length > 0 && selected.value.length === rows.value.length)
const selectedRows = computed(() => rows.value.filter((row) => selected.value.includes(row.店铺ID)))

function featureParts(text) {
  if (!text || text === '--') return []
  return String(text).split('；').filter(Boolean).map((part) => {
    const valid = /有效/.test(part) && !/无效/.test(part)
    const name = part.replace(/\s*有效.*/, '').replace(/\s*无效.*/, '')
    return { name, valid }
  })
}

function appLines(text) {
  if (!text || text === '--') return []
  return String(text).split('；').filter(Boolean)
}

function argsFromFilters() {
  const args = {}
  const keyword = filters.keyword.trim()
  if (keyword) {
    if (/^\d+$/.test(keyword)) args.shopId = keyword
    else args.shopName = keyword
  }
  if (filters.loginStatus) args.loginStatus = filters.loginStatus
  if (filters.authStatus) args.authStatus = filters.authStatus
  if (filters.featureStatus) args.featureStatus = filters.featureStatus
  if (filters.powerMin != null) args.powerMin = Number(filters.powerMin)
  if (filters.powerMax != null) args.powerMax = Number(filters.powerMax)
  return args
}

async function call(name, args) {
  const data = await callZzbTool(name, args, connection.zzbToken)
  if (data?.ok === false) throw new Error(data.message || '调用失败')
  return data
}

async function load() {
  if (!connection.zzbOnline) {
    errorText.value = connection.zzbMessage || '小尊宝没有连上。'
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const data = await call('list_dy_shops', argsFromFilters())
    rows.value = data.data?.rows || []
    updatedAt.value = data.data?.更新时间 || ''
    selected.value = selected.value.filter((id) => rows.value.some((row) => row.店铺ID === id))
    summarize({ feature: '抖店店铺管理', tool: 'list_dy_shops', args: argsFromFilters(), data: data.data })
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '读取店铺失败'
  } finally {
    loading.value = false
  }
}

function onSearchStr(value) {
  filters.keyword = value || ''
}

function reset() {
  filters.keyword = ''
  filters.loginStatus = undefined
  filters.authStatus = undefined
  filters.featureStatus = undefined
  filters.powerMin = null
  filters.powerMax = null
  searchRef.value?.getEmpty()
  load()
}

async function runDelete(ids) {
  const asked = await call('delete_dy_shop', { shopIds: ids })
  const token = asked.data?.confirmToken
  if (!token) {
    notice.value = asked.message || '没有可删除的店铺。'
    return
  }
  const data = await call('delete_dy_shop', { shopIds: ids, confirmDelete: true, confirmToken: token })
  notice.value = data.message || '已删除选中的店铺账号。'
  selected.value = selected.value.filter((id) => !ids.includes(id))
  await load()
}

async function confirmSelectedDelete() {
  if (!selected.value.length) {
    errorText.value = '请先勾选店铺。'
    return
  }
  errorText.value = ''
  try {
    await runDelete([...selected.value])
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '删除失败'
  }
}

function toggleAll(event) {
  selected.value = event.target.checked ? rows.value.map((row) => row.店铺ID) : []
}

function toggleOne(id, event) {
  const next = new Set(selected.value)
  if (event.target.checked) next.add(id)
  else next.delete(id)
  selected.value = [...next]
}

function needSelection() {
  if (selectedRows.value.length) return true
  errorText.value = '请先勾选店铺。'
  return false
}

function openDialog(kind, extra = {}) {
  dialog.value = { kind, busy: false, error: '', message: '', rows: [], ...extra }
}

async function addShop() {
  notice.value = ''
  errorText.value = ''
  try {
    const data = await call('add_dy_shop_account', {})
    notice.value = data.message || '已在小尊宝打开登录窗。登录完成后点刷新。'
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '没有打开登录窗'
  }
}

async function openBackend(row) {
  notice.value = ''
  errorText.value = ''
  try {
    const data = await call('open_dy_shop_backend', {
      shopId: row.店铺ID,
      relogin: row.登录状态 !== '在线',
    })
    notice.value = data.message || (row.登录状态 === '在线' ? '已打开这家店的后台。' : '已打开重新登录窗口。')
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '没有打开后台'
  }
}

async function authorize(row) {
  notice.value = ''
  errorText.value = ''
  try {
    const data = await call('authorize_dy_shop_xzb', { shopId: row.店铺ID })
    notice.value = data.message || '已打开授权窗口。请在窗口里勾选协议并确认。'
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '没有打开授权窗口'
  }
}

function deleteOne(row) {
  selected.value = [row.店铺ID]
  prepareDelete()
}

async function prepareDelete() {
  if (!needSelection()) return
  errorText.value = ''
  try {
    const data = await call('delete_dy_shop', { shopIds: selected.value })
    openDialog('delete', {
      token: data.data?.confirmToken || '',
      rows: data.data?.rows || selectedRows.value.map((row) => ({ 店铺名称: row.店铺名称, shopId: row.店铺ID })),
      message: '即将删除选中账号数据。这只删除小尊宝里的店铺账号，不会注销抖店。',
    })
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : '删除没有开始'
  }
}

async function confirmDelete() {
  const current = dialog.value
  if (!current?.token) return
  current.busy = true
  current.error = ''
  try {
    const data = await call('delete_dy_shop', {
      shopIds: selected.value,
      confirmDelete: true,
      confirmToken: current.token,
    })
    notice.value = data.message || '已删除选中的店铺账号。'
    dialog.value = null
    selected.value = []
    await load()
  } catch (error) {
    current.error = error instanceof Error ? error.message : '删除失败'
    current.busy = false
  }
}

function startGroup() {
  if (!needSelection()) return
  openDialog('group', { groupName: '', existing: [] })
}

async function joinGroup(createIfMissing) {
  const current = dialog.value
  const name = String(current?.groupName || '').trim()
  if (!name) {
    current.error = '请填写分组名。未分组就填「未分组」。'
    return
  }
  current.busy = true
  current.error = ''
  try {
    const args = { shopIds: selected.value, groupName: name }
    if (createIfMissing) args.createIfMissing = true
    const data = await call('join_dy_shop_group', args)
    if (Array.isArray(data.data?.已有分组)) {
      current.existing = data.data.已有分组
      current.message = `没有「${name}」。可以改选下面的分组，或确认新建。`
      current.busy = false
      return
    }
    notice.value = data.message || `已加入「${name}」。`
    dialog.value = null
    await load()
  } catch (error) {
    current.error = error instanceof Error ? error.message : '加入分组失败'
    current.busy = false
  }
}

function startOrder() {
  if (!needSelection()) return
  openDialog('order', { pack: '', payType: '支付宝', subscribeId: '' })
}

async function loadOrderTiers() {
  const current = dialog.value
  if (!current.pack) {
    current.error = '请先选择抖店商品优化或千川超级商品卡。'
    return
  }
  current.busy = true
  current.error = ''
  try {
    const data = await call('order_dy_shop_feature_pack', {
      action: 'packages',
      pack: current.pack,
      shopIds: selected.value,
    })
    current.rows = data.data?.rows || []
    current.message = data.message || ''
  } catch (error) {
    current.error = error instanceof Error ? error.message : '没有读到订购档位'
  } finally {
    current.busy = false
  }
}

async function payOrder() {
  const current = dialog.value
  if (!current.subscribeId) {
    current.error = '请先选择一个档位。'
    return
  }
  current.busy = true
  current.error = ''
  try {
    const data = await call('order_dy_shop_feature_pack', {
      action: 'pay',
      pack: current.pack,
      shopIds: selected.value,
      subscribeId: current.subscribeId,
      payType: current.payType,
    })
    current.orderSn = data.data?.orderSn || ''
    current.payUrl = data.data?.支付链接 || ''
    current.payText = data.data?.支付内容 || ''
    current.message = data.message || '请完成支付后再点我已支付。'
  } catch (error) {
    current.error = error instanceof Error ? error.message : '没有生成支付'
  } finally {
    current.busy = false
  }
}

async function checkOrder() {
  const current = dialog.value
  current.busy = true
  current.error = ''
  try {
    const data = await call('order_dy_shop_feature_pack', { action: 'check', orderSn: current.orderSn })
    current.message = data.message || '已查询支付结果。'
    if (data.data?.已支付) {
      dialog.value = null
      notice.value = data.message || '支付成功，订购已提交。'
      await load()
    }
  } catch (error) {
    current.error = error instanceof Error ? error.message : '还没有查到支付结果'
    current.busy = false
  }
}

function startPower() {
  openDialog('power', { target: selected.value.length ? 'shop' : '', payType: '支付宝', rightsVersionId: '' })
}

async function loadPowerTiers() {
  const current = dialog.value
  if (!current.target) {
    current.error = '请先选择充给当前账号，还是充给勾选的店铺。'
    return
  }
  if (current.target === 'shop' && !selected.value.length) {
    current.error = '给店铺充值时，请先勾选已授权的店铺。'
    return
  }
  current.busy = true
  current.error = ''
  try {
    const args = { action: 'packages', target: current.target }
    if (current.target === 'shop') args.shopIds = selected.value
    const data = await call('recharge_dy_shop_computing_power', args)
    current.rows = data.data?.rows || []
    current.message = data.message || ''
  } catch (error) {
    current.error = error instanceof Error ? error.message : '没有读到充值档位'
  } finally {
    current.busy = false
  }
}

async function payPower() {
  const current = dialog.value
  if (!current.rightsVersionId) {
    current.error = '请先选择一个档位。'
    return
  }
  current.busy = true
  current.error = ''
  try {
    const args = {
      action: 'pay',
      target: current.target,
      rightsVersionId: current.rightsVersionId,
      payType: current.payType,
    }
    if (current.target === 'shop') args.shopIds = selected.value
    const data = await call('recharge_dy_shop_computing_power', args)
    current.orderSn = data.data?.orderSn || ''
    current.payUrl = data.data?.支付链接 || ''
    current.payText = data.data?.支付内容 || ''
    current.message = data.message || '请完成支付后再点我已支付。'
  } catch (error) {
    current.error = error instanceof Error ? error.message : '没有生成支付'
  } finally {
    current.busy = false
  }
}

async function checkPower() {
  const current = dialog.value
  current.busy = true
  current.error = ''
  try {
    const data = await call('recharge_dy_shop_computing_power', { action: 'check', orderSn: current.orderSn })
    current.message = data.message || '已查询支付结果。'
    if (data.data?.已支付) {
      dialog.value = null
      notice.value = data.message || '支付成功。'
      await load()
    }
  } catch (error) {
    current.error = error instanceof Error ? error.message : '还没有查到支付结果'
    current.busy = false
  }
}

watch(() => connection.zzbOnline, (online) => {
  if (online) load()
}, { immediate: true })
</script>

<template>
  <a-config-provider :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
  <div class="dyShopConcent">
    <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
    <div class="zzbSearFormBox searchLineForm">
      <div class="searchBox">
        <a-form layout="inline" :label-col="{ style: { fontWeight: 'none', fontSize: '14px' } }" label-align="right" :colon="false">
          <a-row :gutter="[16, 0]">
            <a-col>
              <a-form-item class="formItem" label="店铺信息">
                <ZzbSearchMore ref="searchRef" input-style="width: 236px; padding: 4px 0 4px 11px" input-placeholder="请输入店铺名称或店铺ID" text-input-placeholder="一行一个店铺名称或店铺ID" :loading="loading" @change-search-str="onSearchStr" />
              </a-form-item>
            </a-col>
            <a-col>
              <a-form-item class="formItem" label="登录状态">
                <a-select v-model:value="filters.loginStatus" placeholder="请选择登录状态" style="width: 100%" allow-clear :options="loginOptions" />
              </a-form-item>
            </a-col>
            <a-col>
              <a-form-item class="formItem" label="授权状态">
                <a-select v-model:value="filters.authStatus" placeholder="请选择授权状态" style="width: 100%" allow-clear :options="authOptions" />
              </a-form-item>
            </a-col>
            <a-col>
              <a-form-item class="formItem" label="算力余额">
                <a-space :size="8" class="powerRangeBox">
                  <a-input-number v-model:value="filters.powerMin" placeholder="不限" :min="0" :controls="false" style="width: 107px" />
                  <span class="powerRangeSep">-</span>
                  <a-input-number v-model:value="filters.powerMax" placeholder="不限" :min="0" :controls="false" style="width: 107px" />
                </a-space>
              </a-form-item>
            </a-col>
            <a-col>
              <a-form-item class="formItem" label="订购信息">
                <a-select v-model:value="filters.featureStatus" placeholder="请选择订购信息" style="width: 100%" allow-clear :options="featureOptions" />
              </a-form-item>
            </a-col>
            <a-col>
              <a-form-item class="formItem">
                <a-space :size="8">
                  <a-button :disabled="loading" type="primary" @click="load">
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
    <div class="centerConcent">
      <div class="handlerBox">
        <div class="handlerLeft">
          <div class="selectNumBox">已勾选<span class="selNum">{{ selected.length || 0 }}</span>项</div>
          <a-space :size="12">
            <a-button type="link" :disabled="loading" @click="startOrder"><template #icon><span class="icon-a-zu1409712 btnIcon" /></template>批量订购</a-button>
            <a-button type="link" :disabled="loading" @click="startPower"><template #icon><span class="icon-a-huaban221 btnIcon" /></template>算力充值</a-button>
            <a-button type="link" :disabled="loading" @click="startGroup"><template #icon><span class="icon-run-in btnIcon" /></template>加入分组</a-button>
            <a-popconfirm placement="topRight" title="即将删除选中账号数据，请确认是否删除" ok-text="确认" cancel-text="取消" @confirm="confirmSelectedDelete">
              <a-button type="link" danger :disabled="loading"><template #icon><span class="icon-shanchu btnIcon" /></template>删除店铺</a-button>
            </a-popconfirm>
          </a-space>
        </div>
        <a-space :size="8">
          <ZzbRefresh :update-time="updatedAt" :disabled="loading" @click="load" />
          <a-button type="primary" :disabled="loading" @click="addShop">添加店铺账号</a-button>
        </a-space>
      </div>

    <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
    <p v-if="notice" class="ok-line">{{ notice }}</p>

      <div class="shopTable">
        <div class="zzb_table">
          <div class="zzb_tr zzb_tr_head">
            <div class="zzb_tr_item check"><a-checkbox :checked="allChecked" @change="toggleAll" /></div>
            <div class="zzb_tr_item">店铺名称</div>
            <div class="zzb_tr_item">登录状态</div>
            <div class="zzb_tr_item">小尊宝上货授权状态</div>
            <div class="zzb_tr_item">小尊宝上货应用信息</div>
            <div class="zzb_tr_item">分组名</div>
            <div class="zzb_tr_item">功能包状态</div>
            <div class="zzb_tr_item">操作</div>
          </div>
          <div v-if="!rows.length" class="emptyTip">不妨「添加店铺」试试</div>
          <div v-for="row in rows" :key="row.店铺ID" class="zzb_tr" :class="{ grayBgColor: row.登录状态 !== '在线' }">
            <div class="zzb_tr_item check"><a-checkbox :checked="selected.includes(row.店铺ID)" @change="toggleOne(row.店铺ID, $event)" /></div>
            <div class="zzb_tr_item">
              <div class="add-line-height">
                <div>{{ row.店铺名称 }}</div>
                <div>ID:{{ row.店铺ID }}</div>
              </div>
            </div>
            <div class="zzb_tr_item">
              <a-badge v-if="row.登录状态 === '在线'" status="processing" text="在线" />
              <a-badge v-else status="error" text="离线" />
            </div>
            <div class="zzb_tr_item">
              <div class="xzb-auth-status-box add-line-height">
                <template v-if="row.小尊宝上货授权状态 === '已授权'">
                  <a-badge color="#00b42a" text="已授权" />
                </template>
                <template v-else>
                  <a-badge status="error" text="未授权" />
                  <div v-if="row.登录状态 === '在线'" class="light-color" @click="authorize(row)">去授权</div>
                </template>
              </div>
            </div>
            <div class="zzb_tr_item">
              <div v-if="!appLines(row.小尊宝上货应用信息).length">--</div>
              <div v-else class="add-line-height">
                <div v-for="line in appLines(row.小尊宝上货应用信息)" :key="line">{{ line }}</div>
              </div>
            </div>
            <div class="zzb_tr_item">{{ row.分组名 || '未分组' }}</div>
            <div class="zzb_tr_item">
              <div v-for="(item, index) in featureParts(row.功能包状态)" :key="index" class="featureLine">
                <span>{{ item.name }}</span>
                <span class="featureStatus" :type="item.valid ? 'success' : 'warn'">{{ item.valid ? '有效' : '无效' }}</span>
              </div>
              <span v-if="!featureParts(row.功能包状态).length">--</span>
            </div>
            <div class="zzb_tr_item ops">
              <a-button type="link" :danger="row.登录状态 !== '在线'" @click="openBackend(row)">{{ row.登录状态 === '在线' ? '打开后台' : '重新登陆' }}</a-button>
              <a-popconfirm placement="topRight" title="即将删除选中账号数据，请确认是否删除" ok-text="确认" cancel-text="取消" @confirm="runDelete([row.店铺ID])">
                <a-button type="link" size="small">删除</a-button>
              </a-popconfirm>
            </div>
          </div>
        </div>
      </div>
      <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
      <p v-if="notice" class="ok-line">{{ notice }}</p>
    </div>
  </div>
  </a-config-provider>

    <div v-if="dialog" class="mask" @click.self="dialog = null">
      <div class="dialog">
        <h2 v-if="dialog.kind === 'delete'">删除店铺</h2>
        <h2 v-else-if="dialog.kind === 'group'">加入分组</h2>
        <h2 v-else-if="dialog.kind === 'order'">批量订购</h2>
        <h2 v-else>算力充值</h2>

        <template v-if="dialog.kind === 'delete'">
          <p>{{ dialog.message }}</p>
          <ul>
            <li v-for="row in dialog.rows" :key="row.shopId">{{ row.店铺名称 }}（{{ row.shopId }}）</li>
          </ul>
          <div class="dialog-actions">
            <button type="button" class="ghost" @click="dialog = null">取消</button>
            <button type="button" class="submit" :disabled="dialog.busy" @click="confirmDelete">确认</button>
          </div>
        </template>

        <template v-else-if="dialog.kind === 'group'">
          <label>分组名<input v-model="dialog.groupName" placeholder="未分组就填「未分组」" /></label>
          <p v-if="dialog.message">{{ dialog.message }}</p>
          <div v-if="dialog.existing.length" class="choice-row">
            <button v-for="name in dialog.existing" :key="name" type="button" class="ghost" @click="dialog.groupName = name">{{ name }}</button>
          </div>
          <div class="dialog-actions">
            <button type="button" class="ghost" @click="dialog = null">取消</button>
            <button v-if="dialog.existing.length" type="button" class="ghost" :disabled="dialog.busy" @click="joinGroup(true)">确认新建</button>
            <button type="button" class="submit" :disabled="dialog.busy" @click="joinGroup(false)">加入</button>
          </div>
        </template>

        <template v-else-if="dialog.kind === 'order'">
          <label>功能包
            <select v-model="dialog.pack">
              <option value="">请选择</option>
              <option>抖店商品优化</option>
              <option>千川超级商品卡</option>
            </select>
          </label>
          <button type="button" class="ghost" :disabled="dialog.busy" @click="loadOrderTiers">查看档位</button>
          <div v-if="dialog.rows.length" class="table-wrap">
            <table>
              <thead><tr><th></th><th>档位</th><th>原价</th><th>单价</th><th>实付</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="row in dialog.rows" :key="row.档位ID">
                  <td><input v-model="dialog.subscribeId" type="radio" :value="row.档位ID" /></td>
                  <td>{{ row.档位 }}</td>
                  <td>{{ row.原价 }}</td>
                  <td>{{ row.单价 }}</td>
                  <td>{{ row.实付 }}</td>
                  <td>{{ row.说明 || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <label>支付方式
            <select v-model="dialog.payType">
              <option>支付宝</option>
              <option>微信</option>
              <option>积分</option>
            </select>
          </label>
          <p v-if="dialog.payUrl"><a :href="dialog.payUrl" target="_blank" rel="noopener">打开支付链接</a></p>
          <p v-if="dialog.payText">微信付款内容：{{ dialog.payText }}</p>
          <p v-if="dialog.message">{{ dialog.message }}</p>
          <div class="dialog-actions">
            <button type="button" class="ghost" @click="dialog = null">关闭</button>
            <button type="button" class="submit" :disabled="dialog.busy" @click="payOrder">确认支付</button>
            <button v-if="dialog.orderSn" type="button" class="ghost" :disabled="dialog.busy" @click="checkOrder">我已支付</button>
          </div>
        </template>

        <template v-else>
          <label>充值对象
            <select v-model="dialog.target">
              <option value="">请选择</option>
              <option value="account">当前账号</option>
              <option value="shop">勾选的店铺</option>
            </select>
          </label>
          <button type="button" class="ghost" :disabled="dialog.busy" @click="loadPowerTiers">查看档位</button>
          <div v-if="dialog.rows.length" class="table-wrap">
            <table>
              <thead><tr><th></th><th>档位</th><th>算力</th><th>赠送</th><th>原价</th><th>实付</th></tr></thead>
              <tbody>
                <tr v-for="row in dialog.rows" :key="row.档位ID">
                  <td><input v-model="dialog.rightsVersionId" type="radio" :value="row.档位ID" /></td>
                  <td>{{ row.档位 }}</td>
                  <td>{{ row.算力 }}</td>
                  <td>{{ row.赠送 }}</td>
                  <td>{{ row.原价 }}</td>
                  <td>{{ row.实付 }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <label>支付方式
            <select v-model="dialog.payType">
              <option>支付宝</option>
              <option>微信</option>
            </select>
          </label>
          <p v-if="dialog.payUrl"><a :href="dialog.payUrl" target="_blank" rel="noopener">打开支付链接</a></p>
          <p v-if="dialog.payText">微信付款内容：{{ dialog.payText }}</p>
          <p v-if="dialog.message">{{ dialog.message }}</p>
          <div class="dialog-actions">
            <button type="button" class="ghost" @click="dialog = null">关闭</button>
            <button type="button" class="submit" :disabled="dialog.busy" @click="payPower">确认支付</button>
            <button v-if="dialog.orderSn" type="button" class="ghost" :disabled="dialog.busy" @click="checkPower">我已支付</button>
          </div>
        </template>
        <p v-if="dialog?.error" class="warn" role="alert">{{ dialog.error }}</p>
      </div>
    </div>
</template>

<style scoped>
.dyShopConcent { width: 100%; box-sizing: border-box; }
.searchLineForm { border-radius: 4px; box-sizing: border-box; padding: 16px; }
.searchBox {
  background-color: rgba(244, 244, 244, 0.5);
  border-radius: 8px;
  display: flex;
  align-items: center;
  padding: 16px 16px 6px;
}
.powerRangeSep { color: #86909c; }
.centerConcent { width: 100%; background: #fff; border-radius: 4px; padding: 0 16px 16px; box-sizing: border-box; }
.handlerBox { width: 100%; display: flex; align-items: center; justify-content: space-between; }
.handlerLeft { display: flex; align-items: center; }
.selectNumBox { margin-right: 20px; }
.selNum { color: #3244df; padding: 0 5px; }
.btnIcon { font-size: 14px; margin-right: 5px; }
.zzbSearFormBox :deep(.formItem) { margin-bottom: 10px; margin-inline-end: 0; }
.zzbSearFormBox :deep(.ant-form-item-label) { width: 62px; }
.zzbSearFormBox :deep(.ant-form-item-control-input) { width: 239px; }
.zzbSearFormBox :deep(.searchIcon) { font-size: 12px; margin-right: 6px; }
.zzbSearFormBox :deep(.resetIcon) { font-size: 14px; margin-right: 4px; }
.shopTable { margin-top: 16px; }
.zzb_table { width: 100%; overflow: auto; border: 1px solid #e5e6eb; }
.zzb_tr { display: flex; min-width: 1180px; background: #fff; }
.zzb_tr_head { background: #f8f8f8; }
.zzb_tr_head .zzb_tr_item { background: #f8f8f8; min-height: 40px; }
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
.zzb_tr_item.check { flex: none; width: 48px; min-width: 48px; }
.zzb_tr_item:not(:last-child) { border-right: 1px solid #e5e6eb; }
.grayBgColor { background: rgba(229, 230, 235, 0.2); color: #86909c; }
.grayBgColor .zzb_tr_item { background: rgba(229, 230, 235, 0.2); color: #86909c; }
.add-line-height { line-height: 1.55; }
.xzb-auth-status-box { display: flex; flex-direction: column; justify-content: center; }
.light-color { color: #3244df; cursor: pointer; }
.featureLine { display: flex; gap: 12px; align-items: center; }
.featureStatus[type="warn"] { color: #ff2a00; }
.featureStatus[type="success"] { color: #00b42a; }
.ops { flex-wrap: wrap; gap: 0; }
.emptyTip { padding: 24px; color: #86909c; }
.dyShopConcent :deep(.ant-input),
.dyShopConcent :deep(.ant-input-number-input) {
  width: 100%;
  border: none;
  border-radius: 0;
  background: transparent;
  padding: 0 11px;
}
.shop-manage { display: grid; gap: 12px; margin-top: 12px; }
.filters { display: flex; flex-wrap: wrap; gap: 10px 12px; align-items: end; }
.filters label { display: grid; gap: 4px; min-width: 180px; color: #1d2129; font-size: 14px; }
.range { display: flex; gap: 6px; align-items: center; }
.range input { width: 96px; }
.filter-actions, .toolbar, .toolbar-left, .toolbar-right, .ops { display: flex; gap: 8px; align-items: center; }
.toolbar { justify-content: space-between; }
.toolbar-left strong { color: #3244df; }
.text { border: 0; background: transparent; color: #3244df; padding: 0; }
.text.danger { color: #f53f3f; }
.text:disabled { color: #c9cdd4; }
.time { color: #86909c; font-size: 12px; }
.name { display: grid; }
.name span, .offline { color: #f53f3f; }
.online { color: #00b42a; }
.ops { flex-wrap: wrap; }
.choice-row { display: flex; flex-wrap: wrap; gap: 8px; }
.mask { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; background: rgba(29, 33, 41, 0.35); }
.dialog { width: min(720px, calc(100% - 32px)); max-height: calc(100vh - 48px); overflow: auto; padding: 16px; border-radius: 8px; background: #fff; }
.dialog h2 { margin: 0 0 12px; font-size: 16px; }
.dialog label { display: grid; gap: 4px; margin-bottom: 8px; }
</style>
