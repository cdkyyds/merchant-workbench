import { readPersisted, writePersisted } from '@/store/persist.js'
import { loggedAction } from '@/store/actionLog.js'
import { callFyTool, fyMcpLoggedIn, markFyMcpLogin } from '@/api/fy-mcp-client.js'

const FY_KEY = 'workbench.fyToken'
const FY_MCP_URL_KEY = 'workbench.fyMcpUrl'
const FY_ACCOUNT_KEY = 'workbench.fyAccount'
const FY_MCP_URL = 'https://fyaimcp.feiyingai.com/mcp'

export function readFyAccount() {
  try {
    return JSON.parse(readPersisted(FY_ACCOUNT_KEY, '') || '{}')
  } catch {
    return {}
  }
}

export function saveFyAccount(info) {
  return writePersisted(FY_ACCOUNT_KEY, JSON.stringify(info || {}))
}

export function readFyToken() {
  return readPersisted(FY_KEY, '')
}

export function saveFyToken(token) {
  const value = String(token || '').trim()
  return writePersisted(FY_KEY, value)
}

export function readFyMcpUrl() {
  return String(readPersisted(FY_MCP_URL_KEY, '')).trim() === FY_MCP_URL ? FY_MCP_URL : ''
}

export function saveFyMcpUrl(url) {
  const value = String(url || '').trim()
  return writePersisted(FY_MCP_URL_KEY, value === FY_MCP_URL ? value : '')
}

function requireMcp() {
  if (!readFyMcpUrl()) throw new Error('飞影只支持 MCP 调用，请先在接入页粘贴「复制 MCP」的配置。')
}

const FY_MCP_NO_KEY = '这份 MCP 配置里没有 Authorization，请在飞影里重新复制一份。'
const FY_MCP_BAD_KEY = '这个 ApiKey 无法登录，请到飞影个人中心重新复制一份。'

/**
 * 会话级登录：页面刷新或会话重建后都要重新 set_fy_token 一次，不花积分。
 * set_fy_token 遇到无效 Key 不抛错、只返回 configured:false，所以结论看 get_auth_status。
 */
export async function ensureFyMcpLogin(apiKey, { force = false } = {}) {
  // 显式传入新 Key 时要真的重登一次，不能因为当前会话已登录就当作通过了
  if (!force && !apiKey && fyMcpLoggedIn()) return {}
  const key = String(apiKey ?? readFyToken() ?? '').trim()
  if (!key) throw new Error(FY_MCP_NO_KEY)
  let login = {}
  try {
    login = await callFyTool('set_fy_token', { token: key })
  } catch {
    // 传输层的错吞掉，是否登录成功以下面的 get_auth_status 为准
  }
  let status = {}
  try {
    status = await callFyTool('get_auth_status', {})
  } catch {
    status = {}
  }
  if (status?.configured !== true) {
    markFyMcpLogin(false)
    throw new Error(FY_MCP_BAD_KEY)
  }
  markFyMcpLogin(true)
  return login || {}
}

/** 业务工具统一入口：登录 → 调用；被服务端判定未登录就把登录态打回未登录 */
async function fyTool(name, args) {
  await ensureFyMcpLogin()
  try {
    return await callFyTool(name, args)
  } catch (error) {
    if (/登录/.test(error?.message || '')) markFyMcpLogin(false)
    throw error
  }
}

/** 接入页判断「通道通不通、登录没登录」用 */
export async function fyMcpAuthStatus() {
  return fyTool('get_auth_status', {})
}

function taskPayload(data) {
  return { result: data?.result || data?.Result || data || {} }
}

const FREEDOM_SUBTYPE = {
  '/productAi/commonImgGen': 'base',
  '/productAi/modelDressUp': 'model_dress',
  '/productAi/productTrans': 'product_trans',
  '/productAi/jewelryTryOn': 'jewelry',
}

