import { readPersisted, writePersisted } from '@/store/persist.js'

const FY_KEY = 'workbench.fyToken'

export function readFyToken() {
  return readPersisted(FY_KEY, '')
}

export function saveFyToken(token) {
  const value = String(token || '').trim()
  return writePersisted(FY_KEY, value)
}

async function fyFetch(path, { method = 'GET', token, body } = {}) {
  const headers = { Token: token }
  let payload
  if (body) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
    payload = new URLSearchParams()
    Object.entries(body).forEach(([key, value]) => {
      if (value !== undefined && value !== null) payload.append(key, String(value))
    })
  }
  const response = await fetch(`/fy${path}`, { method, headers, body: payload })
  const data = await response.json().catch(() => ({}))
  if (!response.ok && !data.msg) {
    throw new Error(`飞影接口失败（${response.status}）`)
  }
  return data
}

export async function fyTokenWorks(token) {
  if (!token) return false
  try {
    const data = await checkFy(token)
    return data.code === 0 || data.success === true
  } catch {
    return false
  }
}

export async function pullFySession() {
  const response = await fetch('/fy-session')
  const data = await response.json().catch(() => ({}))
  return { ok: response.ok && data.ok === true, apiKey: data.apiKey || '' }
}

export async function checkFy(token) {
  return fyFetch('/member/info', { token })
}

export async function helpWrite(token, imageUrls) {
  return fyFetch('/ai/generateProductSellingPoint', {
    method: 'POST',
    token,
    body: { imageUrls, productName: '' },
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

export async function createTask(path, values, token) {
  const created = await fyFetch(path, { method: 'POST', token, body: values })
  const ok = created.code === 0 || created.success === true
  const taskNo = taskNoOf(created)
  if (!ok || !taskNo) return { ok: false, message: created.msg || '创建失败' }
  return { ok: true, taskNo }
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

function paramsOf(item) {
  const params = item?.Params ?? item?.params
  if (!params) return {}
  if (typeof params === 'string') return parseResult(params)
  return params
}

function isTaskCode(value, taskNo) {
  const text = String(value || '').trim()
  if (!text || text === taskNo) return true
  return /^TC\d+$/.test(text)
}

function titleOf(item, params, taskNo) {
  const product = String(params.ProductName || params.productName || '').trim()
  const name = String(item?.TaskName || '').trim()
  const desc = String(
    params.Prompt ?? params.prompt ?? params.UserInputRequirement ?? params.VocInfo ?? params.vocInfo ?? '',
  ).trim().replace(/\s+/g, ' ')
  if (product && !isTaskCode(product, taskNo)) return product
  if (name && !isTaskCode(name, taskNo)) return name
  if (desc) return desc.length > 42 ? `${desc.slice(0, 42)}…` : desc
  return TYPE_LABEL[Number(item?.TaskType)] || '生成记录'
}

export function mapHistoryTask(item) {
  const parsed = parseResult(item?.Result)
  const params = paramsOf(item)
  const status = Number(item?.Status)
  const output = outputOf(parsed)
  const taskNo = item?.TaskNo || item?.taskNo || ''
  return {
    taskNo,
    title: titleOf(item, params, taskNo),
    tag: TYPE_LABEL[Number(item?.TaskType)] || '',
    status: Number.isFinite(status) ? status : 1,
    images: output.images,
    video: output.video,
    message: status === 5 ? (item?.FailReason || '生成失败') : '',
  }
}

export async function listTasks(taskType, token) {
  const data = await fyFetch(`/task/taskList?page=1&size=20&taskType=${encodeURIComponent(taskType)}`, { token })
  const result = data.result || data.Result || {}
  const list = result.Datas || result.datas || []
  const ok = data.code === 0 || data.success === true
  return {
    ok,
    list: Array.isArray(list) ? list.map(mapHistoryTask).filter((item) => item.taskNo) : [],
    message: data.msg || '',
  }
}

export function readTaskView(payload) {
  const result = payload?.result || payload?.Result || payload || {}
  const parsed = parseResult(result.Result)
  const status = Number(result.Status)
  const output = outputOf(parsed)
  return {
    status: Number.isFinite(status) ? status : 1,
    images: output.images,
    video: output.video,
    message: status === 5 ? (result.FailReason || payload?.msg || '生成失败') : '',
  }
}

const POLL_MS = 10000

export function watchTask(taskNo, token, onUpdate) {
  let stopped = false
  const run = async () => {
    while (!stopped) {
      try {
        const current = await fyFetch(`/task/result?taskNo=${encodeURIComponent(taskNo)}&needParams=true`, { token })
        const view = readTaskView(current)
        onUpdate(view)
        if (view.status === 3 || view.status === 5) return
      } catch (error) {
        onUpdate({ status: 1, images: [], video: '', message: '' })
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    }
  }
  run()
  return () => { stopped = true }
}

export async function uploadMedia(file, token, kind = 'image') {
  const response = await fetch(`/fy-upload?kind=${encodeURIComponent(kind)}&name=${encodeURIComponent(file.name || 'file')}`, {
    method: 'POST',
    headers: {
      Token: token,
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.url) throw new Error(data.message || '上传失败')
  return data.url
}

export async function createAndPoll(feature, values, token, onTick) {
  const body = { ...(feature.fixed || {}), ...values }
  const created = await fyFetch(feature.path, { method: 'POST', token, body })
  const ok = created.code === 0 || created.success === true
  if (!ok) return { ok: false, message: created.msg || '创建失败', raw: created }
  const taskNo = taskNoOf(created)
  if (!taskNo) return { ok: false, message: '没有拿到任务号', raw: created }
  for (let i = 0; i < 40; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    const current = await fyFetch(`/task/result?taskNo=${encodeURIComponent(taskNo)}&needParams=true`, { token })
    const result = current.result || current.Result || {}
    const status = Number(result.Status)
    onTick?.(`任务 ${taskNo}，状态 ${status === 0 ? '未开始' : status === 1 ? '生成中' : status}`)
    if (status === 3) {
      const parsed = parseResult(result.Result)
      return {
        ok: true,
        images: parsed.ImageUrls || [],
        video: parsed.VideoUrl || '',
        raw: current,
      }
    }
    if (status === 5) {
      return { ok: false, message: result.FailReason || current.msg || '生成失败', raw: current }
    }
  }
  return { ok: false, message: `任务 ${taskNo} 仍在生成，可稍后用任务号再查`, raw: created }
}
