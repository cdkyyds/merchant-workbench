import { pageTitleFromHash } from '@/navigation/chrome.js'
import { ACTION_LABELS } from '@/utils/operationMeta.js'
import { createLog, logs, updateLog } from '@/store/operationLogs.js'

/** 同一个页面上的相同操作，短时间内只留一条，避免刷新页面刷出一屏重复记录 */
const MERGE_WINDOW_MS = 8000

let suppressed = 0

/** AI 助手自己会写更详细的日志，执行期间抑制这一层，避免一次操作两条记录 */
export async function withSuppressedActionLog(run) {
  suppressed += 1
  try {
    return await run()
  } finally {
    suppressed -= 1
  }
}

function currentFeatureTitle() {
  try {
    return pageTitleFromHash(window.location.hash) || '工作台'
  } catch {
    return '工作台'
  }
}

function countOf(result) {
  if (!result || typeof result !== 'object') return 0
  const candidates = [
    result.list, result.data, result.rows, result.items,
    result.result?.Datas, result.result?.datas, result.result?.list,
  ]
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate.length
  }
  return 0
}

function summarize(result) {
  if (!result || typeof result !== 'object') return '已完成'
  const count = countOf(result)
  if (count) return `${count} 条`
  if (result.message) return String(result.message)
  if (result.msg) return String(result.msg)
  if (result.taskNo) return `任务 ${result.taskNo}`
  return '已完成'
}

function findRecent(featureTitle, title) {
  const top = logs.value[0]
  if (!top) return null
  if (top.featureTitle !== featureTitle || top.title !== title) return null
  if (Date.now() - Number(top.time) > MERGE_WINDOW_MS) return null
  return top
}

/**
 * 人工操作统一记账：一次操作 = 一条日志，running → success/failed。
 * 覆盖飞影生成/上传/帮写、至尊宝工具调用、接入保存等。
 */
export async function loggedAction({ title, actionType = 'query', featureTitle, tool }, run) {
  if (suppressed > 0) return run()
  const feature = featureTitle || currentFeatureTitle()
  const label = title || ACTION_LABELS[actionType] || '操作'
  const merged = findRecent(feature, label)
  const logId = merged
    ? merged.id
    : createLog({ featureTitle: feature, actionType, title: label, status: 'running', tools: tool ? [tool] : [] })
  try {
    const result = await run()
    const failed = Boolean(result && result.ok === false)
    const tools = tool
      ? Array.from(new Set([...(merged?.tools || []), tool]))
      : undefined
    updateLog(logId, failed
      ? { time: Date.now(), status: 'failed', error: result.message || '执行失败', summary: result.message || '', ...(tools ? { tools } : {}) }
      : { time: Date.now(), status: 'success', summary: summarize(result), taskId: result?.taskNo || '', ...(tools ? { tools } : {}) })
    return result
  } catch (error) {
    updateLog(logId, { time: Date.now(), status: 'failed', error: error.message || '执行失败', summary: error.message || '' })
    throw error
  }
}

/** 已经自己判断成败的操作（例如接入保存），直接记一条终态日志 */
export function logOutcome({ title, actionType = 'update', featureTitle }, ok, message) {
  if (suppressed > 0) return
  const id = createLog({
    featureTitle: featureTitle || currentFeatureTitle(),
    actionType,
    title: title || '操作',
    status: 'running',
  })
  updateLog(id, ok
    ? { status: 'success', summary: message || '已完成' }
    : { status: 'failed', error: message || '执行失败', summary: message || '' })
}
