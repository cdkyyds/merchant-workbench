<script setup>
import { computed, onMounted, ref } from 'vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { message } from 'ant-design-vue'
import { callZzbTool } from '@/api/zzb.js'
import { aiConfig, isAiConfigured, requestAiChat } from '@/store/ai.js'
import { useConnectionStore } from '@/store/connection.js'

const connection = useConnectionStore()

const SHOP_KEY = 'workbench.ai.shopId'

const busy = ref(false)
const chat = ref([])
const input = ref('')
const steps = ref([])
const result = ref(null)
const shops = ref([])
const shopId = ref(localStorage.getItem(SHOP_KEY) || '')
const scene = ref('goods')
const toolIndex = ref(new Map())
const toolsError = ref('')

const scenes = [
  {
    id: 'shop',
    label: '店铺管理',
    tools: ['list_pdd_shops_detail', 'get_pdd_store_assets', 'get_pdd_shop_statistics'],
  },
  {
    id: 'goods',
    label: '商品管理',
    tools: [
      'list_pdd_goods', 'list_pdd_draft_goods',
      'preview_pdd_goods_sale', 'confirm_pdd_goods_sale', 'get_pdd_goods_sale_task',
      'preview_pdd_goods_price', 'confirm_pdd_goods_price', 'get_pdd_goods_price_task',
      'preview_pdd_goods_title', 'confirm_pdd_goods_title', 'get_pdd_goods_title_task',
      'preview_pdd_goods_delete', 'confirm_pdd_goods_delete', 'get_pdd_goods_delete_task',
    ],
  },
  {
    id: 'marketing',
    label: '活动营销',
    tools: [
      'list_pdd_coupons', 'list_pdd_coupon_goods', 'list_pdd_disabled_coupon_goods',
      'preview_pdd_coupon_action', 'confirm_pdd_coupon_action', 'get_pdd_coupon_task',
      'list_pdd_marketing_activities', 'list_pdd_activity_goods',
      'preview_pdd_activity_create', 'confirm_pdd_activity_create', 'get_pdd_activity_create_task',
      'preview_pdd_activity_stop', 'confirm_pdd_activity_stop', 'get_pdd_activity_task',
    ],
  },
]

const CONFIRM_MAP = {
  preview_pdd_goods_sale: 'confirm_pdd_goods_sale',
  preview_pdd_goods_price: 'confirm_pdd_goods_price',
  preview_pdd_goods_title: 'confirm_pdd_goods_title',
  preview_pdd_goods_delete: 'confirm_pdd_goods_delete',
  preview_pdd_coupon_action: 'confirm_pdd_coupon_action',
  preview_pdd_activity_create: 'confirm_pdd_activity_create',
  preview_pdd_activity_stop: 'confirm_pdd_activity_stop',
}
const TASK_MAP = {
  confirm_pdd_goods_sale: 'get_pdd_goods_sale_task',
  confirm_pdd_goods_price: 'get_pdd_goods_price_task',
  confirm_pdd_goods_title: 'get_pdd_goods_title_task',
  confirm_pdd_goods_delete: 'get_pdd_goods_delete_task',
  confirm_pdd_coupon_action: 'get_pdd_coupon_task',
  confirm_pdd_activity_create: 'get_pdd_activity_create_task',
  confirm_pdd_activity_stop: 'get_pdd_activity_task',
}

const currentScene = computed(() => scenes.find((item) => item.id === scene.value) || scenes[0])
const currentShop = computed(() => shops.value.find((item) => String(item.shopId) === String(shopId.value)) || null)
const configured = computed(() => isAiConfigured())

let rpcId = 0

function saveShop() {
  if (shopId.value) localStorage.setItem(SHOP_KEY, shopId.value)
}

