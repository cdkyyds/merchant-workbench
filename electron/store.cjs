const fs = require('node:fs')
const path = require('node:path')
const { app, safeStorage, shell } = require('electron')

/**
 * 客户端固定数据目录（userData/data）：
 *   state.json            模型配置 + 飞影/至尊宝/晓风 token（逐项加密）
 *   logs/ops.json         操作日志，只留 30 天、最多 500 条
 *   logs/client/*.log     客户端运行日志，按天一个文件，只留 30 天
 *
 * 页面放 localStorage 会被“每次启动随机端口”换掉 origin，所以一律落盘。
 */
const RETENTION_DAYS = 30
const MAX_LOGS = 500
const DAY_MS = 24 * 60 * 60 * 1000
const ENC_PREFIX = 'enc:v1:'

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  try {
    fs.renameSync(tmp, file)
  } catch {
    // Windows 下文件被占用时 rename 会失败，退回复制
    fs.copyFileSync(tmp, file)
    fs.rmSync(tmp, { force: true })
  }
}

function dayKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

class WorkbenchStore {
  constructor() {
    this.dir = path.join(app.getPath('userData'), 'data')
    this.stateFile = path.join(this.dir, 'state.json')
    this.opsFile = path.join(this.dir, 'logs', 'ops.json')
    this.clientDir = path.join(this.dir, 'logs', 'client')
    try {
      fs.mkdirSync(this.clientDir, { recursive: true })
    } catch {
      // 目录建不了时各读写自己兜底
    }
    this.state = this.decode(readJson(this.stateFile, {}))
    this.logs = this.prune(readJson(this.opsFile, []))
    this.saveTimer = null
  }

  encryptionAvailable() {
    try {
      return safeStorage.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  encrypt(value) {
    const text = String(value ?? '')
    if (!text) return ''
    try {
      if (this.encryptionAvailable()) return `${ENC_PREFIX}${safeStorage.encryptString(text).toString('base64')}`
    } catch {
      // 系统加密不可用时明文，只存在本机
    }
    return text
  }

  decrypt(value) {
    const text = String(value ?? '')
    if (!text.startsWith(ENC_PREFIX)) return text
    try {
      return safeStorage.decryptString(Buffer.from(text.slice(ENC_PREFIX.length), 'base64'))
    } catch {
      // 换机器/换系统账户后解不开，按未配置处理，引导重填
      return ''
    }
  }

  decode(raw) {
    const out = {}
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
    for (const [key, value] of Object.entries(raw)) {
      const text = this.decrypt(value)
      if (text) out[key] = text
    }
    return out
  }

  info() {
    return {
      dataDir: this.dir,
      retentionDays: RETENTION_DAYS,
      encrypted: this.encryptionAvailable(),
      native: true,
    }
  }

  hydrate() {
    return { state: { ...this.state }, logs: this.readLogs(), info: this.info() }
  }

  write(key, value) {
    const name = String(key)
    const text = value == null ? '' : String(value)
    if (text) this.state[name] = text
    else delete this.state[name]
    const encoded = {}
    for (const [itemKey, itemValue] of Object.entries(this.state)) encoded[itemKey] = this.encrypt(itemValue)
    writeJson(this.stateFile, encoded)
    return { ok: true, file: this.stateFile }
  }

  prune(raw) {
    const cutoff = Date.now() - RETENTION_DAYS * DAY_MS
    return (Array.isArray(raw) ? raw : [])
      .filter((item) => item && Number(item.time) >= cutoff)
      .slice(0, MAX_LOGS)
  }

  readLogs() {
    return this.logs.slice(0, MAX_LOGS)
  }

  appendLog(log) {
    if (!log || typeof log !== 'object') return { ok: false }
    this.logs = this.prune([log, ...this.logs.filter((item) => item?.id !== log.id)])
    this.scheduleSave()
    return { ok: true, id: log.id }
  }

  updateLog(id, patch) {
    const index = this.logs.findIndex((item) => item.id === id)
    if (index < 0) return { ok: false }
    this.logs[index] = { ...this.logs[index], ...(patch || {}) }
    this.logs = this.prune(this.logs)
    this.scheduleSave()
    return { ok: true }
  }

  clearLogs() {
    this.logs = []
    this.saveLogs()
    return { ok: true }
  }

  scheduleSave() {
    if (this.saveTimer) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      this.saveLogs()
    }, 300)
    this.saveTimer.unref?.()
  }

  saveLogs() {
    try {
      writeJson(this.opsFile, this.logs.slice(0, MAX_LOGS))
    } catch {
      // 磁盘写不了不影响页面
    }
  }

  flush() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    this.saveLogs()
  }

  appendClientLog(line) {
    const text = String(line ?? '')
    if (!text) return
    try {
      fs.mkdirSync(this.clientDir, { recursive: true })
      fs.appendFileSync(path.join(this.clientDir, `${dayKey(new Date())}.log`), `${text}\n`, 'utf8')
    } catch {
      // 日志写不了不影响运行
    }
  }

  /** 启动时清掉超过 30 天的操作日志与客户端日志文件 */
  cleanup() {
    const before = this.logs.length
    this.logs = this.prune(this.logs)
    if (this.logs.length !== before) this.saveLogs()
    this.cleanClientLogs()
  }

  cleanClientLogs() {
    const cutoff = Date.now() - RETENTION_DAYS * DAY_MS
    let names = []
    try {
      names = fs.readdirSync(this.clientDir)
    } catch {
      return
    }
    for (const name of names) {
      if (!/^\d{4}-\d{2}-\d{2}\.log$/.test(name)) continue
      const stamp = Date.parse(`${name.slice(0, 10)}T00:00:00`)
      if (Number.isFinite(stamp) && stamp >= cutoff) continue
      try {
        fs.rmSync(path.join(this.clientDir, name), { force: true })
      } catch {
        // 删不掉下次启动再试
      }
    }
  }

  openDataDir() {
    try {
      fs.mkdirSync(this.dir, { recursive: true })
    } catch {
      // ignore
    }
    return shell.openPath(this.dir).catch(() => '')
  }
}

module.exports = { WorkbenchStore }
