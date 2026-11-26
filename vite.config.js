import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fyUpload } from './server/fy-upload.js'
import { createRequire } from 'node:module'
import { openZzbClient, readLocalMemberToken, readRelayCredential, readZzbInstallStatus } from './server/zzb-local.js'

const require = createRequire(import.meta.url)
const { waitForXfShop } = require('./server/xf-watch.cjs')

const ZZB_PORTS = Array.from({ length: 21 }, (_, index) => 19322 + index)
let cachedPort = 0
let cachedAt = 0

function probePort(port) {
  return new Promise((resolve) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: '/v1/health', timeout: 400 }, (res) => {
      res.resume()
      resolve(res.statusCode === 200)
    })
    req.on('error', () => resolve(false))
    req.on('timeout', () => {
      req.destroy()
      resolve(false)
    })
  })
}

async function findZzbPort() {
  if (cachedPort && Date.now() - cachedAt < 5000) return cachedPort
  for (const port of ZZB_PORTS) {
    if (await probePort(port)) {
      cachedPort = port
      cachedAt = Date.now()
      return port
    }
  }
  cachedPort = 0
  return 0
}

const FY_SESSION_PORTS = [19422, 19423, 19424, 19425, 19426]

function readJson(port, path) {
  return new Promise((resolve) => {
    const req = http.get({ hostname: '127.0.0.1', port, path, timeout: 400 }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode || 0, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) })
        } catch {
          resolve({ status: res.statusCode || 0, data: {} })
        }
      })
    })
    req.on('error', () => resolve({ status: 0, data: {} }))
    req.on('timeout', () => {
      req.destroy()
      resolve({ status: 0, data: {} })
    })
  })
}

function xfDyProxy() {
  const target = new URL('https://api-fuwu.zzbtool.com/xf/dy/dyApi')
  return {
    name: 'xf-dy-proxy',
    configureServer(server) {
      server.middlewares.use('/xf-dy/wait', async (req, res) => {
        const state = new URL(req.url || '/', 'http://127.0.0.1').searchParams.get('state') || ''
        if (!/^wb\d+$/.test(state)) {
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ msg: '缺少本次授权标记' }))
          return
        }
        const shop = await waitForXfShop(state)
        if (shop?.blocked) {
          res.statusCode = 409
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ msg: shop.msg }))
          return
        }
        if (!shop?.token) {
          res.statusCode = 504
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ msg: '等待授权超时。请重新获取链接，登录后点确认。' }))
          return
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify(shop))
      })
      server.middlewares.use('/xf-dy', (req, res) => {
        const incoming = new URL(req.url || '/', 'http://127.0.0.1')
        const chunks = []
        req.on('data', (chunk) => chunks.push(chunk))
        req.on('end', () => {
          const body = Buffer.concat(chunks)
          const headers = { Accept: 'application/json' }
          if (req.headers.token) headers.token = req.headers.token
          if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type']
          if (body.length) headers['Content-Length'] = Buffer.byteLength(body)
          const proxyReq = https.request({
            hostname: target.hostname,
            path: `${target.pathname}${incoming.pathname}${incoming.search}`,
            method: req.method,
            headers,
          }, (proxyRes) => {
            const out = []
            proxyRes.on('data', (chunk) => out.push(chunk))
            proxyRes.on('end', () => {
              res.statusCode = proxyRes.statusCode || 502
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(Buffer.concat(out))
            })
          })
          proxyReq.on('error', () => {
            if (!res.headersSent) {
              res.statusCode = 502
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ success: false, msg: '晓风接口连不上' }))
            }
          })
          proxyReq.end(body)
        })
      })
    },
  }
}

function fySessionProxy() {
  return {
    name: 'fy-session-proxy',
    configureServer(server) {
      server.middlewares.use('/fy-session', async (_req, res) => {
        for (const port of FY_SESSION_PORTS) {
          const found = await readJson(port, '/v1/session')
          if (found.status === 200 && found.data?.apiKey) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: true, apiKey: found.data.apiKey }))
            return
          }
          if (found.status === 401) {
            res.statusCode = 401
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: false, code: 'NOT_LOGGED_IN' }))
            return
          }
        }
        res.statusCode = 503
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ ok: false, code: 'FY_OFFLINE', message: '请先打开并登录飞影' }))
      })
    },
  }
}

