const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { waitForXfShop } = require('../server/xf-watch.cjs')

const RELAY_MCP = 'https://jingflowapi.zzbtool.com/zzbrelay/agent-relay/mcp'
const SAFE2_BASE = 'https://safe2.zzbtool.com'
const XF_DY_API = 'https://api-fuwu.zzbtool.com/xf/dy/dyApi'
const ZZB_PORTS = Array.from({ length: 21 }, (_, index) => 19322 + index)
const FY_SESSION_PORTS = [19422, 19423, 19424, 19425, 19426]
const MAX_BODY = 2_000_000

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
}

const HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
  'accept-encoding',
])

/** 复用仓库里给 Vite 用的两份 ESM 工具（本机小尊宝发现 / 飞影上传签名） */
let depsPromise = null

/**
 * 打包后 server/ 走 asarUnpack。动态 import 必须指向 app.asar.unpacked 下的真实文件。
 * 解压后的目录不在 app.asar 里，读不到根 package.json 的 "type": "module"，
 * 所以 server/package.json 自己声明为模块，否则会报 Cannot use import statement outside a module。
 */
function serverFile(name) {
  const file = path.join(__dirname, '..', 'server', name)
  const marker = `app.asar${path.sep}`
  return file.includes(marker) ? file.replace(marker, `app.asar.unpacked${path.sep}`) : file
}

function loadDeps() {
  if (!depsPromise) {
    const zzbUrl = pathToFileURL(serverFile('zzb-local.js')).href
    const fyUrl = pathToFileURL(serverFile('fy-upload.js')).href
    depsPromise = Promise.all([import(zzbUrl), import(fyUrl)]).then(([zzb, fy]) => ({
      readLocalMemberToken: zzb.readLocalMemberToken,
      readRelayCredential: zzb.readRelayCredential,
      readZzbInstallStatus: zzb.readZzbInstallStatus,
      openZzbClient: zzb.openZzbClient,
      handleFyUpload: fy.handleFyUpload,
    })).catch((error) => {
      depsPromise = null
      throw error
    })
  }
  return depsPromise
}

function mimeOf(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', '*')
  res.setHeader('Access-Control-Max-Age', '600')
}

function forwardHeaders(source) {
  const out = {}
  for (const [key, value] of Object.entries(source || {})) {
    if (value === undefined) continue
    if (HOP_HEADERS.has(key.toLowerCase())) continue
    out[key] = Array.isArray(value) ? value.join(', ') : String(value)
  }
  return out
}

function sendJson(res, status, body) {
  if (res.headersSent) return
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function sendBuffer(res, status, body, headers = {}) {
  if (res.headersSent) return
  res.statusCode = status
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value)
  res.end(body)
}

function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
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