async function mcp(method, params) {
  const res = await fetch('/zzb-mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`MCP ${res.status}: ${text.slice(0, 200)}`)
  const line = text.split(/\r?\n/).find((item) => item.startsWith('data: '))
  let payload
  try {
    payload = JSON.parse(line ? line.slice(6) : text)
  } catch {
    throw new Error('MCP 返回无法解析')
  }
  if (payload.error) throw new Error(payload.error.message || 'MCP 调用失败')
  return payload.result
}

async function loadTools(force = false) {
  if (!force && toolIndex.value.size) return
  toolsError.value = ''
  try {
    const result = await mcp('tools/list', {})
    toolIndex.value = new Map((result.tools || []).map((tool) => [tool.name, tool]))
  } catch (error) {
    toolsError.value = error.message
    throw error
  }
}

function toOpenAi(tool) {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: String(tool.description || '').slice(0, 1200),
      parameters: tool.inputSchema || { type: 'object', properties: {} },
    },
  }
}

async function sceneTools() {
  await loadTools()
  return currentScene.value.tools
    .map((name) => toolIndex.value.get(name))
    .filter(Boolean)
    .map(toOpenAi)
}

function acceptsShopId(name) {
  const tool = toolIndex.value.get(name)
  return Boolean(tool?.inputSchema?.properties?.shopId)
}

async function callTool(name, args) {
  const result = await mcp('tools/call', { name, arguments: args })
  const text = (result.content || []).map((item) => item.text || '').join('\n')
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { raw: text }
  }
  if (parsed?.ok === false) throw new Error(parsed.message || '工具执行失败')
  return parsed?.data ?? parsed
}

async function llm(messages, tools) {
  return requestAiChat({
    messages,
    tools,
    temperature: Number(aiConfig.temperature) || 0.3,
  })
}

async function loadShops() {
  try {
    const token = await connection.ensureZzbToken()
    if (!token) {
      message.warning(connection.zzbMessage || '请先打开并登录至尊宝')
      return
    }
    const data = await callZzbTool('list_pdd_shops_detail', {}, token)
    if (data?.ok === false) throw new Error(data.message)
    shops.value = data?.data?.rows || []
    if (!shopId.value && shops.value.length) {
      shopId.value = String(shops.value[0].shopId)
      saveShop()
    }
  } catch (error) {
    message.error(error.message || '读取店铺失败')
  }
}

function buildMessages() {
  const shop = currentShop.value
  const system = [
    '你是电商商家工作台助手，帮助用户操作拼多多店铺。',
    `当前店铺：${shop ? `${shop.shopName}（shopId=${shop.shopId}，登录状态=${shop.loginStatus}）` : '未选择'}`,
    `当前场景：${currentScene.value.label}。只调用提供的工具，不要编造数据。`,
    '写操作（上下架/改价/改标题/删除/券/活动）必须先调用对应的 preview_* 工具，把商品明细和数量告诉用户；',
    '不要自己调用 confirm_*，页面会显示确认按钮，由用户点击确认。',
    '产生 taskId 后告诉用户任务已提交，并提醒可以继续查询进度。',
    '店铺离线、登录失效、积分/算力不足时，直接告诉用户原因和下一步，不要重试写操作。',
  ].join('\n')
  const history = chat.value
    .filter((item) => item.role === 'user' || item.role === 'assistant')
    .map((item) => ({ role: item.role, content: item.content }))
  return [{ role: 'system', content: system }, ...history]
}

function renderResult(name, args, data) {
  if (data?.confirmToken) {
    result.value = {
      kind: 'preview',
      tool: name,
      token: data.confirmToken,
      rows: data.rows || [],
      action: args.action,
      count: data.rows?.length || 0,
    }
    return
  }
  if (data?.taskId) {
    result.value = { kind: 'task', taskId: data.taskId, state: data.state, rows: data.rows || [], summary: data.summary }
    if (TASK_MAP[name]) pollTask(TASK_MAP[name], data.taskId)
    return
  }
  if (Array.isArray(data?.rows) || Array.isArray(data?.list)) {
    const rows = data.rows || data.list
    result.value = { kind: 'table', tool: name, rows, total: data.total ?? rows.length }
    return
  }
  result.value = { kind: 'json', tool: name, data }
}

