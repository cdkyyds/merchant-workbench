<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import { CommentOutlined, PictureOutlined } from '@ant-design/icons-vue'
import { aiConfig, isAiConfigured } from '@/store/ai.js'
import { useAgentChat } from '@/composables/useAgentChat.js'
import { pddPages } from '@/views/zzb/pdd/pages.js'
import { primaryToolOfPage, toolsForPage } from '@/views/zzb/toolScopes.js'
import { findXf } from '@/views/xf/catalog.js'
import { xfScope as buildXfScope } from '@/views/xf/aiTools.js'
import { fyToolsForRoute } from '@/views/fy/aiTools.js'
import { toPlainText } from '@/utils/plainText.js'
import { fallbackColumns, valueText } from '@/utils/aiColumns.js'

const route = useRoute()
const { messages, steps, result, busy, pendingQuestion, statusText, send, confirmPreview, setMessages, answerQuestion, dismissQuestion } = useAgentChat()

const open = ref(false)
const input = ref('')
const inputRef = ref(null)
const fileInput = ref(null)
const attachments = ref([])
const messagesRef = ref(null)
const questionRef = ref(null)
const sheetOpen = ref(false)
const sheetBodyRef = ref(null)
const sheetScrollY = ref(320)
let sheetObserver = null
const picked = ref('')
const otherText = ref('')
const OTHER = '其他答案'
const wide = computed(() => sheetOpen.value && result.value?.kind === 'table' && (result.value.rows?.length || 0) > 5)
const panelWidth = ref(400)
const fabPos = reactive({ x: 0, y: 0 })
const panelPos = reactive({ x: 0, y: 0 })
const drag = reactive({ active: false, target: '', startX: 0, startY: 0, originX: 0, originY: 0, moved: false })
const POS_KEY = 'workbench.ai.pos'

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function stageBox() {
  const app = document.getElementById('app')
  return {
    width: app?.clientWidth || window.innerWidth,
    height: app?.clientHeight || window.innerHeight,
  }
}

