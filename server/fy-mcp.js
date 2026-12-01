import https from 'node:https'

const FY_MCP_URL = 'https://fyaimcp.feiyingai.com/mcp'
const MAX_BODY = 20_000_000

function send(res, status, body, session) {
  res.statusCode = status
  if (session) res.setHeader('mcp-session-id', session)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body ?? {}))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function parseBody(text) {
  const raw = String(text || '').trim()
  if (!raw) return {}
  const events = raw.split(/\r?\n/).filter((line) => line.startsWith('data: ')).map((line) => line.slice(6))
  return JSON.parse(events.length ? events[events.length - 1] : raw)
}

function forward(raw, session) {
  return new Promise((resolve, reject) => {
    const target = new URL(FY_MCP_URL)
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'Content-Length': raw.length,
    }
    if (session) headers['mcp-session-id'] = session
    const req = https.request({
      hostname: target.hostname,
      path: target.pathname,
      method: 'POST',
      headers,
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => resolve({
        status: res.statusCode || 502,
        session: String(res.headers['mcp-session-id'] || ''),
        text: Buffer.concat(chunks).toString('utf8'),
      }))
    })
    req.on('error', reject)
    req.setTimeout(120000, () => req.destroy(new Error('timeout')))
    req.end(raw)
  })
}

export async function handleFyMcp(req, res) {
  if (req.method !== 'POST') {
    send(res, 405, { error: { message: '仅支持 POST' } })
    return
  }
  try {
    const raw = await readBody(req)
    const upstream = await forward(raw, req.headers['mcp-session-id'])
    let data = {}
    try {
      data = parseBody(upstream.text)
    } catch {
      send(res, 502, { error: { message: '飞影 MCP 返回无法解析' } }, upstream.session)
      return
    }
    const status = upstream.status === 202 || upstream.status === 204 ? 200 : upstream.status
    send(res, status || 200, data, upstream.session)
  } catch (error) {
    const message = error?.message === 'timeout' ? '飞影 MCP 超时' : '飞影 MCP 连不上'
    send(res, 502, { error: { message } })
  }
}