async function pollTask(taskTool, taskId) {
  try {
    const data = await callTool(taskTool, { taskId })
    result.value = { kind: 'task', taskId, state: data.state, rows: data.rows || [], summary: data.summary }
    if (data.state === 'running' || data.state === 'pending') {
      setTimeout(() => pollTask(taskTool, taskId), 2000)
    }
  } catch (error) {
    result.value = { kind: 'json', tool: taskTool, data: { error: error.message, taskId } }
  }
}

async function confirmPreview() {
  const current = result.value
  if (!current || current.kind !== 'preview') return
  const confirmTool = CONFIRM_MAP[current.tool]
  if (!confirmTool) {
    message.error('这个预览没有对应的确认工具')
    return
  }
  busy.value = true
  try {
    const data = await callTool(confirmTool, { confirmToken: current.token, confirmed: true })
    result.value = { kind: 'task', taskId: data.taskId, state: data.state, rows: data.rows || [], summary: data.summary }
    chat.value.push({ role: 'assistant', content: `已提交任务：${data.taskId || ''}，正在执行。` })
    if (TASK_MAP[confirmTool] && data.taskId) pollTask(TASK_MAP[confirmTool], data.taskId)
  } catch (error) {
    message.error(error.message)
  } finally {
    busy.value = false
  }
}

async function send() {
  if (busy.value) return
  const text = input.value.trim()
  if (!text) return
  if (!configured.value) {
    message.warning('请先在「模型配置」里填写 Base URL、API Key 和模型名')
    return
  }
  if (!shopId.value) {
    message.warning('请先选择店铺')
    return
  }
  chat.value.push({ role: 'user', content: text })
  input.value = ''
  busy.value = true
  steps.value = []
  try {
    const tools = await sceneTools()
    const messages = buildMessages()
    for (let step = 0; step < 8; step += 1) {
      const reply = await llm(messages, tools)
      const replyMessage = reply.choices?.[0]?.message
      if (!replyMessage) throw new Error('模型没有返回内容')
      if (replyMessage.content) chat.value.push({ role: 'assistant', content: replyMessage.content })
      const calls = replyMessage.tool_calls || []
      if (!calls.length) break
      messages.push(replyMessage)
      for (const call of calls) {
        const name = call.function?.name
        let args = {}
        try {
          args = JSON.parse(call.function?.arguments || '{}')
        } catch {
          args = {}
        }
        if (args.shopId === undefined && acceptsShopId(name)) args.shopId = shopId.value
        steps.value.push({ name, args })
        try {
          const data = await callTool(name, args)
          const preview = data?.confirmToken ? '（已生成预览，等待确认）' : ''
          steps.value[steps.value.length - 1].status = `成功${preview}`
          renderResult(name, args, data)
          messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(data).slice(0, 12000) })
        } catch (error) {
          steps.value[steps.value.length - 1].status = `失败：${error.message}`
          messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ ok: false, message: error.message }) })
        }
      }
    }
  } catch (error) {
    message.error(error.message)
    chat.value.push({ role: 'assistant', content: `执行失败：${error.message}` })
  } finally {
    busy.value = false
  }
}

function columnsOf(rows) {
  const first = Array.isArray(rows) && rows[0] ? rows[0] : null
  if (!first || typeof first !== 'object') return []
  return Object.keys(first).map((key) => ({ title: key, dataIndex: key, key, ellipsis: true }))
}

