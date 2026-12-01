import { readPersisted, writePersisted } from '@/store/persist.js'
import { loggedAction } from '@/store/actionLog.js'
import { metaForTool } from '@/utils/operationMeta.js'

const ZZB_KEY = 'workbench.zzbToken'
const RELAY_TOKEN_KEY = 'workbench.zzbRelayToken'
const RELAY_URL_KEY = 'workbench.zzbRelayUrl'
const DEFAULT_RELAY_URL = 'https://jingflowapi.zzbtool.com/zzbrelay/agent-relay/mcp'

let relayRpcId = 1
let serverRelay = false

export function zzbUsesLocal() {
  return import.meta.env.VITE_ZZB_MODE !== 'remote'
}

export function noteZzbRelayAvailable(on) {
  serverRelay = Boolean(on)
}

export function zzbUsesServerRelay() {
  return serverRelay
}

export function readZzbToken() {
  return readPersisted(ZZB_KEY, '')
}

export function saveZzbToken(token) {
  const value = String(token || '').trim()
  return writePersisted(ZZB_KEY, value)
}

export function readZzbRelay() {
  return {
    token: String(readPersisted(RELAY_TOKEN_KEY, '')).trim(),
    url: String(readPersisted(RELAY_URL_KEY, DEFAULT_RELAY_URL)).trim() || DEFAULT_RELAY_URL,
  }
}

export function saveZzbRelay(token, url) {
  const value = String(token || '').trim()
  const nextUrl = String(url || '').trim()
  void writePersisted(RELAY_TOKEN_KEY, value)
  void writePersisted(RELAY_URL_KEY, nextUrl)
}

export function parseZzbRelayInput(text) {
  const raw = String(text || '').trim()
  if (!raw) return { token: '', url: '' }
  if (raw.startsWith('zzb_')) return { token: raw, url: DEFAULT_RELAY_URL }
  try {
    const data = JSON.parse(raw)
    const entry = data['zzb-desktop-agent'] || data
    const token = String(entry?.headers?.Authorization || entry?.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim()
    const url = String(entry?.url || DEFAULT_RELAY_URL).trim()
    if (!token) return { error: '这段配置里没有设备凭证。' }
    return { token, url }
  } catch {
    return { error: '这段配置认不出来。请粘贴「AI 接入」里复制的整段，或只粘贴 zzb_ 开头的设备凭证。' }
  }
}

async function postRelay(token, method, params) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  }
  if (token) headers.Authorization = token
  const response = await fetch('/zzb-relay/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: relayRpcId++, method, params: params || {} }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    return { ok: false, code: data.code || 'ZZB_OFFLINE', message: data.message || '远程中继连不上。请确认至尊宝已登录，并且「允许远程 AI 调用」开着。' }
  }
  if (data.error) {
    return { ok: false, code: 'RELAY_ERROR', message: data.error.message || '远程调用失败' }
  }
  return data
}

function unwrapRelayTool(data) {
  const text = data?.result?.content?.[0]?.text
  if (typeof text === 'string') {
    try {
      return JSON.parse(text)
    } catch {
      return { ok: false, message: text }
    }
  }
  if (data?.result?.isError) return { ok: false, message: '远程调用失败' }
  return { ok: false, message: '远程没有返回结果' }
}

export async function zzbRelayReady() {
  const relay = readZzbRelay()
  if (!relay.token) return { configured: false, online: false, ready: false }
  const rpc = await postRelay(relay.token, 'tools/call', { name: 'get_app_status', arguments: {} })
  if (rpc.ok === false) return { configured: true, online: false, ready: false, message: rpc.message }
  const data = unwrapRelayTool(rpc)
  if (data.ok !== true) {
    return { configured: true, online: false, ready: false, message: data.message || '远程调用失败' }
  }
  const loggedIn = Boolean(data.data?.loggedIn)
  return {
    configured: true,
    online: true,
    ready: loggedIn,
    message: loggedIn ? '' : '至尊宝远程已通，但客户端还没登录。',
  }
}

export async function pullZzbLocal() {
  const response = await fetch('/zzb-local/status')
  const data = await response.json().catch(() => ({}))
  return {
    hasCredential: data.hasCredential === true,
    enabled: data.enabled === true,
    running: data.running === true,
    loggedIn: data.loggedIn === true,
    ready: data.ready === true,
    exePath: data.exePath || '',
    mcpUrl: data.mcpUrl || '',
    mcpPort: data.mcpPort || 0,
    message: data.message || '',
  }
}

export async function openZzbApp() {
  const response = await fetch('/zzb-local/open', { method: 'POST' })
  const data = await response.json().catch(() => ({}))
  return { ok: data.ok === true, message: data.message || '' }
}

export async function pullZzbSession() {
  const response = await fetch('/zzb/v1/session')
  const data = await response.json().catch(() => ({}))
  return { ok: response.ok && data.ok === true, token: data.token || '' }
}

export async function zzbHealth() {
  const response = await fetch('/zzb/v1/health')
  const data = await response.json().catch(() => ({}))
  return { online: response.ok && data.ok === true, data }
}

export function callZzbTool(name, args, token) {
  const meta = metaForTool(name)
  return loggedAction({ actionType: meta.action, tool: name }, () => callZzbToolNow(name, args, token))
}

async function callZzbToolNow(name, args, token) {
  const saved = readZzbRelay().token
  if (!zzbUsesLocal() && (serverRelay || saved)) {
    const rpc = await postRelay(serverRelay ? '' : saved, 'tools/call', { name, arguments: args || {} })
    if (rpc.ok === false) return rpc
    return unwrapRelayTool(rpc)
  }
  const response = await fetch(`/zzb/v1/tools/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: {
      Authorization: token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args || {}),
  })
  const data = await response.json().catch(() => ({}))
  if (response.status === 503 && data.code === 'ZZB_OFFLINE') {
    return { ok: false, code: 'ZZB_OFFLINE', message: data.message }
  }
  if (response.status === 401) {
    return { ok: false, code: data.code || 'UNAUTHORIZED', message: data.message || '会员 Token 不正确，或至尊宝还没登录' }
  }
  return data
}
