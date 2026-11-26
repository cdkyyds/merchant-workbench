import { reactive } from 'vue'
import { readPersisted, writePersisted } from '@/store/persist.js'

const STORAGE_KEY = 'workbench.ai.config'

const DEFAULTS = {
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.3,
}

function loadConfig() {
  try {
    return { ...DEFAULTS, ...(JSON.parse(readPersisted(STORAGE_KEY, '') || '{}') || {}) }
  } catch {
    return { ...DEFAULTS }
  }
}

/** 全局共用的一份模型配置；保存后写进客户端数据目录，关客户端不丢 */
export const aiConfig = reactive(loadConfig())

export function saveAiConfig(patch = {}) {
  Object.assign(aiConfig, patch)
  return writePersisted(STORAGE_KEY, JSON.stringify({ ...aiConfig }))
}

export function isAiConfigured() {
  return Boolean(aiConfig.baseUrl && aiConfig.apiKey && aiConfig.model)
}

/** config：Key 失效/模型名不对，要用户重填；network：地址连不上或超时 */
function errorKind(status, message) {
  const text = String(message || '')
  if (status === 401 || status === 403) return 'config'
  if (/api[\s_-]?key|token|鉴权|密钥|unauthorized|模型.*(不存在|无权限|not found)/i.test(text)) return 'config'
  if (/连不上|连接失败|超时|timeout|econnrefused|enotfound|network/i.test(text)) return 'network'
  return 'other'
}

function notify(kind, message) {
  try {
    window.dispatchEvent(new CustomEvent('workbench:ai-config-error', { detail: { kind, message } }))
  } catch {
    // 不在浏览器环境时忽略
  }
}

/**
 * 所有模型请求都走这里：
 * 失败时区分配置问题和网络问题，通知 App.vue 弹窗引导去 /model 重填。
 * silent 用于模型页“测试连接”，只显示页面内提示，不再弹跳转窗。
 */
export async function requestAiChat({ messages, tools, temperature = 0.3, silent = false } = {}) {
  const fail = (message, status = 0) => {
    const kind = errorKind(status, message)
    if (!silent && kind !== 'other') notify(kind, message)
    const error = new Error(message)
    error.kind = kind
    return error
  }

  if (!isAiConfigured()) throw fail('还没有配置模型：Base URL、API Key、模型名都要填')

  let response
  try {
    response = await fetch('/llm/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: aiConfig.baseUrl,
        apiKey: aiConfig.apiKey,
        model: aiConfig.model,
        temperature: Number(temperature) || 0.3,
        messages: messages || [],
        ...(Array.isArray(tools) && tools.length ? { tools } : {}),
      }),
    })
  } catch (error) {
    throw fail(`模型接口连不上：${error?.message || '网络错误'}`)
  }

  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.error) {
    throw fail(data.error?.message || data.message || `模型请求失败（${response.status}）`, response.status)
  }
  return data
}

export async function testAiConnection() {
  const data = await requestAiChat({
    messages: [{ role: 'user', content: '回复两个字：可用' }],
    temperature: Number(aiConfig.temperature) || 0.3,
    silent: true,
  })
  return data.choices?.[0]?.message?.content || '连接成功'
}
