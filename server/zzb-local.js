import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'

const RELAY_MCP = new URL('https://jingflowapi.zzbtool.com/zzbrelay/agent-relay/mcp')
const PROCESS_NAMES = ['小尊宝客户端', '至尊宝客户端']

function prefFiles() {
  const appData = process.env.APPDATA || ''
  return [
    path.join(appData, 'zzb-tool-app', 'agent-relay-prefs.json'),
    path.join(appData, '小尊宝客户端', 'agent-relay-prefs.json'),
  ]
}

function exeCandidates() {
  const local = process.env.LOCALAPPDATA || ''
  return [
    'C:\\Program Files\\zzb-tool-app\\小尊宝客户端.exe',
    'C:\\Program Files\\zzb-tool-app\\至尊宝客户端.exe',
    'C:\\Program Files\\小尊宝客户端\\小尊宝客户端.exe',
    'C:\\Program Files\\至尊宝客户端\\至尊宝客户端.exe',
    path.join(local, 'Programs', 'zzb-tool-app', '小尊宝客户端.exe'),
    path.join(local, 'Programs', 'zzb-tool-app', '至尊宝客户端.exe'),
    path.join(local, 'Programs', '小尊宝客户端', '小尊宝客户端.exe'),
    path.join(local, 'Programs', '至尊宝客户端', '至尊宝客户端.exe'),
  ]
}

export function readLocalMemberToken() {
  const appData = process.env.APPDATA || ''
  const dir = path.join(appData, 'zzb-tool-app', 'Partitions', 'myappzzbtool', 'Local Storage', 'leveldb')
  let names = []
  try {
    names = fs.readdirSync(dir).filter((name) => /\.(log|ldb)$/i.test(name))
  } catch {
    return ''
  }
  const files = names
    .map((name) => {
      const file = path.join(dir, name)
      return { file, mtime: fs.statSync(file).mtimeMs }
    })
    .sort((a, b) => b.mtime - a.mtime)
  for (const item of files) {
    const text = fs.readFileSync(item.file).toString('latin1').replace(/\u0000/g, '')
    const matches = [...text.matchAll(/user-store-state[\s\S]{0,200}"Token"\s*:\s*"([^"]+)"/g)]
    const token = String(matches.at(-1)?.[1] || '').replace(/^Bearer\s+/i, '').trim()
    if (token) return token
  }
  return ''
}

export function readRelayCredential() {
  for (const file of prefFiles()) {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'))
      const token = String(data['agentRelay.agentToken'] || '').trim()
      if (!token.startsWith('zzb_')) continue
      return { token, enabled: data['agentRelay.enabled'] !== false, found: true }
    } catch {
      // 这台机器没有这份配置时继续找下一处
    }
  }
  return { token: '', enabled: false, found: false }
}

const RECORD_FILE = path.join(process.env.APPDATA || os.tmpdir(), 'super-workbench', 'zzb-client.json')
const MCP_PORTS = Array.from({ length: 21 }, (_, index) => 19322 + index)

function readRecord() {
  try {
    return JSON.parse(fs.readFileSync(RECORD_FILE, 'utf8'))
  } catch {
    return {}
  }
}

function writeRecord(patch) {
  const next = { ...readRecord(), ...patch }
  fs.mkdirSync(path.dirname(RECORD_FILE), { recursive: true })
  fs.writeFileSync(RECORD_FILE, JSON.stringify(next, null, 2), 'utf8')
  return next
}

function cleanExe(value) {
  let text = String(value || '').trim().replace(/^"/, '')
  text = text.replace(/,\d+$/, '').replace(/"$/, '').trim()
  if (!text) return ''
  if (text.toLowerCase().endsWith('.exe') && fs.existsSync(text)) return text
  for (const name of PROCESS_NAMES) {
    const nested = path.join(text, `${name}.exe`)
    if (fs.existsSync(nested)) return nested
  }
  return ''
}

function runPowerShell(script) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command', script],
      { windowsHide: true, timeout: 15000, maxBuffer: 2_000_000, encoding: 'utf8' },
      (error, stdout) => {
        resolve(error ? '' : String(stdout || ''))
      },
    )
  })
}

let exeCache = { path: '', at: 0 }

/** 安装目录不限死：正在运行的进程、上次记下的路径、卸载注册表、桌面和开始菜单快捷方式、常见安装目录 */
async function findInstalledExe() {
  if (exeCache.path && Date.now() - exeCache.at < 30000 && fs.existsSync(exeCache.path)) return exeCache.path
  if (!exeCache.path && Date.now() - exeCache.at < 5000) return ''
  const paths = []
  const running = await runPowerShell(`
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('小尊宝客户端.exe','至尊宝客户端.exe') } | Select-Object -ExpandProperty ExecutablePath
`)
  for (const line of running.split(/\r?\n/)) {
    const found = cleanExe(line)
    if (found) paths.push(found)
  }
  const remembered = cleanExe(readRecord().exePath)
  if (remembered) paths.push(remembered)
  const discovered = await runPowerShell(`
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$hits = New-Object System.Collections.Generic.List[string]
$roots = @(
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
Get-ItemProperty $roots | Where-Object {
  $_.DisplayName -match '小尊宝|至尊宝|zzb-tool-app' -or $_.InstallLocation -match '小尊宝|zzb-tool-app'
} | ForEach-Object {
  if ($_.DisplayIcon) { $hits.Add([string]$_.DisplayIcon) }
  if ($_.InstallLocation) {
    $hits.Add((Join-Path $_.InstallLocation '小尊宝客户端.exe'))
    $hits.Add((Join-Path $_.InstallLocation '至尊宝客户端.exe'))
  }
}
$shell = New-Object -ComObject WScript.Shell
$dirs = @(
  [Environment]::GetFolderPath('Desktop'),
  [Environment]::GetFolderPath('CommonDesktopDirectory'),
  (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu'),
  (Join-Path $env:ProgramData 'Microsoft\\Windows\\Start Menu')
)
foreach ($dir in $dirs) {
  if (-not $dir -or -not (Test-Path -LiteralPath $dir)) { continue }
  Get-ChildItem -LiteralPath $dir -Filter *.lnk -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match '小尊宝|至尊宝' } |
    ForEach-Object { $hits.Add($shell.CreateShortcut($_.FullName).TargetPath) }
}
$hits | Select-Object -Unique
`)
  for (const line of discovered.split(/\r?\n/)) {
    const found = cleanExe(line)
    if (found) paths.push(found)
  }
  for (const file of exeCandidates()) {
    const found = cleanExe(file)
    if (found) paths.push(found)
  }
  const found = paths[0] || ''
  exeCache = { path: found, at: Date.now() }
  return found
}