function cellText(value) {
  if (value == null || value === '') return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

onMounted(() => {
  loadShops()
  loadTools().catch(() => {})
})
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 6 } }">
    <div class="ai_page">
      <header class="ai_head">
        <div class="ai_title">
          <strong>AI 工作台</strong>
          <span class="ai_sub">模型直连 · MCP 自动执行 · 页面结果</span>
        </div>
        <div class="ai_config">
          <span class="ai_hint" v-if="configured">模型：{{ aiConfig.model }}</span>
          <span class="ai_hint" v-else>还没有配置模型</span>
          <RouterLink to="/model" class="ai_link">配置模型</RouterLink>
          <a-button size="small" :loading="busy" @click="loadShops">刷新店铺</a-button>
        </div>
      </header>

      <div class="ai_body">
        <aside class="ai_scenes">
          <div class="ai_scene_title">功能标签</div>
          <button
            v-for="item in scenes"
            :key="item.id"
            class="ai_scene"
            :class="{ active: scene === item.id }"
            @click="scene = item.id"
          >
            {{ item.label }}
            <span class="ai_scene_count">{{ item.tools.length }}</span>
          </button>
          <div class="ai_shop">
            <div class="ai_scene_title">当前店铺</div>
            <a-select v-model:value="shopId" style="width: 100%" placeholder="选择店铺" @change="saveShop">
              <a-select-option v-for="shop in shops" :key="shop.shopId" :value="String(shop.shopId)">
                {{ shop.shopName }}（{{ shop.loginStatus }}）
              </a-select-option>
            </a-select>
            <p class="ai_hint">{{ connection.zzbOnline ? '至尊宝已连接' : '至尊宝未连接，请先在接入配置里连上' }}</p>
          </div>
          <p v-if="toolsError" class="ai_error">{{ toolsError }}</p>
        </aside>

        <main class="ai_main">
          <div class="ai_chat">
            <div v-if="!chat.length" class="ai_empty">
              <p>选一个功能标签，直接说需求。</p>
              <p class="ai_hint">例如：查一下这个店在售的商品；把没流量的前 20 件下架；把这两件商品改成 19.9 元。</p>
            </div>
            <div v-for="(item, index) in chat" :key="index" class="ai_msg" :class="item.role">
              <div class="ai_msg_role">{{ item.role === 'user' ? '你' : 'AI' }}</div>
              <div class="ai_msg_text">{{ item.content }}</div>
            </div>
            <div v-if="busy" class="ai_msg assistant">
              <div class="ai_msg_role">AI</div>
              <div class="ai_msg_text">执行中…</div>
            </div>
          </div>

          <div class="ai_steps" v-if="steps.length">
            <div v-for="(step, index) in steps" :key="index" class="ai_step">
              <span class="ai_step_name">{{ step.name }}</span>
              <span class="ai_step_status" :class="{ fail: String(step.status || '').startsWith('失败') }">{{ step.status || '执行中' }}</span>
            </div>
          </div>

          <div class="ai_input">
            <a-textarea
              v-model:value="input"
              :rows="2"
              placeholder="说说你要做什么，Enter 发送，Shift+Enter 换行"
              @press-enter="send"
            />
            <a-button type="primary" :loading="busy" @click="send">发送</a-button>
          </div>
        </main>

        <aside class="ai_result">
          <div class="ai_result_head">
            <strong>执行结果</strong>
            <span v-if="result" class="ai_hint">{{ result.tool }}</span>
          </div>
          <div v-if="!result" class="ai_empty_small">AI 执行后，这里显示商品表、预览确认、任务进度。</div>

          <template v-else-if="result.kind === 'table'">
            <p class="ai_hint">共 {{ result.total ?? result.rows.length }} 条</p>
            <a-table
              size="small"
              :columns="columnsOf(result.rows)"
              :data-source="result.rows"
              :pagination="{ pageSize: 10 }"
              :scroll="{ x: 'max-content' }"
              row-key="goodsId"
            />
          </template>

          <template v-else-if="result.kind === 'preview'">
            <p class="ai_warn">已生成预览，共 {{ result.count }} 条；确认后才会真正提交。</p>
            <a-table
              size="small"
              :columns="columnsOf(result.rows)"
              :data-source="result.rows"
              :pagination="{ pageSize: 10 }"
              :scroll="{ x: 'max-content' }"
            />
            <div class="ai_confirm">
              <a-button type="primary" danger :loading="busy" @click="confirmPreview">确认执行</a-button>
              <span class="ai_hint">凭据 {{ result.token.slice(0, 8) }}…，约 5 分钟有效</span>
            </div>
          </template>

          <template v-else-if="result.kind === 'task'">
            <p class="ai_hint">任务 {{ result.taskId }} · 状态 {{ result.state || '执行中' }}</p>
            <p v-if="result.summary" class="ai_hint">
              成功 {{ result.summary.submitted ?? 0 }} / 失败 {{ result.summary.failed ?? 0 }} / 未知 {{ result.summary.unknown ?? 0 }}
            </p>
            <a-table
              v-if="result.rows && result.rows.length"
              size="small"
              :columns="columnsOf(result.rows)"
              :data-source="result.rows"
              :pagination="{ pageSize: 10 }"
              :scroll="{ x: 'max-content' }"
            />
          </template>

          <template v-else>
            <pre class="ai_json">{{ JSON.stringify(result.data, null, 2) }}</pre>
          </template>
        </aside>
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.ai_page { display: flex; flex-direction: column; height: 100%; min-height: 0; padding: 16px; gap: 12px; box-sizing: border-box; }
.ai_head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.ai_title { display: flex; align-items: baseline; gap: 10px; }
.ai_title strong { font-size: 18px; color: #1d2129; }
.ai_sub { color: #86909c; font-size: 12px; }
.ai_config { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ai_body { flex: 1; min-height: 0; display: grid; grid-template-columns: 190px minmax(0, 1fr) minmax(360px, 46%); gap: 12px; }
.ai_scenes, .ai_main, .ai_result { background: #fff; border: 1px solid #e5e6eb; border-radius: 8px; min-height: 0; }
.ai_scenes { padding: 12px; display: flex; flex-direction: column; gap: 6px; }
.ai_scene_title { font-size: 12px; color: #86909c; margin: 6px 0; }
.ai_scene { border: 0; background: #f7f8fa; color: #1d2129; text-align: left; padding: 10px 12px; border-radius: 6px; display: flex; justify-content: space-between; cursor: pointer; }
.ai_scene.active { background: #eaecfc; color: #3244df; }
.ai_scene_count { color: #86909c; font-size: 12px; }
.ai_shop { margin-top: auto; display: flex; flex-direction: column; gap: 6px; }
.ai_main { display: flex; flex-direction: column; min-width: 0; }
.ai_chat { flex: 1; overflow: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.ai_empty { color: #86909c; padding: 24px; }
.ai_msg { display: flex; flex-direction: column; gap: 4px; }
.ai_msg_role { font-size: 12px; color: #86909c; }
.ai_msg_text { white-space: pre-wrap; line-height: 1.7; color: #1d2129; background: #f7f8fa; border-radius: 8px; padding: 10px 12px; }
.ai_msg.user .ai_msg_text { background: #eef2ff; }
.ai_steps { border-top: 1px solid #f0f0f0; padding: 8px 16px; max-height: 120px; overflow: auto; }
.ai_step { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #4e5969; padding: 2px 0; }
.ai_step_name { font-family: monospace; }
.ai_step_status { color: #00b42a; }
.ai_step_status.fail { color: #ff2a00; }
.ai_input { display: flex; gap: 8px; padding: 12px; border-top: 1px solid #f0f0f0; align-items: flex-end; }
.ai_result { padding: 12px; overflow: auto; }
.ai_result_head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.ai_confirm { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
.ai_json { background: #f7f8fa; padding: 12px; border-radius: 6px; font-size: 12px; overflow: auto; max-height: 60vh; }
.ai_hint { color: #86909c; font-size: 12px; margin: 4px 0; }
.ai_link { font-size: 12px; color: #3244df; }
.ai_error { color: #ff2a00; font-size: 12px; }
.ai_warn { color: #ff7d00; font-size: 12px; }
.ai_empty_small { color: #86909c; font-size: 12px; padding: 16px 0; }
</style>