function zzbRelayProxy() {
  const target = new URL('https://jingflowapi.zzbtool.com/zzbrelay/agent-relay/mcp')
  return {
    name: 'zzb-relay-proxy',
    configureServer(server) {
      server.middlewares.use('/zzb-relay', (req, res) => {
        const chunks = []
        req.on('data', (chunk) => chunks.push(chunk))
        req.on('end', () => {
          const authorization = req.headers.authorization || readRelayCredential().token
          if (!authorization) {
            res.statusCode = 401
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: false, code: 'UNAUTHORIZED', message: '缺少设备凭证' }))
            return
          }
          const body = Buffer.concat(chunks)
          const proxyReq = https.request({
            hostname: target.hostname,
            path: `${target.pathname}${target.search}`,
            method: 'POST',
            headers: {
              Authorization: authorization,
              'Content-Type': 'application/json',
              Accept: 'application/json, text/event-stream',
              'Content-Length': body.length,
            },
          }, (proxyRes) => {
            const out = []
            proxyRes.on('data', (chunk) => out.push(chunk))
            proxyRes.on('end', () => {
              res.statusCode = proxyRes.statusCode || 502
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(Buffer.concat(out))
            })
          })
          proxyReq.on('error', () => {
            if (!res.headersSent) {
              res.statusCode = 503
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ ok: false, code: 'ZZB_OFFLINE', message: '远程中继连不上' }))
            }
          })
          proxyReq.end(body)
        })
      })
    },
  }
}

function clientUpdate() {
  return {
    name: 'client-update',
    configureServer(server) {
      server.middlewares.use('/client', (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({
          ok: true,
          packaged: false,
          status: 'dev',
          message: '当前是开发模式，安装包更新在客户端里检查',
        }))
      })
    },
  }
}

function zzbLocalSession() {
  return {
    name: 'zzb-local-session',
    configureServer(server) {
      server.middlewares.use('/zzb-local', async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost')
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (req.method === 'POST' && url.pathname === '/open') {
          res.end(JSON.stringify(await openZzbClient()))
          return
        }
        const status = await readZzbInstallStatus()
        res.statusCode = status.ready ? 200 : 503
        res.end(JSON.stringify(status))
      })
    },
  }
}

function zzbProxy() {
  return {
    name: 'zzb-local-proxy',
    configureServer(server) {
      server.middlewares.use('/zzb', async (req, res) => {
        const port = await findZzbPort()
        if (!port) {
          res.statusCode = 503
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({
            ok: false,
            code: 'ZZB_OFFLINE',
            message: '小尊宝没有开。请先打开并登录小尊宝客户端。',
          }))
          return
        }
        const headers = { ...req.headers, host: `127.0.0.1:${port}` }
        delete headers['accept-encoding']
        const member = readLocalMemberToken()
        const incoming = String(headers.authorization || '')
        if (member) headers.authorization = member
        else if (!incoming || incoming.startsWith('zzb_') || incoming === 'local' || incoming === 'server') delete headers.authorization
        const proxyReq = http.request({
          hostname: '127.0.0.1',
          port,
          path: req.url,
          method: req.method,
          headers,
        }, (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 502, proxyRes.headers)
          proxyRes.pipe(res)
        })
        proxyReq.on('error', () => {
          cachedPort = 0
          if (!res.headersSent) {
            res.statusCode = 503
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify({ ok: false, code: 'ZZB_OFFLINE', message: '小尊宝连接中断。请确认客户端已登录。' }))
          }
        })
        req.pipe(proxyReq)
      })
    },
  }
}

function alsoPreview(plugin) {
  plugin.configurePreviewServer = plugin.configureServer
  return plugin
}

const AI_MAX_BODY = 2_000_000
const ZZB_MCP_ENDPOINT = new URL('https://jingflowapi.zzbtool.com/zzbrelay/agent-relay/mcp')

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > AI_MAX_BODY) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch {
        reject(new Error('invalid json'))
      }
    })
    req.on('error', reject)
  })
}

