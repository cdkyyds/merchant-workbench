let sessionId = ''
let opening = null
let loggedIn = false

async function post(payload) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  }
  if (sessionId) headers['mcp-session-id'] = sessionId
  const response = await fetch('/mcp/feiying', { method: 'POST', headers, body: JSON.stringify(payload) })
  const next = response.headers.get('mcp-session-id')
  if (next) sessionId = next
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.error) {
    throw new Error(data.error?.message || data.message || '飞影 MCP 连不上')
  }
  return data
}

async function openSession() {
  loggedIn = false
  await post({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'super-workbench', version: '0.1.5' },
    },
  })
  try {
    await post({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} })
  } catch {
    // 通知可以没有结果
  }
}

async function ensureFyMcp() {
  if (sessionId) return
  if (!opening) {
    opening = openSession().catch((error) => {
      sessionId = ''
      opening = null
      throw error
    })
  }
  await opening
}

export async function callFyTool(name, args) {
  await ensureFyMcp()
  const data = await post({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: args || {} },
  })
  const result = data.result || {}
  const text = (result.content || []).map((item) => item.text).filter(Boolean).join('\n')
  if (result.isError) throw new Error(text || '飞影 MCP 调用失败')
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { text }
  }
}

/** 当前 MCP 会话是否已用 ApiKey 登录过（会话级，刷新后要重新登录一次） */
export function fyMcpLoggedIn() {
  return loggedIn
}

export function markFyMcpLogin(value) {
  loggedIn = Boolean(value)
}