function mcpArgs(path, values) {
  const num = Number(values.num)
  const count = Number(values.imageCount)
  if (path === '/productAi/sceneImgGen') {
    return ['create_scene_image', { imgUrl: values.imgUrl, prompt: values.prompt, ratio: values.ratio, num: Number.isFinite(num) ? num : undefined }]
  }
  if (path === '/productAi/productSuiteGenerate') {
    return ['create_product_photo_set', {
      imgUrl: values.imgUrl,
      productName: values.productName,
      ratio: values.ratio,
      mode: 1,
      suiteTypes: values.suiteTypes || '',
      imageCount: Number.isFinite(count) ? count : 1,
      userInputRequirement: values.userInputRequirement || '',
    }]
  }
  if (path === '/productAi/productDetailDescriptionGenerate') {
    return ['create_detail_page', {
      imgUrl: values.imgUrl,
      productName: values.productName,
      vocInfo: values.vocInfo,
      language: values.language,
      style: values.style,
      imageCount: Number.isFinite(count) ? count : undefined,
      ratio: values.ratio,
    }]
  }
  if (FREEDOM_SUBTYPE[path]) {
    return ['create_freedom_image', {
      subType: FREEDOM_SUBTYPE[path],
      imgUrl: values.imgUrl,
      prompt: values.prompt,
      ratio: values.ratio,
      num: Number.isFinite(num) ? num : undefined,
    }]
  }
  if (path === '/videoRecreate/createTask') {
    const prompt = String(values.prompt || '')
    const named = prompt.match(/^商品名称：(.+)\n([\s\S]*)$/)
    return ['create_viral_video_recreate', {
      videoUrl: values.videoUrl,
      imgUrls: values.imgUrls,
      productName: named ? named[1].trim() : undefined,
      prompt: named ? named[2].trim() : prompt,
      mode: named ? 1 : 2,
      resolution: values.resolution || '720P',
      originDuration: Number(values.originDuration) || undefined,
    }]
  }
  return ['', null]
}

function cleanArgs(args) {
  return Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined && value !== null))
}

export function helpWrite(imageUrls) {
  return loggedAction({ title: '帮写商品卖点', actionType: 'query' }, async () => {
    requireMcp()
    const data = await fyTool('ai_help_write', { imageUrls: String(imageUrls || '') })
    return { code: 0, success: true, result: data.result || data.Result || data }
  })
}

function taskNoOf(data) {
  const result = data?.result || data?.Result || {}
  return result.TaskNo || result.taskNo || result.TaskNoStr || data?.TaskNo || ''
}

function parseResult(raw) {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch {
      return { text: raw }
    }
  }
  return raw
}

const TASK_TITLE = {
  '/productAi/sceneImgGen': '爆款首图',
  '/productAi/productSuiteGenerate': '商品套图',
  '/productAi/productDetailDescriptionGenerate': '电商详情页',
  '/productAi/commonImgGen': '自由创作',
  '/productAi/modelDressUp': '模特换装',
  '/productAi/productTrans': '商品翻译',
  '/productAi/jewelryTryOn': '珠宝试戴',
  '/videoRecreate/createTask': '爆款复刻',
}

export function createTask(path, values) {
  return loggedAction({ title: `生成${TASK_TITLE[path] || '图片'}`, actionType: 'generate' }, async () => {
    requireMcp()
    const [name, args] = mcpArgs(path, values || {})
    if (!name) return { ok: false, message: '创建失败' }
    try {
      const data = await fyTool(name, cleanArgs(args))
      const taskNo = taskNoOf(taskPayload(data))
      if (!taskNo) return { ok: false, message: data.message || data.text || '创建失败' }
      return { ok: true, taskNo }
    } catch (error) {
      return { ok: false, message: error.message || '创建失败' }
    }
  })
}

function outputOf(parsed) {
  const images = []
  ;(parsed?.ImageUrls || parsed?.imageUrls || []).forEach((url) => {
    if (url) images.push(url)
  })
  const subs = parsed?.SubTasks || parsed?.subTasks
  if (subs && typeof subs === 'object') {
    Object.values(subs).forEach((sub) => {
      ;(sub?.ImageUrls || []).forEach((url) => {
        if (url) images.push(url)
      })
    })
  }
  return {
    images,
    video: parsed?.VideoUrl || parsed?.videoUrl || '',
  }
}

export async function fetchTask(taskNo) {
  requireMcp()
  return taskPayload(await fyTool('get_task_result', { taskNo, needParams: true }))
}

/** 服务端历史接口：飞影客户端查历史用的就是它，这里只读，不创建任务 */

const FY_API_BASE = 'https://safe2.zzbtool.com/fyApi'

const TYPE_LABEL = {
  20: '爆款首图',
  30: '模特换装',
  40: '商品翻译',
  50: '自由作图',
  70: '商品套图',
  71: '电商详情页',
  80: '服饰穿戴',
  90: '爆款复刻',
}