/** 带超时的上游请求，失败返回 null */
async function upstream(url, { method = 'GET', headers = {}, body, timeout = 60000 } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const res = await fetch(url, { method, headers, body, signal: controller.signal, redirect: 'manual' })
    const buf = Buffer.from(await res.arrayBuffer())
    return { status: res.status, headers: res.headers, body: buf }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function httpJson(hostname, port, pathname, timeout = 800) {
  return new Promise((resolve) => {
    const req = http.get({ hostname, port, path: pathname, timeout }, (res) => {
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

let zzbPort = 0
let zzbPortAt = 0

async function findZzbPort() {
  if (zzbPort && Date.now() - zzbPortAt < 5000) return zzbPort
  for (const port of ZZB_PORTS) {
    const found = await httpJson('127.0.0.1', port, '/v1/health', 400)
    if (found.status === 200) {
      zzbPort = port
      zzbPortAt = Date.now()
      return port
    }
  }
  zzbPort = 0
  return 0
}

function proxyTo(res, result) {
  if (!result) {
    sendJson(res, 502, { ok: false, code: 'UPSTREAM_FAILED', message: '上游连不上' })
    return
  }
  sendBuffer(res, result.status, result.body, {
    'Content-Type': result.headers.get('content-type') || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
}

async function handleRelay(req, res) {
  const deps = await loadDeps()
  const credential = deps.readRelayCredential()
  const authorization = req.headers.authorization || credential.token
  if (!authorization) {
    sendJson(res, 401, { ok: false, code: 'UNAUTHORIZED', message: '缺少设备凭证' })
    return
  }
  const body = await readBody(req)
  const result = await upstream(RELAY_MCP, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body,
    timeout: 90000,
  })
  proxyTo(res, result)
}

async function handleZzbBridge(req, res) {
  const deps = await loadDeps()
  const port = await findZzbPort()
  if (!port) {
    sendJson(res, 503, {
      ok: false,
      code: 'ZZB_OFFLINE',
      message: '小尊宝没有开。请先打开并登录小尊宝客户端。',
    })
    return
  }
  const headers = forwardHeaders(req.headers)
  const member = deps.readLocalMemberToken()
  if (member) headers.authorization = member
  else if (!headers.authorization) delete headers.authorization

  const method = req.method || 'GET'
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req)
  const result = await upstream(`http://127.0.0.1:${port}${req.url}`, { method, headers, body, timeout: 60000 })
  proxyTo(res, result)
}

async function handleFySession(res) {
  for (const port of FY_SESSION_PORTS) {
    const found = await httpJson('127.0.0.1', port, '/v1/session', 400)
    if (found.status === 200 && found.data?.apiKey) {
      sendJson(res, 200, { ok: true, apiKey: found.data.apiKey })
      return
    }
    if (found.status === 401) {
      sendJson(res, 401, { ok: false, code: 'NOT_LOGGED_IN' })
      return
    }
  }
  sendJson(res, 503, { ok: false, code: 'FY_OFFLINE', message: '请先打开并登录飞影' })
}

async function handleXfWait(url, res) {
  const state = String(url.searchParams.get('state') || '')
  if (!/^wb\d+$/.test(state)) {
    sendJson(res, 400, { msg: '缺少本次授权标记' })
    return
  }
  const shop = await waitForXfShop(state)
  if (shop?.blocked) {
    sendJson(res, 409, { msg: shop.msg })
    return
  }
  if (!shop?.token) {
    sendJson(res, 504, { msg: '等待授权超时。请重新获取链接，登录后点确认。' })
    return
  }
  sendJson(res, 200, shop)
}

async function handleXfProxy(url, req, res) {
  const target = `${XF_DY_API}${url.pathname.slice('/xf-dy'.length)}${url.search}`
  const method = req.method || 'GET'
  const headers = forwardHeaders(req.headers)
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req)
  const result = await upstream(target, { method, headers, body, timeout: 120000 })
  proxyTo(res, result)
}

async function handleFyProxy(url, req, res) {
  const target = `${SAFE2_BASE}/fyApi${url.pathname.slice('/fy'.length)}${url.search}`
  const method = req.method || 'GET'
  const headers = forwardHeaders(req.headers)
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req)
  const result = await upstream(target, { method, headers, body, timeout: 120000 })
  proxyTo(res, result)
}

async function handleLlmChat(req, res) {
  const raw = await readBody(req)
  let data = {}
  try {
    data = JSON.parse(raw.toString('utf8') || '{}')
  } catch {
    sendJson(res, 400, { ok: false, message: '请求体不是合法 JSON' })
    return
  }
  const baseUrl = String(data.baseUrl || '').replace(/\/+$/, '')
  const apiKey = String(data.apiKey || '').trim()
  const model = String(data.model || '').trim()
  if (!/^https?:\/\//i.test(baseUrl) || !apiKey || !model) {
    sendJson(res, 400, { ok: false, message: 'baseUrl / apiKey / model 必填' })
    return
  }
  const payload = {
    model,
    messages: data.messages || [],
    stream: false,
    temperature: data.temperature ?? 0.3,
  }
  if (Array.isArray(data.tools) && data.tools.length) {
    payload.tools = data.tools
    payload.tool_choice = 'auto'
  }
  const result = await upstream(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(payload),
    timeout: 120000,
  })
  proxyTo(res, result)
}

function serveStatic(res, distDir, pathname) {
  const rel = decodeURIComponent(pathname).replace(/^[/\\]+/, '')
  const file = path.resolve(distDir, rel)
  if (!file.toLowerCase().startsWith(distDir.toLowerCase())) {
    sendJson(res, 403, { message: 'forbidden' })
    return
  }
  let target = file
  try {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) target = path.join(distDir, 'index.html')
    const body = fs.readFileSync(target)
    const ext = path.extname(target).toLowerCase()
    sendBuffer(res, 200, body, {
      'Content-Type': mimeOf(target),
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=31536000, immutable',
      'X-WB-Home': 'local',
    })
  } catch {
    sendJson(res, 404, { message: '页面还没构建，请先运行 yarn build' })
  }
}

function isDocumentPath(pathname) {
  return pathname === '/' || pathname === '/index.html' || !path.extname(pathname)
}

function pageFile(root, pathname) {
  if (!root) return ''
  let rel = pathname === '/' || pathname === '/index.html' ? 'index.html' : decodeURIComponent(pathname).replace(/^[/\\]+/, '')
  if (!rel || rel.includes('..') || rel.includes('\\') || rel.includes('\0')) return ''
  const base = path.resolve(root)
  const file = path.resolve(base, rel)
  const prefix = base.toLowerCase().endsWith(path.sep) ? base.toLowerCase() : `${base.toLowerCase()}${path.sep}`
  if (!file.toLowerCase().startsWith(prefix)) return ''
  try {
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file
  } catch {
    return ''
  }
  return ''
}

function readStampFile(file) {
  if (!file) return 0
  try {
    const stamp = Number(JSON.parse(fs.readFileSync(file, 'utf8'))?.t)
    return Number.isFinite(stamp) && stamp > 0 ? stamp : 0
  } catch {
    return 0
  }
}

function liveRoot(home) {
  return pageFile(home.cacheDir, '/index.html') ? home.cacheDir : home.distDir
}

function liveStamp(home) {
  return readStampFile(pageFile(liveRoot(home), '/timestamp.json'))
}

function pendingStamp(home) {
  if (!home.cacheDir) return 0
  if (!pageFile(path.join(home.cacheDir, 'incoming'), '/index.html')) return 0
  return readStampFile(path.join(home.cacheDir, 'incoming', 'ready.json'))
}

function writeAtomic(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, body)
  try {
    fs.renameSync(tmp, file)
  } catch {
    fs.copyFileSync(tmp, file)
    fs.rmSync(tmp, { force: true })
  }
}

function copyTree(fromDir, toDir) {
  if (!fs.existsSync(fromDir)) return
  fs.mkdirSync(toDir, { recursive: true })
  for (const name of fs.readdirSync(fromDir)) {
    const from = path.join(fromDir, name)
    const to = path.join(toDir, name)
    if (fs.statSync(from).isDirectory()) copyTree(from, to)
    else fs.copyFileSync(from, to)
  }
}

/** 新页面先放在 incoming，刷新文档时再换成正在使用的页面，避免半截更新 */
function promoteIncoming(home) {
  if (!home.cacheDir) return
  try {
    const ready = pendingStamp(home)
    if (!ready || ready <= liveStamp(home)) return
    const incoming = path.join(home.cacheDir, 'incoming')
    copyTree(path.join(incoming, 'assets'), path.join(home.cacheDir, 'assets'))
    writeAtomic(path.join(home.cacheDir, 'index.html'), fs.readFileSync(path.join(incoming, 'index.html')))
    writeAtomic(path.join(home.cacheDir, 'timestamp.json'), Buffer.from(`${JSON.stringify({ t: ready })}\n`))
    fs.rmSync(incoming, { recursive: true, force: true })
  } catch {
    // 换页失败就继续用当前页面
  }
}

function withPageStamp(body, stamp) {
  if (!stamp) return body
  const html = body.toString('utf8')
  const meta = `<meta name="wb-stamp" content="${stamp}" />`
  const next = /<meta\s+name="wb-stamp"[^>]*>/i.test(html)
    ? html.replace(/<meta\s+name="wb-stamp"[^>]*>/i, meta)
    : html.replace(/<head[^>]*>/i, (head) => `${head}\n    ${meta}`)
  return Buffer.from(next)
}

function sendPageFile(res, file, source, stamp) {
  try {
    let body = fs.readFileSync(file)
    const ext = path.extname(file).toLowerCase()
    if (ext === '.html') body = withPageStamp(body, stamp)
    const fresh = ext === '.html' || path.basename(file) === 'timestamp.json'
    sendBuffer(res, 200, body, {
      'Content-Type': mimeOf(file),
      'Cache-Control': fresh ? 'no-store' : 'public, max-age=31536000, immutable',
      'X-WB-Home': source,
    })
    return true
  } catch {
    return false
  }
}

function sendHtml(res, status, message) {
  const body = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>超级工作台</title><p style="font-family:Microsoft YaHei,sans-serif;padding:48px;color:#4e5969">${message}</p>`
  sendBuffer(res, status, Buffer.from(body), {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-WB-Home': 'local',
  })
}

function assetRel(pathname) {
  const rel = decodeURIComponent(pathname).replace(/^[/\\]+/, '')
  if (!/^assets\/[A-Za-z0-9._/-]+$/.test(rel)) return ''
  if (rel.includes('..')) return ''
  const ext = path.extname(rel).toLowerCase()
  if (!MIME[ext]) return ''
  return rel
}

function referencedAssets(text) {
  const found = []
  const seen = new Set()
  const re = /(?:["'`]|url\()(\/assets\/[A-Za-z0-9._-]{1,180})/g
  let match = re.exec(text)
  while (match) {
    const rel = match[1].slice(1)
    if (path.extname(rel) && MIME[path.extname(rel).toLowerCase()] && !seen.has(rel)) {
      seen.add(rel)
      found.push(rel)
    }
    match = re.exec(text)
  }
  return found
}