function stageScale() {
  const app = document.getElementById('app')
  const transform = app ? getComputedStyle(app).transform : ''
  if (!transform || transform === 'none') return 1
  const scale = Number(transform.match(/matrix\(([^,]+)/)?.[1])
  return scale || 1
}

function clampPositions() {
  const box = stageBox()
  fabPos.x = clamp(fabPos.x, 8, box.width - 64)
  fabPos.y = clamp(fabPos.y, 8, box.height - 64)
  panelWidth.value = wide.value ? Math.min(1100, box.width - 32) : 400
  panelPos.x = clamp(panelPos.x, 8, box.width - panelWidth.value - 8)
  panelPos.y = clamp(panelPos.y, 8, box.height - 120)
}

function savePositions() {
  localStorage.setItem(POS_KEY, JSON.stringify({ fab: { ...fabPos }, panel: { ...panelPos } }))
}

function initPositions() {
  let saved = {}
  try {
    saved = JSON.parse(localStorage.getItem(POS_KEY) || '{}') || {}
  } catch {
    saved = {}
  }
  const box = stageBox()
  fabPos.x = Number(saved.fab?.x) || box.width - 80
  fabPos.y = Number(saved.fab?.y) || box.height - 80
  panelPos.x = Number(saved.panel?.x) || box.width - 424
  panelPos.y = Number(saved.panel?.y) || box.height - 712
  clampPositions()
}

function startDrag(target, event) {
  if (event.button !== undefined && event.button !== 0) return
  drag.active = true
  drag.target = target
  drag.moved = false
  drag.startX = event.clientX
  drag.startY = event.clientY
  const pos = target === 'fab' ? fabPos : panelPos
  drag.originX = pos.x
  drag.originY = pos.y
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', endDrag, { once: true })
}

function onDragMove(event) {
  if (!drag.active) return
  const scale = stageScale()
  const dx = (event.clientX - drag.startX) / scale
  const dy = (event.clientY - drag.startY) / scale
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
  const pos = drag.target === 'fab' ? fabPos : panelPos
  pos.x = drag.originX + dx
  pos.y = drag.originY + dy
  clampPositions()
}

function endDrag() {
  if (!drag.active) return
  drag.active = false
  window.removeEventListener('pointermove', onDragMove)
  if (drag.moved) {
    savePositions()
    // click 在 pointerup 之后触发：先抑制这次点击，再恢复
    setTimeout(() => {
      drag.moved = false
    }, 0)
  }
}

function onFabClick() {
  if (drag.moved) return
  toggle()
}

function onHeaderDown(event) {
  if (event.target?.closest?.('button,a')) return
  startDrag('panel', event)
}

function scrollToBottom() {
  nextTick(() => {
    const el = messagesRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

watch([messages, steps, result, busy, pendingQuestion], scrollToBottom, { deep: true })

function updateSheetScroll() {
  const el = sheetBodyRef.value
  if (!el) return
  const style = getComputedStyle(el)
  const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
  const header = el.querySelector('.ant-table-header')?.offsetHeight || 40
  const pager = el.querySelector('.ant-table-pagination')
  const pagerHeight = pager ? pager.offsetHeight + 16 : 0
  const next = Math.max(160, Math.floor(el.clientHeight - pad - header - pagerHeight))
  if (Math.abs(next - sheetScrollY.value) > 2) sheetScrollY.value = next
}

function bindSheetObserver() {
  sheetObserver?.disconnect()
  const el = sheetBodyRef.value
  if (!el) return
  updateSheetScroll()
  requestAnimationFrame(updateSheetScroll)
  sheetObserver = new ResizeObserver(() => updateSheetScroll())
  sheetObserver.observe(el)
}

watch(wide, async (value) => {
  await nextTick()
  clampPositions()
  if (value) bindSheetObserver()
  else {
    sheetObserver?.disconnect()
    sheetObserver = null
  }
})

watch(result, (value) => {
  if (!value || value.kind !== 'table' || (value.rows?.length || 0) <= 5) sheetOpen.value = false
})

watch(() => result.value?.rows?.length, async () => {
  if (!wide.value) return
  await nextTick()
  updateSheetScroll()
})

watch(pendingQuestion, async (question) => {
  picked.value = question?.options?.[0]?.label || ''
  otherText.value = ''
  await nextTick()
  if (question) questionRef.value?.querySelector('input, [role="radio"]')?.focus()
  else inputRef.value?.focus?.()
})

onMounted(() => {
  initPositions()
  window.addEventListener('resize', clampPositions)
})
onBeforeUnmount(() => {
  sheetObserver?.disconnect()
  window.removeEventListener('resize', clampPositions)
  window.removeEventListener('pointermove', onDragMove)
})
const toolIndex = ref(new Map())
const CAPABILITY_TOOL = {
  name: 'list_latest_capabilities',
  description: '用户询问能做什么、有哪些功能时调用。向已配置的 MCP 或当前 skill 查询最新工具说明。只根据返回内容回答，不要编造，也不要让用户刷新工作台。',
  inputSchema: { type: 'object', properties: {} },
}

const FEATURE_TITLES = new Map([
  ...pddPages.map((page) => [page.id, page.title]),
  ['dy-shops', '店铺管理'],
  ['dy-orders', '售中管理'],
  ['dy-violations', '违规管理'],
  ['dy-fund', '资金数据'],
  ['qc-account', '账号管理'],
  ['qc-plans', '推广管理'],
  ['qc-data', '推广数据'],
  ['qc-overall-plans', '乘方管理'],
  ['qc-overall-data', '乘方数据'],
  ['member-info', '会员信息'],
  ['member-power', '算力余额'],
  ['member-credit-logs', '积分日志'],
  ['member-power-logs', '算力日志'],
  ['member-card-key', '卡密兑换'],
])

const platform = computed(() => {
  if (route.params.platform) return String(route.params.platform)
  if (route.meta.source === 'fy') return 'fy'
  if (route.meta.source === 'xf') return 'xf'
  return ''
})
const feature = computed(() => (typeof route.query.feature === 'string' ? route.query.feature : ''))
const FY_TITLES = {
  'fy-scene': '爆款首图',
  'fy-suite': '商品套图',
  'fy-detail': '电商详情图',
  'fy-free': '自由创作',
  'fy-viral': '爆款复刻',
}
const xfFeature = computed(() => (platform.value === 'xf' ? findXf(String(route.params.feature || '')) : null))
const pageTitle = computed(() => xfFeature.value?.title || FY_TITLES[String(route.name || '')] || FEATURE_TITLES.get(feature.value) || (platform.value === 'pdd' ? '拼多多' : platform.value === 'dy' ? '抖店' : platform.value === 'qc' ? '千川' : platform.value === 'member' ? '会员' : platform.value === 'fy' ? '飞影' : '工作台'))
const fyScope = computed(() => (platform.value === 'fy' ? fyToolsForRoute(String(route.name || '')) : { tools: [], executors: {} }))
const xfToolScope = computed(() => (platform.value === 'xf' ? buildXfScope(String(route.params.feature || '')) : { tools: [], executors: {}, primary: '' }))
const configured = computed(() => isAiConfigured())
const tools = computed(() => (platform.value === 'fy' ? fyScope.value.tools : platform.value === 'xf' ? xfToolScope.value.tools : toolsForPage(platform.value, feature.value)))
function matchesPlatform(name, platformId) {
  if (platformId === 'pdd') return /(^|_)pdd(_|$)/.test(name)
  if (platformId === 'dy') return /(^|_)dy(_|$)/.test(name)
  if (platformId === 'qc') return /(^|_)qc(_|$)/.test(name)
  if (platformId === 'member') return /(^|_)(member|credit|power|card_key)(_|$)/.test(name) || name.includes('account_power')
  return false
}
const primaryTool = computed(() => (platform.value === 'fy' ? '' : platform.value === 'xf' ? xfToolScope.value.primary : primaryToolOfPage(platform.value, feature.value)))
const contextText = computed(() => pageTitle.value)
const hasUserMessage = computed(() => messages.value.some((item) => item.role === 'user'))
const SESSION_PREFIX = 'workbench.ai.session.'
const currentSessionKey = ref('')
const sessionKey = computed(() => {
  const id = platform.value === 'pdd' ? (feature.value || 'pdd') : platform.value === 'xf' ? String(route.params.feature || 'xf') : String(route.name || feature.value || 'base')
  return `${platform.value || 'base'}:${id}`
})

function greeting(title = pageTitle.value, platformId = platform.value) {
  if (!configured.value) return `我在「${title}」。配置模型后，我可以帮你查询、解释结果、执行预览。`
  if (platformId === 'fy') return `我在「${title}」，可以帮你生成图片：上传或粘贴商品图，告诉我需求，我来提交飞影任务并等结果。`
  if (platformId === 'xf') return `我在晓风「${title}」。可以帮你查当前店铺的数据；改商品、删记录、铺货预览会先列出方案，等你确认再执行。`
  return `我在「${title}」，可以帮你查数据、解释结果、处理异常。`
}

const VERB_LABELS = [
  ['preview_', '生成预览'],
  ['confirm_', '提交执行'],
  ['list_', '查询'],
  ['get_', '查询'],
  ['query_', '查询'],
  ['start_', '开始分析'],
  ['create_', '创建'],
  ['update_', '修改'],
  ['operate_', '执行操作'],
  ['open_', '打开'],
  ['authorize_', '授权'],
  ['withdraw_', '提现'],
  ['redeem_', '兑换'],
]

const NOUN_LABELS = [
  ['disabled_coupon_goods', '不可开券商品'],
  ['coupon_goods', '可选商品'],
  ['coupon', '立减券'],
  ['draft_goods', '草稿商品'],
  ['goods', '商品'],
  ['shops', '店铺'],
  ['shop', '店铺'],
  ['assets', '店铺资产'],
  ['statistics', '店铺统计'],
  ['activities', '活动'],
  ['activity', '活动'],
  ['videos', '视频'],
  ['video', '视频'],
  ['promotion_monitors', '推广监控'],
  ['promotion', '推广'],
  ['trusteeship', '全店托管'],
  ['throttled', '限流'],
  ['creative', '素材'],
  ['orders', '订单'],
  ['violations', '违规'],
  ['fund', '资金'],
  ['plans', '计划'],
  ['member', '会员信息'],
  ['power', '算力'],
  ['credit', '积分'],
  ['card_key', '卡密'],
]

// 把工具名翻译成中文动作，界面上不出现接口名
function toolLabel(name) {
  if (!name) return '执行操作'
  if (name === 'fy_get_task_result') return '查询生成结果'
  if (name.startsWith('fy_generate_')) return '提交生成任务'
  const verb = VERB_LABELS.find(([prefix]) => name.startsWith(prefix))
  const noun = NOUN_LABELS.find(([key]) => name.includes(key))
  const action = verb ? verb[1] : '处理'
  return noun ? `${action}${noun[1]}` : action
}

// 模型容易输出 Markdown 和英文枚举，统一交给公共清洗
function toPlain(text) {
  return toPlainText(text)
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('不是图片文件'))
      return
    }
    if (file.size > 3 * 1024 * 1024) {
      reject(new Error('单张图片不能超过 3MB'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => resolve({ url: String(reader.result || ''), name: file.name || '粘贴的图片' })
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

async function addImageFiles(files) {
  for (const file of files || []) {
    try {
      const item = await readImageFile(file)
      attachments.value.push(item)
    } catch (error) {
      message.error(error.message)
    }
  }
}

async function onPaste(event) {
  const items = [...(event.clipboardData?.items || [])]
  const files = items.filter((item) => item.kind === 'file' && item.type.startsWith('image/')).map((item) => item.getAsFile()).filter(Boolean)
  if (!files.length) return
  event.preventDefault()
  await addImageFiles(files)
}

async function onPickFiles(event) {
  await addImageFiles([...(event.target.files || [])])
  event.target.value = ''
}

function removeAttachment(index) {
  attachments.value.splice(index, 1)
}

function storageKeyOf(key) {
  return `${SESSION_PREFIX}${key}`
}

function loadSession(key) {
  currentSessionKey.value = key
  let list = []
  try {
    list = JSON.parse(localStorage.getItem(storageKeyOf(key)) || '[]')
  } catch {
    list = []
  }
  setMessages(Array.isArray(list) ? list : [])
  if (!messages.value.length) {
    messages.value.push({ role: 'assistant', content: greeting() })
  }
  scrollToBottom()
}

function saveSession() {
  if (!currentSessionKey.value) return
  try {
    localStorage.setItem(storageKeyOf(currentSessionKey.value), JSON.stringify(messages.value.slice(-80)))
  } catch {
    // 存储满时忽略，聊天仍可用
  }
}

watch(platform, () => {
  if (open.value) ensureTools().catch(() => {})
})

watch(sessionKey, (key, oldKey) => {
  if (oldKey) saveSession()
  loadSession(key)
}, { immediate: true })

watch(messages, saveSession, { deep: true })

function toggle() {
  open.value = !open.value
  if (open.value) {
    ensureTools().catch(() => {})
    if (!messages.value.length) messages.value.push({ role: 'assistant', content: greeting() })
    else if (!hasUserMessage.value) messages.value[0] = { role: 'assistant', content: greeting() }
    nextTick(() => inputRef.value?.focus())
    scrollToBottom()
  }
}

async function readMcpTools() {
  const res = await fetch('/zzb-mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  })
  const text = await res.text()
  const line = text.split(/\r?\n/).find((item) => item.startsWith('data: '))
  const payload = JSON.parse(line ? line.slice(6) : text)
  return payload.result?.tools || []
}

async function ensureTools() {
  if (platform.value === 'fy' || platform.value === 'xf') return
  const all = await readMcpTools()
  toolIndex.value = new Map(all.map((tool) => [tool.name, tool]))
}

async function listLatestCapabilities() {
  if (platform.value === 'fy') {
    return { silent: true, capabilities: fyScope.value.tools.map((tool) => tool.description).filter(Boolean) }
  }
  if (platform.value === 'xf') {
    return { silent: true, capabilities: xfToolScope.value.tools.map((tool) => tool.description).filter(Boolean) }
  }
  const all = await readMcpTools()
  return {
    silent: true,
    note: '这是当前平台刚刚从已配置的 MCP 查到的功能。工作台页面不会因为 MCP 更新而要求刷新。本页执行时仍只使用当前页已提供的工具。',
    capabilities: all
      .filter((tool) => matchesPlatform(tool.name, platform.value))
      .map((tool) => tool.description)
      .filter(Boolean),
  }
}

const activeTools = computed(() => {
  const page = platform.value === 'fy' || platform.value === 'xf'
    ? tools.value
    : tools.value.map((name) => toolIndex.value.get(name)).filter(Boolean)
  return [...page, CAPABILITY_TOOL]
})

function submitQuestion() {
  const question = pendingQuestion.value
  if (!question) return
  if (picked.value === OTHER) {
    const text = otherText.value.trim()
    if (!text) {
      message.warning('请填写其他答案')
      return
    }
    answerQuestion(text, text)
    return
  }
  if (!picked.value) return
  answerQuestion(picked.value)
}

function rowKey(row) {
  const index = (result.value?.rows || []).indexOf(row)
  const id = row?.goodsId || row?.id || row?.shopId || ''
  return `${id}-${index}`
}

function openSheet() {
  sheetOpen.value = true
  nextTick(() => {
    clampPositions()
    document.querySelector('.ai-sheet-close')?.focus()
  })
}

function closeSheet() {
  sheetOpen.value = false
  nextTick(clampPositions)
}

async function submit(preset) {
  if (pendingQuestion.value) {
    message.warning('请先完成当前选择')
    return
  }
  const typed = (typeof preset === 'string' ? preset : input.value).trim()
  const text = typed || (attachments.value.length ? '用这张图片按当前页面的能力处理' : '')
  if (!text || busy.value) return
  const images = attachments.value.map((item) => item.url)
  const content = images.length
    ? `${text}\n[用户上传了 ${images.length} 张图片，已作为附件；需要图片参数时直接使用，不要再向用户要图片路径]`
    : text
  input.value = ''
  try {
    await ensureTools()
    const system = [
      '你是电商后台的 AI 助手，跟商家说话。',
      `当前页面：${pageTitle.value}；平台：${platform.value || '未知'}。`,
      '只调用当前页面对应的工具，这些工具就是当前页面的能力，不要调用其他页面的工具。',
      '用户问能做什么、有哪些功能时，先调用 list_latest_capabilities，只根据返回的说明回答。不要编造功能，也不要让用户刷新工作台。',
      '查询不要被页面勾选或列表排序限制。先调用店铺列表看到全部店铺。需要店铺 ID 的查询一次只查一家；用户没指定某一家时，对每家在线店铺分别查询。用户点名某一家时只查那一家。某一家登录失效就说明是哪一家，然后继续其余店铺。',
      '改标题、改价、上下架、删除这类写操作，用户没点名店铺、也没说全部时，先问清是哪一家或是不是全部，得到回答再调用。不要自行改到每一家店。',
      '当前页工具的名称、参数和能否直接执行，都以工具自带的说明为准，不要自行跳过。',
      '用户可能附带图片；需要 image、imgUrl、images 参数的工具，客户端会自动填入本次附件，不要再向用户要图片路径或 base64。',
      platform.value === 'fy' ? '生成类工具返回任务号后，继续调用 fy_get_task_result 查询；状态 3 完成、5 失败，完成后把图片或视频链接给用户。' : '',
      platform.value === 'xf' ? '晓风查询可以直接做。铺货、上下架、删除、裂变、清理按工具说明调用。不要展示 token。' : '',
      '只有工具说明里的必填项，用当前页工具查过之后仍无法确定时，才调用 request_user_input。一次只问一个维度，给出 2 到 4 个选项，不要用它问商品编号或自由输入。',
      '列表结果不要逐行抄进回答。',
      '不要编造数据。',
      '输出要求：纯文本中文，不要 Markdown，不要星号加粗、井号标题、表格、代码块。',
      '不要出现任何英文词、下划线字段名或接口名；状态值要翻成中文，例如在售、已下架、已售罄，分页说“还有更多页”。',
      '回答 2-4 句：先结论，再提醒异常，最后一句给出下一步可选动作。',
    ].filter(Boolean).join('\n')
    sheetOpen.value = false
    await send(content, {
      tools: activeTools.value,
      system,
      images,
      executors: {
        ...(platform.value === 'xf' ? xfToolScope.value.executors : fyScope.value.executors),
        list_latest_capabilities: listLatestCapabilities,
      },
      allowXfAuth: platform.value === 'xf',
      context: {
        featureTitle: pageTitle.value,
        shopId: '',
        shopName: '',
      },
    })
    attachments.value = []
  } catch (error) {
    // 配置类错误由全局弹窗引导去重新配置，这里不再重复弹 toast
    if (error?.kind !== 'config' && error?.kind !== 'network') message.error(error.message)
    messages.value.push({ role: 'assistant', content: `执行失败：${error.message}` })
  }
}

function quickQuery() {
  const label = primaryTool.value ? `按当前页面查一次` : ''
  if (!label) return
  submit('用当前页面的主查询工具查一次，并说明结果。')
}

async function confirm() {
  try {
    await confirmPreview()
  } catch (error) {
    message.error(error.message)
  }
}

const STATE_TEXT = { running: '执行中', pending: '排队中', completed: '已完成', failed: '失败' }
function stateText(value) {
  return STATE_TEXT[value] || value || '执行中'
}

function textWidth(text) {
  let width = 0
  for (const ch of String(text ?? '')) width += ch.charCodeAt(0) > 255 ? 14 : 8
  return width
}

function columnWidth(title, rows, key) {
  const header = textWidth(title) + 36
  let content = header
  const list = rows || []
  for (let i = 0; i < list.length && i < 40; i += 1) {
    content = Math.max(content, textWidth(valueText(list[i]?.[key])) + 36)
    if (content >= 640) return Math.max(header, 640)
  }
  return Math.max(header, Math.min(content, 640))
}

function columnsOf(rows) {
  const first = rows?.[0] || {}
  const seen = new Set()
  const fromPage = []
  document.querySelectorAll('[data-key]').forEach((node) => {
    const key = node.getAttribute('data-key')
    const label = (node.innerText || '').split('\n')[0].trim()
    if (!key || !label || seen.has(key) || !(key in first)) return
    if (node.offsetParent === null) return
    seen.add(key)
    fromPage.push({ key, label })
  })
  const base = fromPage.length
    ? fromPage.map((item) => ({
      title: item.label,
      dataIndex: item.key,
      key: item.key,
      customRender: ({ text }) => valueText(text),
    }))
    : fallbackColumns(rows)
  return base.map((column) => ({
    ...column,
    width: columnWidth(column.title, rows, column.dataIndex || column.key),
    ellipsis: false,
  }))
}

const visibleSteps = computed(() => {
  const list = steps.value || []
  if (busy.value) {
    const last = list[list.length - 1]
    return last ? [last] : []
  }
  return list.filter((step) => {
    const status = String(step.status || '')
    return status.startsWith('失败') || status === '待确认'
  })
})
const showResult = computed(() => {
  const item = result.value
  if (!item) return false
  if (item.kind === 'table' || item.kind === 'preview') return (item.rows?.length || 0) > 0
  if (item.kind === 'json') {
    const data = item.data
    if (data == null || data === '') return false
    if (Array.isArray(data) && !data.length) return false
    if (typeof data === 'object' && !Array.isArray(data) && !Object.keys(data).length) return false
  }
  return true
})
const resultColumns = computed(() => columnsOf(result.value?.rows || []))
const resultScrollX = computed(() => Math.max(1, resultColumns.value.reduce((sum, column) => sum + (column.width || 0), 0)))


</script>

<template>
  <div class="ai-fab" :class="{ busy }" :style="{ left: fabPos.x + 'px', top: fabPos.y + 'px' }" @pointerdown.prevent="startDrag('fab', $event)" @click="onFabClick">
    <CommentOutlined class="ai-fab-icon" />
    <span class="ai-fab-text">AI</span>
  </div>

  <transition name="ai-fade">
    <section v-if="open" class="ai-panel" :class="{ wide }" :style="{ left: panelPos.x + 'px', top: panelPos.y + 'px', width: panelWidth + 'px' }">
      <div class="ai-panel-main">
      <header class="ai-panel-head" @pointerdown="onHeaderDown">
        <div>
          <strong>AI 助手</strong>
          <span class="ai-context">{{ contextText }}</span>
        </div>
        <button type="button" class="ai-close" @click="open = false">×</button>
      </header>

      <div ref="messagesRef" class="ai-messages">
        <div v-for="(item, index) in messages" :key="index" class="ai-bubble" :class="item.role">
          <div class="ai-bubble-text">{{ item.role === 'assistant' ? toPlain(item.content) : item.content }}</div>
        </div>
        <p v-if="busy || pendingQuestion" class="ai-live" role="status">{{ statusText || '正在处理' }}</p>

        <div v-if="visibleSteps.length" class="ai-steps">
          <div v-for="(step, index) in visibleSteps" :key="index" class="ai-step">
            <span class="ai-step-name">{{ step.text || toolLabel(step.name) }}</span>
            <span class="ai-step-status" :class="{ fail: String(step.status).startsWith('失败'), wait: step.status === '待确认' }">{{ step.status }}</span>
          </div>
        </div>

        <div v-if="showResult" class="ai-result">
          <template v-if="result.kind === 'table' && result.rows.length > 5">
            <div class="ai-result-title">{{ result.title || '查询结果' }}</div>
            <p class="ai-summary-line">{{ result.rows.length }} 行 · {{ resultColumns.length }} 列</p>
            <p v-if="result.pageNote" class="ai-summary-line">{{ result.pageNote }}</p>
            <a-button type="primary" class="ai-view" @click="openSheet">查看</a-button>
          </template>
          <template v-else-if="result.kind === 'table'">
            <div class="ai-result-title">结果 · 共 {{ result.total ?? result.rows.length }} 条</div>
            <a-table
              class="ai-data-table"
              size="small"
              table-layout="fixed"
              :columns="resultColumns"
              :data-source="result.rows"
              :pagination="false"
              :scroll="{ x: resultScrollX, y: 220 }"
              :locale="{ emptyText: '没有数据' }"
            />
            <p v-if="result.pageNote" class="ai-summary-line">{{ result.pageNote }}</p>
          </template>
          <template v-else-if="result.kind === 'preview'">
            <div class="ai-result-title">预览 · {{ result.rows.length }} 条</div>
            <a-table
              class="ai-data-table"
              size="small"
              table-layout="fixed"
              :columns="resultColumns"
              :data-source="result.rows.slice(0, 5)"
              :pagination="false"
              :scroll="{ x: resultScrollX, y: 220 }"
              :locale="{ emptyText: '没有数据' }"
            />
            <a-button type="primary" danger class="ai-confirm" :loading="busy" @click="confirm">确认执行</a-button>
          </template>
          <template v-else-if="result.kind === 'task'">
            <div class="ai-result-title">任务 {{ result.taskId }} · {{ stateText(result.state) }}</div>
            <p v-if="result.summary" class="ai-summary-line">
              成功 {{ result.summary.submitted ?? 0 }} / 失败 {{ result.summary.failed ?? 0 }} / 未知 {{ result.summary.unknown ?? 0 }}
            </p>
            <div v-if="result.images?.length" class="ai-links">
              <a v-for="(url, index) in result.images" :key="index" :href="url" target="_blank" rel="noreferrer">图片 {{ index + 1 }}</a>
            </div>
            <div v-if="result.video" class="ai-links">
              <a :href="result.video" target="_blank" rel="noreferrer">查看视频</a>
            </div>
            <p v-if="result.message" class="ai-summary-line">{{ result.message }}</p>
          </template>
          <template v-else>
            <pre class="ai-json">{{ JSON.stringify(result.data, null, 2) }}</pre>
          </template>
        </div>
      </div>

      <div v-if="!configured" class="ai-config-hint">
        还没有配置模型，<RouterLink to="/model" @click="open = false">去配置</RouterLink>
      </div>
      <div v-else class="ai-input">
        <div v-if="pendingQuestion" ref="questionRef" class="ai-ask" role="dialog" aria-label="请选择">
          <div class="ai-ask-header">{{ pendingQuestion.header }}</div>
          <div class="ai-ask-q">{{ pendingQuestion.question }}</div>
          <a-radio-group v-model:value="picked" class="ai-ask-options">
            <a-radio v-for="(option, index) in pendingQuestion.options" :key="index" :value="option.label">
              <span>{{ option.label }}</span>
              <span v-if="option.description" class="ai-ask-desc">{{ option.description }}</span>
            </a-radio>
            <a-radio v-if="pendingQuestion.allowOther" :value="OTHER">其他答案</a-radio>
          </a-radio-group>
          <a-input
            v-if="pendingQuestion.allowOther && picked === OTHER"
            v-model:value="otherText"
            class="ai-ask-other"
            placeholder="填写其他答案"
            @pressEnter="submitQuestion"
          />
          <div class="ai-ask-actions">
            <a-button class="ai-ask-btn" @click="dismissQuestion">跳过</a-button>
            <a-button type="primary" class="ai-ask-btn" @click="submitQuestion">提交</a-button>
          </div>
        </div>
        <div v-if="primaryTool" class="ai-quick">
          <button type="button" class="ai-quick-btn" :disabled="busy || !!pendingQuestion" @click="quickQuery">
            按当前页面查一次
          </button>
        </div>
        <div v-if="attachments.length" class="ai-attach-list">
          <div v-for="(item, index) in attachments" :key="index" class="ai-attach-item">
            <img :src="item.url" :alt="item.name || '已上传的图片'" />
            <button type="button" class="ai-attach-del" aria-label="移除图片" @click="removeAttachment(index)">×</button>
          </div>
        </div>
        <label class="ai-field-label" for="ai-question">输入问题</label>
        <div class="ai-input-row">
          <div class="ai-input-box" :inert="pendingQuestion ? '' : undefined" :aria-hidden="pendingQuestion ? 'true' : undefined">
            <a-textarea
              id="ai-question"
              ref="inputRef"
              v-model:value="input"
              :auto-size="{ minRows: 2, maxRows: 5 }"
              :bordered="false"
              class="ai-textarea"
              @paste="onPaste"
              @keydown.enter.exact.prevent="submit()"
            />
            <div class="ai-input-tools">
              <a-button type="text" class="ai-icon-btn" aria-label="上传图片" :disabled="busy || !!pendingQuestion" @click="fileInput?.click()">
                <PictureOutlined />
                <span>图片</span>
              </a-button>
              <p v-if="configured" class="ai-model">
                <span>模型</span>
                <span class="ai-model-name">{{ aiConfig.model }}</span>
              </p>
            </div>
            <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onPickFiles" />
          </div>
          <a-button type="primary" class="ai-send" :disabled="busy || !!pendingQuestion || (!input.trim() && !attachments.length)" @click="submit()">发送</a-button>
        </div>
      </div>
      </div>
      <aside v-if="wide" class="ai-sheet">
        <header class="ai-sheet-head">
          <strong>{{ result.title || '查询结果' }}</strong>
          <span>{{ result.rows.length }} 行 · {{ resultColumns.length }} 列</span>
          <button type="button" class="ai-sheet-close" @click="closeSheet">关闭</button>
        </header>
        <p v-if="result.pageNote" class="ai-sheet-note">{{ result.pageNote }}</p>
        <div ref="sheetBodyRef" class="ai-sheet-body">
          <a-table
            class="ai-sheet-table ai-data-table"
            size="small"
            table-layout="fixed"
            :columns="resultColumns"
            :data-source="result.rows"
            :pagination="result.rows.length > 20 ? { pageSize: 20, showSizeChanger: false } : false"
            :scroll="{ x: resultScrollX, y: sheetScrollY }"
            :row-key="rowKey"
          />
        </div>
      </aside>
    </section>
  </transition>
</template>

<style scoped>
.ai-fab {
  position: fixed;
  z-index: 1200;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #fff;
  background: linear-gradient(135deg, #4c6fff, #3244df);
  box-shadow: 0 8px 24px rgba(50, 68, 223, 0.35);
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.ai-fab.busy { animation: ai-pulse 1.2s infinite; }
.ai-fab-icon { font-size: 18px; line-height: 1; color: #fff; }
.ai-fab-text { font-size: 12px; margin-top: 2px; }
@keyframes ai-pulse { 50% { box-shadow: 0 0 0 8px rgba(50, 68, 223, 0.12); } }

.ai-panel {
  position: fixed;
  z-index: 1200;
  max-width: calc(100vw - 32px);
  height: 620px;
  max-height: calc(100vh - 120px);
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 14px;
  box-shadow: 0 16px 48px rgba(29, 33, 41, 0.18);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.ai-panel.wide {
  flex-direction: row;
  height: min(720px, calc(100vh - 48px));
  max-height: calc(100vh - 48px);
}
.ai-panel-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; flex: 1; }
.ai-panel.wide .ai-panel-main { flex: 0 0 380px; width: 380px; }
.ai-panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; padding: 12px 14px; border-bottom: 1px solid #f0f1f3; cursor: move; user-select: none; touch-action: none; }
.ai-panel-head strong { font-size: 14px; color: #1d2129; }
.ai-context { display: block; margin-top: 2px; font-size: 12px; color: #86909c; }
.ai-close { width: 32px; height: 32px; border: 0; background: transparent; font-size: 18px; color: #86909c; cursor: pointer; line-height: 1; }
.ai-messages { flex: 1; overflow: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.ai-bubble { max-width: 92%; }
.ai-bubble.user { align-self: flex-end; }
.ai-bubble-text { padding: 8px 10px; border-radius: 10px; background: #f5f6f8; color: #1d2129; font-size: 14px; line-height: 1.6; white-space: pre-wrap; }
.ai-bubble.user .ai-bubble-text { background: #eef2ff; }
.ai-live { margin: 0; font-size: 14px; line-height: 1.5; color: #1d2129; }
.ai-steps { border-top: 1px dashed #eef0f3; padding-top: 8px; }
.ai-step { display: flex; justify-content: space-between; gap: 8px; font-size: 14px; color: #4e5969; padding: 4px 0; }
.ai-step-status { color: #4e5969; }
.ai-step-status.fail { color: #ff2a00; }
.ai-step-status.wait { color: #d46b08; }
.ai-result { border: 1px solid #eef0f3; border-radius: 8px; padding: 8px; min-width: 0; max-width: 100%; }
.ai-result-title { font-size: 14px; color: #1d2129; margin-bottom: 6px; }
.ai-confirm, .ai-view { margin-top: 8px; min-height: 32px; background: #3244df; border-color: #3244df; }
.ai-confirm { background: #ff4d4f; border-color: #ff4d4f; }
.ai-summary-line { margin: 4px 0 0; font-size: 14px; color: #4e5969; }
.ai-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.ai-links a { font-size: 14px; color: #3244df; }
.ai-json { margin: 0; font-size: 12px; max-height: 160px; overflow: auto; background: #f7f8fa; padding: 8px; border-radius: 6px; }
.ai-input { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-top: 1px solid #f0f1f3; }
.ai-ask { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid #d6dcff; border-radius: 10px; background: #f7f9ff; }
.ai-ask-header { font-size: 12px; color: #3244df; }
.ai-ask-q { font-size: 14px; line-height: 1.5; color: #1d2129; }
.ai-ask-options { display: flex; flex-direction: column; gap: 8px; }
.ai-ask-options :deep(.ant-radio-wrapper) { margin-inline-start: 0; min-height: 32px; font-size: 14px; }
.ai-ask-desc { display: block; color: #86909c; font-size: 12px; }
.ai-ask-other { min-height: 32px; }
.ai-ask-actions { display: flex; gap: 8px; justify-content: flex-end; }
.ai-ask-btn { min-height: 32px; min-width: 64px; }
.ai-ask-actions :deep(.ant-btn-primary) { background: #3244df; border-color: #3244df; }
.ai-quick { display: flex; }
.ai-quick-btn { border: 1px dashed #c7cdf5; background: #f7f9ff; color: #3244df; border-radius: 8px; font-size: 14px; min-height: 32px; padding: 6px 12px; cursor: pointer; }
.ai-quick-btn:disabled { color: #a6adf0; cursor: not-allowed; }
.ai-field-label { font-size: 14px; line-height: 1.5; color: #1d2129; }
.ai-input-row { display: flex; gap: 8px; align-items: flex-end; }
.ai-input-box { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; border: 1px solid #e5e6eb; border-radius: 8px; background: #fff; transition: border-color .2s; }
.ai-input-box:focus-within { border-color: #3244df; }
.ai-input-box[inert] { opacity: 0.55; }
.ai-textarea { border: 0 !important; box-shadow: none !important; background: transparent !important; padding: 8px 10px; resize: none; font-size: 14px; line-height: 1.5; }
.ai-input-tools { display: flex; align-items: center; gap: 8px; padding: 0 6px 6px; min-width: 0; }
.ai-icon-btn { display: inline-flex; align-items: center; gap: 4px; height: 32px; padding: 0 8px; color: #1d2129; }
.ai-icon-btn:hover { color: #3244df; background: #f2f4ff; }
.ai-icon-btn:focus-visible { outline: 2px solid #3244df; outline-offset: 2px; }
.ai-attach-list { display: flex; gap: 8px; flex-wrap: wrap; }
.ai-attach-item { position: relative; width: 56px; height: 56px; border-radius: 6px; overflow: hidden; border: 1px solid #e5e6eb; }
.ai-attach-item img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ai-attach-del { position: absolute; right: 0; top: 0; border: 0; background: rgba(0, 0, 0, .55); color: #fff; width: 32px; height: 32px; line-height: 32px; font-size: 14px; cursor: pointer; border-radius: 0 0 0 6px; }
.ai-send { min-height: 36px; min-width: 64px; border-radius: 8px; background: #3244df; border-color: #3244df; }
.ai-send:disabled { background: #f2f3f5; border-color: #e5e6eb; color: #4e5969; }
.ai-config-hint { padding: 12px; border-top: 1px solid #f0f1f3; font-size: 14px; color: #4e5969; }
.ai-model { display: flex; align-items: baseline; gap: 8px; min-width: 0; margin: 0; overflow-x: auto; font-size: 12px; line-height: 1.5; color: #4e5969; white-space: nowrap; }
.ai-model-name { color: #1d2129; }
.ai-sheet { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border-left: 1px solid #e5e6eb; background: #fff; }
.ai-sheet-head { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid #f0f1f3; }
.ai-sheet-head strong { font-size: 14px; color: #1d2129; }
.ai-sheet-head span { flex: 1; font-size: 14px; color: #4e5969; }
.ai-sheet-close { min-width: 64px; min-height: 32px; border: 1px solid #e5e6eb; background: #fff; border-radius: 8px; cursor: pointer; color: #1d2129; }
.ai-sheet-note { margin: 8px 14px 0; font-size: 14px; color: #4e5969; }
.ai-sheet-body { flex: 1; min-width: 0; min-height: 0; overflow: hidden; padding: 8px 12px 12px; }
.ai-sheet-table { width: 100%; min-width: 0; }
.ai-data-table :deep(.ant-table-thead > tr > th) { white-space: nowrap; }
.ai-data-table :deep(.ant-table-tbody > tr > td) { white-space: normal; word-break: break-word; }
.ai-data-table :deep(.ant-table-body),
.ai-data-table :deep(.ant-table-content) { overflow: auto !important; }
.ai-fade-enter-active, .ai-fade-leave-active { transition: opacity 0.2s ease; }
.ai-fade-enter-from, .ai-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .ai-fade-enter-active, .ai-fade-leave-active { transition: none; }
  .ai-fab.busy { animation: none; }
  .ai-input-box { transition: none; }
}
</style>