export function mapHistoryTask(item) {
  const parsed = parseResult(item?.Result)
  const params = parseResult(item?.Params)
  const output = outputOf(parsed)
  const status = Number(item?.Status)
  const product = String(params.ProductName || params.productName || '').trim()
  const name = String(item?.TaskName || '').trim()
  const desc = String(
    params.Prompt ?? params.prompt ?? params.UserInputRequirement ?? params.VocInfo ?? params.vocInfo ?? '',
  ).trim().replace(/\s+/g, ' ')
  const title = product || name || (desc ? (desc.length > 42 ? `${desc.slice(0, 42)}…` : desc) : '') || TYPE_LABEL[Number(item?.TaskType)] || '生成记录'
  const time = Date.parse(String(item?.CreateTime || '').replace(' ', 'T'))
  return {
    taskNo: item?.TaskNo || item?.taskNo || '',
    title,
    tag: TYPE_LABEL[Number(item?.TaskType)] || '',
    ratio: String(params.ratio || params.Ratio || '').trim(),
    status: Number.isFinite(status) ? status : 1,
    images: output.images,
    video: output.video,
    message: status === 5 ? (item?.FailReason || '生成失败') : '',
    createdAt: Number.isFinite(time) ? time : Date.now(),
  }
}

/**
 * 服务端历史：飞影客户端查历史用的就是这个接口。
 * MCP 没有暴露它，所以这里用「复制 MCP」里带的 Token 只读查询，不创建任务。
 */
export async function fetchFyHistory(taskType, size = 20) {
  const token = String(readFyToken() || '').trim()
  if (!token || !taskType) return []
  const url = `${FY_API_BASE}/task/taskList?page=1&size=${size}&taskType=${encodeURIComponent(taskType)}`
  const response = await fetch(url, { headers: { Token: token } })
  if (!response.ok) return []
  const data = await response.json().catch(() => ({}))
  const list = data?.result?.Datas || data?.result?.datas || []
  return Array.isArray(list) ? list.map(mapHistoryTask).filter((item) => item.taskNo) : []
}
export function readTaskView(payload) {
  const result = payload?.result || payload?.Result || payload || {}
  const parsed = parseResult(result.Result)
  const params = parseResult(result.Params)
  const status = Number(result.Status)
  const output = outputOf(parsed)
  return {
    status: Number.isFinite(status) ? status : 1,
    images: output.images,
    video: output.video,
    ratio: String(params.ratio || params.Ratio || '').trim(),
    message: status === 5 ? (result.FailReason || payload?.msg || '生成失败') : '',
  }
}

const POLL_MS = 10000

export function watchTask(taskNo, onUpdate, onFail) {
  let stopped = false
  const run = async () => {
    while (!stopped) {
      try {
        const current = await fetchTask(taskNo)
        const view = readTaskView(current)
        onUpdate(view)
        if (view.status === 3 || view.status === 5) return
      } catch (error) {
        // onFail 返回 false 表示不再重试（例如任务号已失效）
        if (onFail && onFail(error) === false) return
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    }
  }
  run()
  return () => { stopped = true }
}

export function uploadMedia(file, kind = 'image') {
  return loggedAction({ title: `上传${kind === 'image' ? '图片' : '素材'}`, actionType: 'create' }, async () => {
    requireMcp()
    const contentBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '')
      reader.onerror = () => reject(new Error('读取文件失败'))
      reader.readAsDataURL(file)
    })
    const data = await fyTool('upload_media', {
      fileName: file.name || 'file',
      contentBase64,
      kind: kind === 'image' ? 'image' : 'file',
    })
    const url = data.url || data.Url || data.result?.url || ''
    if (!url) throw new Error(data.message || data.text || '上传失败')
    return { ok: true, url }
  }).then((result) => result.url)
}

export async function createAndPoll(feature, values, onTick) {
  requireMcp()
  const created = await createTask(feature.path, { ...(feature.fixed || {}), ...values })
  if (!created.ok) return created
  for (let i = 0; i < 40; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    const current = await fetchTask(created.taskNo)
    const view = readTaskView(current)
    onTick?.(`任务 ${created.taskNo}，状态 ${view.status}`)
    if (view.status === 3) return { ok: true, images: view.images, video: view.video, raw: current }
    if (view.status === 5) return { ok: false, message: view.message || '生成失败', raw: current }
  }
  return { ok: false, message: `任务 ${created.taskNo} 仍在生成，可稍后用任务号再查` }
}
