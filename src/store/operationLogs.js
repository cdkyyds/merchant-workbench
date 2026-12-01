import { computed, ref } from 'vue'
import { ACTION_LABELS, STATUS_LABELS } from '@/utils/operationMeta.js'
import {
  appendPersistedLog,
  clearPersistedLogs,
  hasNativeStore,
  readPersistedLogs,
  updatePersistedLog,
} from '@/store/persist.js'

const STORAGE_KEY = 'workbench.operation.logs.v1'
const MAX_LOGS = 500
/** 操作日志最多保留 30 天，和客户端数据目录的清理规则一致 */
const MAX_AGE = 30 * 24 * 60 * 60 * 1000

function normalize(list) {
  if (!Array.isArray(list)) return []
  const cutoff = Date.now() - MAX_AGE
  return list
    .filter((item) => item && Number.isFinite(Number(item.time)) && Number(item.time) >= cutoff)
    .slice(0, MAX_LOGS)
}

function readLogs() {
  return normalize(readPersistedLogs())
}

const logs = ref(readLogs())

export { logs }

function persistLegacy() {
  if (hasNativeStore) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs.value.slice(0, MAX_LOGS)))
  } catch {
    // 本地存储满时不影响主流程
  }
}

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function createLog(input = {}) {
  const now = Date.now()
  const log = {
    id: newId(),
    requestId: input.requestId || '',
    time: now,
    featureTitle: input.featureTitle || '其他操作',
    actionType: input.actionType || 'query',
    title: input.title || 'AI 操作',
    status: input.status || 'running',
    shopName: input.shopName || '',
    shopId: input.shopId || '',
    itemCount: 0,
    successCount: 0,
    failedCount: 0,
    unknownCount: 0,
    summary: '',
    items: [],
    tools: Array.isArray(input.tools) ? input.tools : [],
    error: '',
    taskId: '',
  }
  logs.value.unshift(log)
  if (logs.value.length > MAX_LOGS) logs.value = logs.value.slice(0, MAX_LOGS)
  if (hasNativeStore) appendPersistedLog(log)
  else persistLegacy()
  return log.id
}

export function updateLog(id, patch) {
  if (!id) return
  const index = logs.value.findIndex((item) => item.id === id)
  if (index < 0) return
  logs.value[index] = { ...logs.value[index], ...patch }
  if (hasNativeStore) updatePersistedLog(id, patch)
  else persistLegacy()
}

export function clearLogs() {
  logs.value = []
  if (hasNativeStore) clearPersistedLogs()
  else persistLegacy()
}

export function useOperationLogs() {
  const stats = computed(() => {
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const today = logs.value.filter((item) => item.time >= todayStart.getTime())
    const countBy = (status) => today.filter((item) => item.status === status).length
    return {
      todayCount: today.length,
      successCount: countBy('success'),
      problemCount: countBy('partial') + countBy('failed'),
      itemCount: today
        .filter((item) => ['update', 'create', 'delete'].includes(item.actionType))
        .reduce((sum, item) => sum + Number(item.itemCount || 0), 0),
    }
  })

  return { logs, stats, createLog, updateLog, clearLogs }
}

export function statusLabel(status) {
  return STATUS_LABELS[status] || '未知'
}

export function actionLabel(action) {
  return ACTION_LABELS[action] || '操作'
}