function runLocked(home, fn) {
  const prev = home.tail || Promise.resolve()
  const run = prev.then(() => fn())
  home.tail = run.then(() => {}, () => {})
  return run
}

async function fetchAsset(home, pathname) {
  const rel = assetRel(pathname)
  if (!rel || !home.remoteBase || !home.cacheDir) return ''
  const result = await upstream(new URL(rel, home.remoteBase).toString(), { timeout: 15000 })
  if (!result || result.status >= 400 || result.body.length > 20_000_000) return ''
  const file = path.join(home.cacheDir, rel)
  writeAtomic(file, result.body)
  return file
}

/**
 * 窗口先读安装包或上次缓存的页面。对象存储只在后台更新，失败时继续用当前页面。
 */
async function serveInstalledPage(res, home, pathname) {
  if (isDocumentPath(pathname)) await runLocked(home, () => promoteIncoming(home))
  if (pathname === '/timestamp.json') {
    const pending = pendingStamp(home)
    const live = liveStamp(home)
    if (pending > live) {
      sendBuffer(res, 200, Buffer.from(`${JSON.stringify({ t: pending })}\n`), {
        'Content-Type': MIME['.json'],
        'Cache-Control': 'no-store',
        'X-WB-Home': 'cache',
      })
      return
    }
  }
  const cached = pageFile(home.cacheDir, pathname)
  const bundled = pageFile(home.distDir, pathname)
  const file = cached || bundled
  if (file && sendPageFile(res, file, cached ? 'cache' : 'local', liveStamp(home))) return
  if (isDocumentPath(pathname)) {
    const homeFile = pageFile(home.cacheDir, '/') || pageFile(home.distDir, '/')
    const fromCache = Boolean(pageFile(home.cacheDir, '/'))
    if (homeFile && sendPageFile(res, homeFile, fromCache ? 'cache' : 'local', liveStamp(home))) return
    sendHtml(res, 503, '页面还没准备好，请稍后重新打开')
    return
  }
  const saved = await fetchAsset(home, pathname)
  if (saved && sendPageFile(res, saved, 'remote', 0)) return
  sendJson(res, 404, { message: '页面资源不存在' })
}

