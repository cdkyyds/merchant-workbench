/**
 * 配置、秘钥、操作日志统一走客户端主进程的磁盘数据目录。
 *
 * 客户端每次启动，本机服务是随机端口，页面 origin 每次都不同，
 * localStorage 等于换了一套，表现就是“关掉客户端，日志和秘钥全没了”。
 * 所以这里优先读写 preload 注入的 window.workbenchStore；
 * 只有浏览器里跑开发环境（没有客户端壳）时才退回 localStorage。
 */
const LOG_KEY = 'workbench.operation.logs.v1'

const bridge = (() => {
  try {
    return typeof window !== 'undefined' ? window.workbenchStore || null : null
  } catch {
    return null
  }
})()

const snapshot = (bridge && bridge.hydrate) || {}
const info = snapshot.info || {}
const cache = new Map(Object.entries(snapshot.state || {}).map(([key, value]) => [key, String(value)]))

/** 客户端壳里才有磁盘存储；浏览器开发模式没有 */
export const hasNativeStore = Boolean(bridge)
export const dataDir = String(info.dataDir || '')
export const retentionDays = Number(info.retentionDays) || 30
export const storageEncrypted = info.encrypted === true

export function readPersisted(key, fallback = '') {
  const name = String(key)
  if (cache.has(name)) return cache.get(name)
  if (hasNativeStore) return fallback
  try {
    return localStorage.getItem(name) ?? fallback
  } catch {
    return fallback
  }
}

export function writePersisted(key, value) {
  const name = String(key)
  const text = value == null ? '' : String(value)
  if (text) cache.set(name, text)
  else cache.delete(name)

  if (!hasNativeStore) {
    try {
      if (text) localStorage.setItem(name, text)
      else localStorage.removeItem(name)
    } catch {
      // 存储满时忽略
    }
    return Promise.resolve()
  }
  return call('write', name, text)
}

export function readPersistedLogs() {
  if (hasNativeStore) {
    try {
      const list = bridge.logs()
      if (Array.isArray(list)) return list
    } catch {
      // 走下面的兜底
    }
  }
  try {
    const list = JSON.parse(localStorage.getItem(LOG_KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function call(method, ...args) {
  if (!bridge) return Promise.resolve(null)
  try {
    return Promise.resolve(bridge[method](...args)).catch(() => null)
  } catch {
    return Promise.resolve(null)
  }
}

export const appendPersistedLog = (log) => call('appendLog', log)
export const updatePersistedLog = (id, patch) => call('updateLog', id, patch)
export const clearPersistedLogs = () => call('clearLogs')
export const openDataDir = () => call('openDir')