let mcpPort = 0
let mcpPortAt = 0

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

async function findMcpPort() {
  if (mcpPort && Date.now() - mcpPortAt < 5000) return mcpPort
  for (const port of MCP_PORTS) {
    if (await probePort(port)) {
      mcpPort = port
      mcpPortAt = Date.now()
      writeRecord({
        mcpPort: port,
        mcpUrl: `http://127.0.0.1:${port}/v1/mcp`,
        mcpRecordedAt: new Date().toISOString(),
      })
      return port
    }
  }
  mcpPort = 0
  mcpPortAt = 0
  return 0
}

function isZzbRunning() {
  const command = `if (Get-Process -Name '小尊宝客户端','至尊宝客户端' -ErrorAction SilentlyContinue) { 'yes' } else { 'no' }`
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', command], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
      resolve(!error && String(stdout).includes('yes'))
    })
  })
}

function callRelayTool(token, name, args) {
  const body = Buffer.from(JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name, arguments: args || {} },
  }))
  return new Promise((resolve) => {
    const req = https.request({
      hostname: RELAY_MCP.hostname,
      path: `${RELAY_MCP.pathname}${RELAY_MCP.search}`,
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'Content-Length': body.length,
      },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        let payload = {}
        try {
          payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        } catch {
          resolve({ ok: false, message: '远程中继没有返回结果' })
          return
        }
        const text = payload?.result?.content?.[0]?.text
        if (typeof text === 'string') {
          try {
            resolve(JSON.parse(text))
            return
          } catch {
            resolve({ ok: false, message: '远程中继没有返回结果' })
            return
          }
        }
        resolve({ ok: false, message: payload?.error?.message || '远程中继没有返回结果' })
      })
    })
    req.on('error', () => resolve({ ok: false, message: '远程中继连不上' }))
    req.setTimeout(15000, () => {
      req.destroy()
      resolve({ ok: false, message: '远程中继连不上' })
    })
    req.end(body)
  })
}

export async function readZzbInstallStatus() {
  const running = await isZzbRunning()
  const exePath = await findInstalledExe()
  const port = await findMcpPort()
  if (exePath) {
    writeRecord({ exePath, exeRecordedAt: new Date().toISOString() })
  }
  const record = readRecord()
  const cred = readRelayCredential()
  if (!cred.found) {
    return {
      hasCredential: false,
      enabled: false,
      running,
      loggedIn: false,
      ready: false,
      exePath: exePath || record.exePath || '',
      mcpUrl: record.mcpUrl || (port ? `http://127.0.0.1:${port}/v1/mcp` : ''),
      mcpPort: port || record.mcpPort || 0,
      message: running
        ? '小尊宝已打开。请在「AI 接入」里打开「允许远程 AI 调用」，然后再回来。'
        : '还没找到小尊宝的登录信息。',
    }
  }
  const result = await callRelayTool(cred.token, 'get_app_status', {})
  const loggedIn = result?.ok === true && Boolean(result.data?.loggedIn)
  let message = ''
  if (!loggedIn) {
    if (!cred.enabled) message = '请在小尊宝「AI 接入」打开「允许远程 AI 调用」。'
    else if (result?.ok !== true) message = result?.message || '小尊宝远程没连上。'
    else message = '小尊宝还没登录。'
  }
  return {
    hasCredential: true,
    enabled: cred.enabled,
    running,
    loggedIn,
    ready: loggedIn,
    exePath: exePath || record.exePath || '',
    mcpUrl: record.mcpUrl || (port ? `http://127.0.0.1:${port}/v1/mcp` : ''),
    mcpPort: port || record.mcpPort || 0,
    message,
  }
}

export async function openZzbClient() {
  const exe = await findInstalledExe()
  if (!exe) return { ok: false, message: '这台电脑没找到已安装的小尊宝客户端。' }
  writeRecord({ exePath: exe, exeRecordedAt: new Date().toISOString() })
  const env = { ...process.env }
  for (const key of ['NODE_ENV', 'VITE_DEV_SERVER_URL', 'VITE_PUBLIC', 'APP_HOME_MODE', 'APP_REMOTE_HOME_URL', 'ELECTRON_RUN_AS_NODE']) {
    delete env[key]
  }
  try {
    const child = spawn(exe, [], {
      detached: true,
      stdio: 'ignore',
      cwd: path.dirname(exe),
      env,
    })
    child.unref()
    const record = readRecord()
    return { ok: true, message: '已打开小尊宝', exePath: exe, mcpUrl: record.mcpUrl || '' }
  } catch {
    return { ok: false, message: '小尊宝没有打开。请自己点开一次客户端。' }
  }
}