async function handleLlmChat(req, res) {
  const body = await readJsonBody(req)
  const baseUrl = String(body.baseUrl || '').replace(/\/+$/, '')
  const apiKey = String(body.apiKey || '').trim()
  const model = String(body.model || '').trim()
  if (!/^https?:\/\//i.test(baseUrl) || !apiKey || !model) {
    sendJson(res, 400, { ok: false, message: 'baseUrl / apiKey / model 必填' })
    return
  }
  const target = new URL(`${baseUrl}/chat/completions`)
  const payload = {
    model,
    messages: body.messages || [],
    stream: false,
    temperature: body.temperature ?? 0.3,
  }
  if (Array.isArray(body.tools) && body.tools.length) {
    payload.tools = body.tools
    payload.tool_choice = 'auto'
  }
  const lib = target.protocol === 'https:' ? https : http
  const upstream = lib.request({
    hostname: target.hostname,
    port: target.port || undefined,
    path: `${target.pathname}${target.search}`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
  }, (upstreamRes) => {
    const chunks = []
    let size = 0
    upstreamRes.on('data', (chunk) => {
      size += chunk.length
      if (size > AI_MAX_BODY) {
        upstreamRes.destroy()
        return
      }
      chunks.push(chunk)
    })
    upstreamRes.on('end', () => {
      res.statusCode = upstreamRes.statusCode || 502
      res.setHeader('Content-Type', upstreamRes.headers['content-type'] || 'application/json; charset=utf-8')
      res.end(Buffer.concat(chunks))
    })
  })
  upstream.on('error', (error) => sendJson(res, 502, { ok: false, message: `模型接口连接失败：${error.message}` }))
  upstream.setTimeout(120000, () => {
    upstream.destroy()
    sendJson(res, 504, { ok: false, message: '模型接口超时' })
  })
  upstream.end(JSON.stringify(payload))
}

async function handleZzbMcp(req, res) {
  const credential = readRelayCredential()
  if (!credential.token) {
    sendJson(res, 503, { ok: false, message: '小尊宝未配置远程中继凭证' })
    return
  }
  const raw = await new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > AI_MAX_BODY) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
  const upstream = https.request({
    hostname: ZZB_MCP_ENDPOINT.hostname,
    path: `${ZZB_MCP_ENDPOINT.pathname}${ZZB_MCP_ENDPOINT.search}`,
    method: 'POST',
    headers: {
      Authorization: credential.token,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'Content-Length': raw.length,
    },
  }, (upstreamRes) => {
    res.statusCode = upstreamRes.statusCode || 502
    res.setHeader('Content-Type', upstreamRes.headers['content-type'] || 'application/json; charset=utf-8')
    upstreamRes.pipe(res)
  })
  upstream.on('error', (error) => sendJson(res, 502, { ok: false, message: `小尊宝 MCP 连接失败：${error.message}` }))
  upstream.setTimeout(90000, () => {
    upstream.destroy()
    sendJson(res, 504, { ok: false, message: '小尊宝 MCP 超时' })
  })
  upstream.end(raw)
}

function aiProxy() {
  return {
    name: 'ai-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        if (url.pathname !== '/llm/chat' && url.pathname !== '/zzb-mcp') {
          next()
          return
        }
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, message: '仅支持 POST' })
          return
        }
        try {
          if (url.pathname === '/llm/chat') await handleLlmChat(req, res)
          else await handleZzbMcp(req, res)
        } catch (error) {
          sendJson(res, 500, { ok: false, message: error?.message || '代理失败' })
        }
      })
    },
  }
}

const devServerFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '.dev-server.json')

/** 把实际监听端口写下来，electron:dev 不用猜 5190 有没有被占用 */
function writePageTimestamp() {
  return {
    name: 'page-timestamp',
    apply: 'build',
    closeBundle() {
      const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist', 'timestamp.json')
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, `${JSON.stringify({ t: Date.now() })}\n`)
    },
  }
}

function rememberDevServer() {
  return {
    name: 'remember-dev-server',
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const address = server.httpServer.address()
        const port = address && typeof address === 'object' ? address.port : 5190
        fs.writeFileSync(devServerFile, JSON.stringify({ url: `http://127.0.0.1:${port}` }))
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), writePageTimestamp(), rememberDevServer(), alsoPreview(zzbProxy()), alsoPreview(zzbRelayProxy()), alsoPreview(zzbLocalSession()), alsoPreview(clientUpdate()), alsoPreview(aiProxy()), alsoPreview(xfDyProxy()), fySessionProxy(), fyUpload()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5190,
    watch: {
      ignored: ['**/release/**', '**/dist/**'],
    },
    proxy: {
      '/fy': {
        target: 'https://safe2.zzbtool.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/fy/, '/fyApi'),
      },
    },
  },
})
