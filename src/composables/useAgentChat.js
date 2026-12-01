import { ref } from 'vue'
import { aiConfig, requestAiChat } from '@/store/ai.js'
import { createLog, updateLog } from '@/store/operationLogs.js'
import { withSuppressedActionLog } from '@/store/actionLog.js'
import { buildTitle, countsOf, metaForTool, normalizeRows, statusOf } from '@/utils/operationMeta.js'
import { createXfAuthLink, saveXfShop, waitXfAuth } from '@/api/xf.js'
import { shopById } from '@/store/pageShop.js'

const CONFIRM_MAP = {
  preview_pdd_goods_sale: 'confirm_pdd_goods_sale',
  preview_pdd_goods_price: 'confirm_pdd_goods_price',
  preview_pdd_goods_title: 'confirm_pdd_goods_title',
  preview_pdd_goods_delete: 'confirm_pdd_goods_delete',
  preview_pdd_goods_main_pic: 'confirm_pdd_goods_image_task',
  preview_pdd_goods_sku_pic: 'confirm_pdd_goods_image_task',
  preview_pdd_goods_label_pic: 'confirm_pdd_goods_image_task',
  preview_pdd_coupon_action: 'confirm_pdd_coupon_action',
  preview_pdd_activity_create: 'confirm_pdd_activity_create',
  preview_pdd_activity_stop: 'confirm_pdd_activity_stop',
  preview_pdd_creative_delivery: 'confirm_pdd_creative_delivery',
  preview_pdd_video_manage: 'confirm_pdd_video_manage',
  preview_pdd_unthrottle: 'confirm_pdd_unthrottle',
  preview_pdd_trusteeship_action: 'confirm_pdd_trusteeship_action',
  preview_pdd_promotion_create: 'confirm_pdd_promotion_create',
  preview_pdd_promotion_manage: 'confirm_pdd_promotion_manage',
  preview_pdd_promotion_group_action: 'confirm_pdd_promotion_group_action',
}
const XF_AUTH_TOOL = {
  name: 'start_xf_auth',
  description: '用户要授权晓风或绑定抖店时调用。生成授权链接并开始等待。用户只需要打开链接、登录并确认。不要让用户粘贴授权码或 token。',
  inputSchema: { type: 'object', properties: {} },
}

const USER_INPUT_TOOL = {
  name: 'request_user_input',
  description: '缺少一个稳定选项时，向用户提一个单选题。一次只问一个维度，选项 2 到 4 个。不要用它问商品编号、金额或自由文本。',
  inputSchema: {
    type: 'object',
    properties: {
      id: { type: 'string', description: '题目编号，字母数字' },
      header: { type: 'string', description: '不超过 20 字的短标题' },
      question: { type: 'string', description: '要问用户的那一句' },
      options: {
        type: 'array',
        description: '2 到 4 个选项',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            description: { type: 'string' },
          },
          required: ['label'],
        },
      },
      allowOther: { type: 'boolean', description: '为 true 时允许用户填写其他答案' },
    },
    required: ['question', 'options'],
  },
}

const PAGE_KEYS = ['hasMore', 'has_more', 'page', 'pageNo', 'page_no', 'total', 'nextPage', 'next_page']
const MAX_PAGES = 20
const MAX_STEPS = 12
const MAX_ROWS = 500
const localConfirms = new Map()

export function holdXfConfirm(token, run) {
  localConfirms.set(token, run)
}

function normalizeQuestion(args) {
  const options = (Array.isArray(args?.options) ? args.options : [])
    .map((item) => {
      if (typeof item === 'string') return { label: item.slice(0, 40), description: '' }
      return {
        label: String(item?.label || '').slice(0, 40),
        description: String(item?.description || '').slice(0, 120),
      }
    })
    .filter((item) => item.label)
    .slice(0, 4)
  if (options.length < 2 || !args?.question) return null
  const id = String(args.id || 'q').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'q'
  return {
    id,
    header: String(args.header || '请选择').slice(0, 20),
    question: String(args.question).slice(0, 300),
    options,
    allowOther: Boolean(args.allowOther),
  }
}