async function readRemoteStamp(remoteBase) {
  const result = await upstream(new URL('timestamp.json', remoteBase).toString(), { timeout: 10000 })
  if (!result || result.status >= 400) return 0
  try {
    const stamp = Number(JSON.parse(result.body.toString('utf8'))?.t)
    return Number.isFinite(stamp) && stamp > 0 ? stamp : 0
  } catch {
    return 0
  }
}

async function syncRemoteHome(home) {
  if (!home.remoteBase || !home.cacheDir) return
  if (home.syncing) return home.syncing
  home.syncing = syncRemoteHomeNow(home).finally(() => {
    home.syncing = null
  })
  return home.syncing
}

async function syncRemoteHomeNow(home) {
  const remoteStamp = await readRemoteStamp(home.remoteBase)
  const current = Math.max(liveStamp(home), pendingStamp(home))
  if (!remoteStamp || remoteStamp <= current) return
  const index = await upstream(new URL('index.html', home.remoteBase).toString(), { timeout: 20000 })
  if (!index || index.status >= 400 || index.body.length > 2_000_000) return
  const stage = path.join(home.cacheDir, `stage-${Date.now()}-${Math.random().toString(16).slice(2)}`)
  const pending = referencedAssets(index.body.toString('utf8'))
  const seen = new Set(pending)
  let failed = false
  let published = false
  try {
    while (pending.length && !failed) {
      const batch = pending.splice(0, 4)
      const more = []
      await Promise.all(batch.map(async (rel) => {
        const result = await upstream(new URL(rel, home.remoteBase).toString(), { timeout: 30000 })
        if (!result || result.status >= 400 || result.body.length > 20_000_000) {
          failed = true
          return
        }
        writeAtomic(path.join(stage, rel), result.body)
        const ext = path.extname(rel).toLowerCase()
        if (ext !== '.js' && ext !== '.css' && ext !== '.html') return
        more.push(...referencedAssets(result.body.toString('utf8')))
      }))
      for (const rel of more) {
        if (failed || seen.has(rel)) continue
        seen.add(rel)
        pending.push(rel)
      }
    }
    if (failed) return
    writeAtomic(path.join(stage, 'index.html'), index.body)
    writeAtomic(path.join(stage, 'ready.json'), Buffer.from(`${JSON.stringify({ t: remoteStamp })}\n`))
    await runLocked(home, () => {
      const incoming = path.join(home.cacheDir, 'incoming')
      const backup = `${incoming}-bak`
      fs.rmSync(backup, { recursive: true, force: true })
      if (fs.existsSync(incoming)) fs.renameSync(incoming, backup)
      try {
        fs.renameSync(stage, incoming)
        published = true
        fs.rmSync(backup, { recursive: true, force: true })
      } catch (error) {
        if (!fs.existsSync(incoming) && fs.existsSync(backup)) fs.renameSync(backup, incoming)
        throw error
      }
    })
  } finally {
    if (!published) fs.rmSync(stage, { recursive: true, force: true })
  }
}