function rowList(data) {
  if (Array.isArray(data?.rows)) return data.rows
  if (Array.isArray(data?.list)) return data.list
  return null
}

function hasPageSignal(data) {
  if (!data || typeof data !== 'object') return false
  return PAGE_KEYS.some((key) => data[key] !== undefined && data[key] !== null)
}

function pageKeyOf(schema) {
  const props = schema?.properties || {}
  if (props.page) return 'page'
  if (props.pageNo) return 'pageNo'
  if (props.page_no) return 'page_no'
  return ''
}

function currentPage(data, args, pageKey) {
  const raw = data?.page ?? data?.pageNo ?? data?.page_no ?? (pageKey ? args?.[pageKey] : undefined) ?? 1
  const page = Number(raw)
  return Number.isFinite(page) && page > 0 ? page : 1
}

function wantsMore(data, rowCount) {
  if (!data) return false
  if (data.hasMore === false || data.has_more === false) return false
  if (data.hasMore === true || data.has_more === true) return true
  if (data.nextPage != null || data.next_page != null) return true
  const total = Number(data.total)
  return Number.isFinite(total) && rowCount < total
}

function nextCall(schema, args, data, page) {
  const pageKey = pageKeyOf(schema)
  if (!pageKey) return null
  const hinted = Number(data?.nextPage ?? data?.next_page)
  const nextPage = Number.isFinite(hinted) && hinted > page ? hinted : page + 1
  if (nextPage <= page) return null
  const nextArgs = { ...args, [pageKey]: nextPage }
  const sizeKey = schema?.properties?.pageSize ? 'pageSize' : schema?.properties?.page_size ? 'page_size' : ''
  if (sizeKey && nextArgs[sizeKey] == null && data?.pageSize != null) nextArgs[sizeKey] = data.pageSize
  return { args: nextArgs, page: nextPage }
}

function progressLine(page, count, total) {
  const known = Number(total)
  const n = Number.isFinite(known) && known > 0 ? known : count
  return `已取第 ${page} 页，共约 ${n} 条`
}

const TASK_MAP = {
  confirm_pdd_goods_sale: 'get_pdd_goods_sale_task',
  confirm_pdd_goods_price: 'get_pdd_goods_price_task',
  confirm_pdd_goods_title: 'get_pdd_goods_title_task',
  confirm_pdd_goods_delete: 'get_pdd_goods_delete_task',
  confirm_pdd_goods_image_task: 'get_pdd_goods_image_task',
  confirm_pdd_coupon_action: 'get_pdd_coupon_task',
  confirm_pdd_activity_create: 'get_pdd_activity_create_task',
  confirm_pdd_activity_stop: 'get_pdd_activity_task',
  confirm_pdd_creative_delivery: 'get_pdd_creative_delivery_task',
  confirm_pdd_video_manage: 'get_pdd_video_manage_task',
  confirm_pdd_unthrottle: 'get_pdd_unthrottle_task',
  confirm_pdd_trusteeship_action: 'get_pdd_trusteeship_task',
  confirm_pdd_promotion_create: 'get_pdd_promotion_create_task',
  confirm_pdd_promotion_manage: 'get_pdd_promotion_manage_task',
  confirm_pdd_promotion_group_action: 'get_pdd_promotion_group_task',
}

export function useAgentChat() {
  const messages = ref([])
  const steps = ref([])
  const result = ref(null)
  const busy = ref(false)
  const pendingQuestion = ref(null)
  const statusText = ref('')
  let rpcId = 0
  let sessionEpoch = 0
  let pendingResolve = null
  let activeLogId = ''
  let pendingLogId = ''
  let pendingMeta = null
  let activeMeta = null
  let activeContext = {}
  let toolTrail = []

  function ensureLog(meta) {
    if (!activeLogId) {
      activeLogId = createLog({
        requestId: String(Date.now()),
        featureTitle: meta?.featureTitle || activeContext.featureTitle || '其他操作',
        actionType: meta?.action || 'query',
        title: 'AI 操作',
        status: 'running',
        shopName: '',
        shopId: '',
      })
    }
    return activeLogId
  }

  function updateActive(patch) {
    if (!activeLogId) return
    updateLog(activeLogId, patch)
  }

  function startTool(meta) {
    ensureLog(meta)
    toolTrail.push({ name: meta.tool, label: meta.featureTitle, status: '执行中' })
    updateActive({ tools: [...toolTrail] })
  }

  function endTool(status) {
    if (!toolTrail.length) return
    toolTrail[toolTrail.length - 1].status = status
    updateActive({ tools: [...toolTrail] })
  }

  function summaryText(counts) {
    const parts = [`成功 ${counts.successCount}`]
    if (counts.failedCount) parts.push(`失败 ${counts.failedCount}`)
    if (counts.unknownCount) parts.push(`未完成 ${counts.unknownCount}`)
    return parts.join(' · ')
  }

  function settleQuestion(payload) {
    const resolve = pendingResolve
    pendingResolve = null
    pendingQuestion.value = null
    if (resolve) resolve(payload)
  }

  function answerQuestion(label, other = '') {
    if (!pendingQuestion.value) return
    settleQuestion({ action: 'answer', id: pendingQuestion.value.id, label: String(label || ''), other: String(other || '') })
  }

  function dismissQuestion() {
    if (!pendingQuestion.value) return
    settleQuestion({ action: 'dismiss', id: pendingQuestion.value.id })
  }

  function waitForAnswer(question, epoch) {
    return new Promise((resolve) => {
      pendingResolve = resolve
      pendingQuestion.value = question
      statusText.value = '请先完成当前选择'
      if (epoch !== sessionEpoch) settleQuestion({ action: 'aborted' })
    })
  }

  function pushStep(name, text, status = '执行中') {
    steps.value.push({ name, text, status })
    statusText.value = text
  }

  function patchStep(status, text) {
    const last = steps.value[steps.value.length - 1]
    if (!last) return
    last.status = status
    if (text) {
      last.text = text
      statusText.value = text
    }
  }

  function setMessages(list) {
    sessionEpoch += 1
    if (pendingResolve) settleQuestion({ action: 'aborted' })
    messages.value = Array.isArray(list) ? list : []
    steps.value = []
    result.value = null
    statusText.value = ''
    busy.value = false
  }

  async function mcp(method, params) {
    const res = await fetch('/zzb-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`MCP ${res.status}: ${text.slice(0, 160)}`)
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

  async function callTool(name, args) {
    const payload = await mcp('tools/call', { name, arguments: args })
    const text = (payload.content || []).map((item) => item.text || '').join('\n')
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      return { raw: text }
    }
    if (parsed?.ok === false) throw new Error(parsed.message || '工具执行失败')
    return parsed?.data ?? parsed
  }

  async function llm(messagesPayload, tools) {
    return requestAiChat({
      messages: messagesPayload,
      tools,
      temperature: Number(aiConfig.temperature) || 0.3,
    })
  }

  function renderResult(name, args, data) {
    if (data?.silent) return
    const meta = activeMeta || metaForTool(name, activeContext)
    if (data?.confirmToken) {
      result.value = { kind: 'preview', tool: name, token: data.confirmToken, rows: data.rows || [], action: args.action }
      const list = normalizeRows(data.rows)
      const counts = countsOf(list)
      pendingMeta = meta
      pendingLogId = activeLogId
      updateActive({
        actionType: meta.action,
        featureTitle: meta.featureTitle,
        title: buildTitle(meta, counts.itemCount),
        status: 'pending',
        items: list,
        itemCount: counts.itemCount,
        successCount: counts.successCount,
        failedCount: counts.failedCount,
        unknownCount: counts.unknownCount,
        summary: '等待你确认后执行',
      })
      return
    }
    if (data?.taskId) {
      result.value = { kind: 'task', taskId: data.taskId, state: data.state, rows: data.rows || [], summary: data.summary }
      updateActive({ actionType: meta.action, featureTitle: meta.featureTitle, status: 'running', taskId: data.taskId })
      if (TASK_MAP[name]) pollTask(TASK_MAP[name], data.taskId, meta, activeLogId)
      return
    }
    if (Array.isArray(data?.rows) || Array.isArray(data?.list)) {
      const rows = data.rows || data.list
      result.value = {
        kind: 'table',
        tool: name,
        rows,
        total: data.total ?? rows.length,
        pageNote: data.pageNote || '',
        title: meta.featureTitle || '查询结果',
      }
      if (rows.length > 5) statusText.value = data.pageNote || '已整理成表'
      const list = normalizeRows(rows)
      updateActive({
        actionType: 'query',
        featureTitle: meta.featureTitle,
        title: buildTitle({ ...meta, action: 'query' }, list.length),
        status: 'success',
        items: list,
        itemCount: list.length,
        successCount: list.length,
        failedCount: 0,
        unknownCount: 0,
        summary: `查询 ${list.length} 条`,
      })
      return
    }
    result.value = { kind: 'json', tool: name, data }
    updateActive({ actionType: meta.action, featureTitle: meta.featureTitle, status: 'success', summary: '' })
  }

  async function pollTask(taskTool, taskId, meta = activeMeta, logId = activeLogId) {
    try {
      const data = await callTool(taskTool, { taskId })
      result.value = { kind: 'task', taskId, state: data.state, rows: data.rows || [], summary: data.summary }
      const list = normalizeRows(data.rows)
      const counts = countsOf(list, data.summary)
      const running = data.state === 'running' || data.state === 'pending'
      const logMeta = meta || metaForTool(taskTool, activeContext)
      if (logId) {
        updateLog(logId, {
          actionType: logMeta.action,
          featureTitle: logMeta.featureTitle,
          title: buildTitle(logMeta, counts.itemCount),
          status: running ? 'running' : statusOf(counts),
          taskId,
          items: list,
          itemCount: counts.itemCount,
          successCount: counts.successCount,
          failedCount: counts.failedCount,
          unknownCount: counts.unknownCount,
          summary: running ? '正在执行' : summaryText(counts),
        })
      }
      if (running) {
        setTimeout(() => pollTask(taskTool, taskId, logMeta, logId), 2000)
      }
    } catch (error) {
      result.value = { kind: 'json', tool: taskTool, data: { error: error.message, taskId } }
      if (logId) updateLog(logId, { status: 'failed', error: error.message })
    }
  }

  function injectImages(args, schema, images) {
    if (!images.length || !schema?.properties) return
    const props = schema.properties
    if (props.image?.type === 'string' && !args.image) args.image = images[0]
    if (props.imgUrl?.type === 'string' && !args.imgUrl) args.imgUrl = images[0]
    if (props.images?.type === 'array' && props.images.items?.type === 'string' && (!Array.isArray(args.images) || !args.images.length)) {
      args.images = [...images]
    }
  }

  async function pollFy(taskNo, poller, meta = activeMeta, logId = activeLogId) {
    try {
      const data = await poller({ taskNo }, {})
      const status = Number(data?.status)
      const state = status === 3 ? 'completed' : status === 5 ? 'failed' : 'running'
      result.value = {
        kind: 'task',
        taskId: taskNo,
        state,
        rows: [],
        images: data?.images || [],
        video: data?.video || '',
        message: data?.message || '',
      }
      const images = data?.images || []
      const fyMeta = meta || metaForTool('fy_generate', activeContext)
      if (logId) {
        updateLog(logId, {
          status: state === 'completed' ? 'success' : state === 'failed' ? 'failed' : 'running',
          title: buildTitle(fyMeta, images.length || 1),
          itemCount: images.length || 1,
          successCount: state === 'completed' ? images.length || 1 : 0,
          failedCount: state === 'failed' ? 1 : 0,
          summary: state === 'completed' ? `生成 ${images.length || 1} 张` : state === 'failed' ? (data?.message || '生成失败') : '正在生成',
        })
      }
      if (state === 'running') setTimeout(() => pollFy(taskNo, poller, fyMeta, logId), 5000)
    } catch (error) {
      result.value = { kind: 'json', tool: 'fy_get_task_result', data: { error: error.message, taskNo } }
      if (logId) updateLog(logId, { status: 'failed', error: error.message })
    }
  }

  async function callToolPaged(name, args, schema, onPage, shouldStop) {
    const data = await callTool(name, args)
    if (shouldStop()) return null
    const rows = rowList(data)
    if (!rows) return data
    const pageKey = pageKeyOf(schema)
    if (!hasPageSignal(data)) {
      const asked = pageKey && (args?.page != null || args?.pageNo != null || args?.page_no != null)
      return asked ? { ...data, pageNote: '后面的页接口没给' } : data
    }
    let page = currentPage(data, args, pageKey)
    let merged = rows.slice(0, MAX_ROWS)
    let latest = data
    onPage(page, merged.length, data.total)
    let pages = 1
    while (pages < MAX_PAGES && merged.length < MAX_ROWS && wantsMore(latest, merged.length)) {
      const next = nextCall(schema, args, latest, page)
      if (!next) return { ...withRows(latest, data, merged), pageNote: '后面的页接口没给' }
      const more = await callTool(name, next.args)
      if (shouldStop()) return null
      const moreRows = rowList(more)
      if (!moreRows?.length) break
      merged = merged.concat(moreRows).slice(0, MAX_ROWS)
      latest = more
      page = next.page
      pages += 1
      onPage(page, merged.length, more.total ?? data.total)
      if (!hasPageSignal(more)) break
    }
    const total = Number(latest.total ?? data.total)
    const capped = pages >= MAX_PAGES || merged.length >= MAX_ROWS
    const totalText = Number.isFinite(total) ? `${total} 条` : '更多'
    const pageNote = capped && wantsMore(latest, merged.length) ? `一共 ${totalText}，这次取出 ${merged.length} 条。需要的话可以继续取后面的。` : ''
    const out = { ...withRows(latest, data, merged), total: Number.isFinite(total) ? total : merged.length }
    if (pageNote) out.pageNote = pageNote
    return out
  }

  function withRows(latest, first, merged) {
    const out = { ...latest, rows: merged }
    if (Array.isArray(first?.list) || Array.isArray(latest?.list)) out.list = merged
    return out
  }

  async function confirmPreview() {
    const current = result.value
    if (!current || current.kind !== 'preview') return
    if (localConfirms.has(current.token)) {
      const run = localConfirms.get(current.token)
      localConfirms.delete(current.token)
      const logId = pendingLogId || activeLogId
      busy.value = true
      try {
        const data = await run()
        result.value = { kind: 'table', tool: current.tool, rows: data?.rows || [], total: data?.rows?.length || 0, title: '已执行' }
        messages.value.push({ role: 'assistant', content: data?.msg || data?.summary || '已执行。' })
        if (logId) updateLog(logId, { status: 'success', summary: data?.msg || '已执行' })
      } catch (error) {
        if (logId) updateLog(logId, { status: 'failed', error: error.message })
        throw error
      } finally {
        busy.value = false
      }
      return
    }
    const confirmTool = CONFIRM_MAP[current.tool]
    if (!confirmTool) throw new Error('这个预览没有对应的确认工具')
    const logId = pendingLogId || activeLogId
    const meta = pendingMeta || activeMeta
    busy.value = true
    try {
      const data = await callTool(confirmTool, { confirmToken: current.token, confirmed: true })
      result.value = { kind: 'task', taskId: data.taskId, state: data.state, rows: data.rows || [], summary: data.summary }
      messages.value.push({ role: 'assistant', content: '已提交，正在执行，结果显示在下方。' })
      if (logId) {
        updateLog(logId, {
          status: 'running',
          taskId: data.taskId || '',
          summary: '已提交，正在执行',
          actionType: meta?.action || 'update',
          featureTitle: meta?.featureTitle || activeContext.featureTitle || '其他操作',
        })
      }
      pendingLogId = ''
      if (TASK_MAP[confirmTool] && data.taskId) pollTask(TASK_MAP[confirmTool], data.taskId, meta, logId)
    } catch (error) {
      if (logId) updateLog(logId, { status: 'failed', error: error.message })
      throw error
    } finally {
      busy.value = false
    }
  }

  function openingText(name) {
    if (name === USER_INPUT_TOOL.name) return '正在确认选项'
    if (String(name).startsWith('preview_')) return '正在生成预览'
    if (/^(list_|get_|query_|search_|read_)/.test(String(name))) return '正在查询'
    if (String(name).startsWith('fy_')) return '正在生成'
    return '正在处理'
  }

  async function send(text, { tools, system, images = [], executors = {}, context = {}, allowXfAuth = false }) {
    if (!text || busy.value || pendingQuestion.value) return
    messages.value.push({ role: 'user', content: text })
    busy.value = true
    steps.value = []
    statusText.value = '正在处理'
    activeLogId = ''
    pendingLogId = ''
    pendingMeta = null
    activeMeta = null
    activeContext = context || {}
    toolTrail = []
    const myEpoch = sessionEpoch
    try {
      const history = messages.value
        .filter((item) => item.role === 'user' || item.role === 'assistant')
        .map((item) => ({ role: item.role, content: item.content }))
      const apiMessages = [{ role: 'system', content: system }, ...history]
      const pageTools = tools.filter((tool) => tool?.name && tool.name !== USER_INPUT_TOOL.name && tool.name !== XF_AUTH_TOOL.name)
      const toolMap = new Map(pageTools.map((tool) => [tool.name, tool]))
      const openAiTools = [...pageTools, USER_INPUT_TOOL, ...(allowXfAuth ? [XF_AUTH_TOOL] : [])].map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: String(tool.description || ''),
          parameters: tool.inputSchema || { type: 'object', properties: {} },
        },
      }))
      let hitStepLimit = false
      for (let step = 0; step < MAX_STEPS; step += 1) {
        const reply = await llm(apiMessages, openAiTools)
        if (myEpoch !== sessionEpoch) return
        const replyMessage = reply.choices?.[0]?.message
        if (!replyMessage) throw new Error('模型没有返回内容')
        if (replyMessage.content) messages.value.push({ role: 'assistant', content: replyMessage.content })
        const calls = replyMessage.tool_calls || []
        if (!calls.length) break
        apiMessages.push(replyMessage)
        for (const call of calls) {
          const name = call.function?.name
          let args = {}
          try {
            args = JSON.parse(call.function?.arguments || '{}')
          } catch {
            args = {}
          }
          if (name === XF_AUTH_TOOL.name) {
            pushStep(name, '正在生成授权链接')
            try {
              const created = await createXfAuthLink()
              if (myEpoch !== sessionEpoch) return
              messages.value.push({ role: 'assistant', content: `请打开这个地址，登录抖店并确认授权：\n${created.url}` })
              patchStep('已打开', '等待你登录并授权')
              waitXfAuth(created.state).then((shop) => {
                saveXfShop(shop)
                messages.value.push({ role: 'assistant', content: `${shop.shopName || '店铺'} 已接入。` })
              }).catch((error) => {
                messages.value.push({ role: 'assistant', content: `还没有拿到晓风 token：${error.message || '授权未完成'}` })
              })
              apiMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ ok: true, url: created.url, message: '链接已展示给用户，正在等待授权' }) })
            } catch (error) {
              patchStep(`失败：${error.message}`, `失败：${error.message}`)
              apiMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ ok: false, message: error.message }) })
            }
            continue
          }
          if (name === USER_INPUT_TOOL.name) {
            pushStep(name, '正在确认选项')
            const question = normalizeQuestion(args)
            if (!question) {
              patchStep('失败：选项需要 2 到 4 个', '选项需要 2 到 4 个')
              apiMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ ok: false, message: '选项需要 2 到 4 个' }) })
              continue
            }
            const answer = await waitForAnswer(question, myEpoch)
            if (myEpoch !== sessionEpoch || answer?.action === 'aborted') return
            const picked = answer.action === 'dismiss' ? '已跳过选择' : `已选择${answer.label || ''}`
            patchStep(answer.action === 'dismiss' ? '已跳过' : '已选择', picked)
            apiMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(answer) })
            continue
          }
          activeMeta = metaForTool(name, activeContext)
          startTool(activeMeta)
          pushStep(name, openingText(name))
          try {
            if (executors[name]) {
              const data = await withSuppressedActionLog(() => executors[name](args, { images }))
              if (myEpoch !== sessionEpoch) return
              patchStep(data?.taskNo ? '已提交任务' : '成功', data?.taskNo ? '已提交，正在生成' : '已完成')
              endTool(data?.taskNo ? '已提交任务' : '成功')
              if (data?.taskNo) {
                window.dispatchEvent(new CustomEvent('workbench:fy-task', {
                  detail: { taskNo: data.taskNo, title: data.title || 'AI 生成' },
                }))
                result.value = { kind: 'task', taskId: data.taskNo, state: 'running', rows: [] }
                updateActive({
                  actionType: activeMeta.action,
                  featureTitle: activeMeta.featureTitle,
                  title: buildTitle(activeMeta, 1),
                  status: 'running',
                  taskId: data.taskNo,
                  summary: '已提交，正在执行',
                })
                if (executors.fy_get_task_result) pollFy(data.taskNo, executors.fy_get_task_result, activeMeta, activeLogId)
              } else {
                renderResult(name, args, data)
              }
              apiMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(data).slice(0, 10000) })
              continue
            }
            const schema = toolMap.get(name)?.inputSchema
            const usedId = String(args.shopId || (Array.isArray(args.shopIds) ? args.shopIds[0] : '') || '')
            const used = shopById(usedId)
            if (usedId) updateActive({ shopId: usedId, shopName: used?.shopName || '' })
            injectImages(args, schema, images)
            const data = await callToolPaged(
              name,
              args,
              schema,
              (page, count, total) => patchStep('执行中', progressLine(page, count, total)),
              () => myEpoch !== sessionEpoch,
            )
            if (myEpoch !== sessionEpoch || !data) return
            const doneText = data.confirmToken ? '等待确认执行' : (data.pageNote || (rowList(data) && rowList(data).length > 5 ? '已整理成表' : '已完成'))
            patchStep(data.confirmToken ? '待确认' : '成功', doneText)
            endTool(data.confirmToken ? '待确认' : '成功')
            renderResult(name, args, data)
            apiMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(data).slice(0, 10000) })
          } catch (error) {
            patchStep(`失败：${error.message}`, `失败：${error.message}`)
            endTool(`失败：${error.message}`)
            updateActive({ status: 'failed', error: error.message, summary: error.message })
            apiMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ ok: false, message: error.message }) })
          }
        }
        if (step === MAX_STEPS - 1) hitStepLimit = true
      }
      if (hitStepLimit && myEpoch === sessionEpoch) {
        messages.value.push({
          role: 'assistant',
          content: '这一轮能连续调用的次数已经用完。上面是已经查到的部分，其余店铺还没继续。可以说从哪一家接着查。',
        })
      }
    } finally {
      if (myEpoch === sessionEpoch) busy.value = false
    }
  }

  return { messages, steps, result, busy, pendingQuestion, statusText, send, confirmPreview, setMessages, answerQuestion, dismissQuestion }
}