function startLocalServer({ mode = 'local', remoteUrl = '', distDir, cacheDir = '', clientVersion = '', onCheckUpdate } = {}) {
  const remoteBase = (() => {
    try {
      return new URL('.', remoteUrl).toString()
    } catch {
      return ''
    }
  })()
  const home = {
    remoteBase: mode === 'remote' ? remoteBase : '',
    distDir,
    cacheDir: mode === 'remote' ? (cacheDir || path.join(os.tmpdir(), 'super-workbench-page-cache')) : '',
    syncing: null,
    timer: null,
  }

  const server = http.createServer((req, res) => {
    void (async () => {
      setCors(res)
      if (req.method === 'OPTIONS') {
        res.statusCode = 204
        res.end()
        return
      }
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      try {
        if (url.pathname === '/zzb-local/status' || url.pathname === '/zzb-local/open') {
          const deps = await loadDeps()
          if (url.pathname === '/zzb-local/open') {
            if (req.method !== 'POST') {
              sendJson(res, 405, { ok: false, message: '只接受 POST' })
              return
            }
            sendJson(res, 200, await deps.openZzbClient())
            return
          }
          const status = await deps.readZzbInstallStatus()
          sendJson(res, status.ready ? 200 : 503, status)
          return
        }
        if (url.pathname === '/client/version') {
          sendJson(res, 200, { ok: true, version: clientVersion, packaged: Boolean(onCheckUpdate) })
          return
        }
        if (url.pathname === '/client/update') {
          if (req.method !== 'POST') {
            sendJson(res, 405, { ok: false, message: '只接受 POST' })
            return
          }
          if (!onCheckUpdate) {
            sendJson(res, 200, { ok: true, packaged: false, status: 'dev', message: '当前是开发模式，安装包更新在客户端里检查' })
            return
          }
          sendJson(res, 200, await onCheckUpdate(true))
          return
        }
        if (url.pathname === '/zzb-relay/mcp' || url.pathname === '/zzb-mcp') {
          await handleRelay(req, res)
          return
        }
        if (url.pathname.startsWith('/zzb/')) {
          await handleZzbBridge(req, res)
          return
        }
        if (url.pathname === '/fy-session') {
          await handleFySession(res)
          return
        }
        if (url.pathname === '/fy-upload') {
          const deps = await loadDeps()
          await deps.handleFyUpload(req, res)
          return
        }
        if (url.pathname === '/xf-dy/wait') {
          await handleXfWait(url, res)
          return
        }
        if (url.pathname.startsWith('/xf-dy/')) {
          await handleXfProxy(url, req, res)
          return
        }
        if (url.pathname.startsWith('/fy/')) {
          await handleFyProxy(url, req, res)
          return
        }
        if (url.pathname === '/llm/chat') {
          await handleLlmChat(req, res)
          return
        }
        if (home.remoteBase) {
          await serveInstalledPage(res, home, url.pathname)
          return
        }
        serveStatic(res, distDir, url.pathname)
      } catch (error) {
        sendJson(res, 500, { ok: false, message: error instanceof Error ? error.message : '内部错误' })
      }
    })()
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      if (home.remoteBase) {
        void syncRemoteHome(home)
        home.timer = setInterval(() => {
          void syncRemoteHome(home)
        }, 60 * 1000)
        home.timer.unref?.()
      }
      resolve({
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => {
          if (home.timer) clearInterval(home.timer)
          server.close(() => done())
        }),
      })
    })
  })
}

module.exports = { startLocalServer }
