const fs = require('node:fs')
const https = require('node:https')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { app, dialog } = require('electron')

const FEED_URL = 'https://webtest2.tos-cn-beijing.volces.com/workbench/latest.yml'

function newerThan(remote, local) {
  const left = String(remote).split('.').map((part) => Number(part) || 0)
  const right = String(local).split('.').map((part) => Number(part) || 0)
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const a = left[index] || 0
    const b = right[index] || 0
    if (a > b) return true
    if (a < b) return false
  }
  return false
}

function getText(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 15000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        getText(res.headers.location).then(resolve, reject)
        return
      }
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`更新信息 HTTP ${res.statusCode}`))
        return
      }
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    req.on('error', reject)
    req.on('timeout', () => {
      req.destroy()
      reject(new Error('更新信息超时'))
    })
  })
}

function download(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 300000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        download(res.headers.location, file, onProgress).then(resolve, reject)
        return
      }
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`下载更新 HTTP ${res.statusCode}`))
        return
      }
      const total = Number(res.headers['content-length']) || 0
      let received = 0
      const out = fs.createWriteStream(file)
      res.on('data', (chunk) => {
        received += chunk.length
        if (total > 0 && onProgress) onProgress(Math.min(100, Math.round((received / total) * 100)))
      })
      res.pipe(out)
      out.on('finish', () => out.close(() => resolve(file)))
      out.on('error', reject)
    })
    req.on('error', reject)
    req.on('timeout', () => {
      req.destroy()
      reject(new Error('下载更新超时'))
    })
  })
}

function readLatest(text) {
  const version = text.match(/^version:\s*([0-9][0-9.]*)\s*$/m)?.[1] || ''
  const file = text.match(/^path:\s*(\S+)\s*$/m)?.[1] || ''
  return { version, file }
}

let checking = false

function parentWindow(getWindow) {
  const win = getWindow?.()
  return win && !win.isDestroyed() ? win : undefined
}

function ask(getWindow, message, buttons) {
  return dialog.showMessageBox(parentWindow(getWindow), {
    type: 'info',
    buttons,
    defaultId: 0,
    cancelId: buttons.length - 1,
    title: '更新提示',
    message,
  })
}

/**
 * 对照 TOS 上的 latest.yml。
 * 启动时只在有新版本时打扰；顶栏「检查更新」传入 manual，已经是最新版也会提示。
 */
async function checkForUpdate({ manual = false, getWindow, log } = {}) {
  if (!app.isPackaged) {
    return { ok: true, packaged: false, status: 'dev', version: app.getVersion(), message: '当前是开发模式，安装包更新在客户端里检查' }
  }
  if (checking) return { ok: false, status: 'busy', message: '正在检查更新' }
  checking = true
  const win = parentWindow(getWindow)
  try {
    const latest = readLatest(await getText(FEED_URL))
    const current = app.getVersion()
    if (!latest.version || !latest.file || !newerThan(latest.version, current)) {
      if (manual) await ask(getWindow, '已是最新客户端版本', ['知道了'])
      return { ok: true, packaged: true, status: 'latest', version: current, message: '已是最新客户端版本' }
    }
    const choice = await ask(getWindow, `发现新版本 ${latest.version}`, ['下载更新', '稍后'])
    if (choice.response !== 0) {
      return { ok: true, packaged: true, status: 'available', version: latest.version, message: `发现新版本 ${latest.version}` }
    }
    const target = path.join(os.tmpdir(), latest.file)
    const fileUrl = new URL(latest.file, FEED_URL).toString()
    await download(fileUrl, target, (percent) => {
      if (win && !win.isDestroyed()) win.setProgressBar(percent / 100)
    })
    if (win && !win.isDestroyed()) win.setProgressBar(-1)
    const install = await ask(getWindow, '更新已下载完成，即将安装', ['立即安装', '稍后'])
    if (install.response !== 0) {
      return { ok: true, packaged: true, status: 'downloaded', version: latest.version, message: '更新已下载完成' }
    }
    spawn(target, [], { detached: true, stdio: 'ignore' }).unref()
    app.quit()
    return { ok: true, packaged: true, status: 'installing', version: latest.version, message: '正在安装更新' }
  } catch (error) {
    if (win && !win.isDestroyed()) win.setProgressBar(-1)
    log?.('检查更新失败', error)
    if (manual) await ask(getWindow, '检查更新失败，请稍后再试', ['知道了'])
    return { ok: false, packaged: true, status: 'error', message: '检查更新失败，请稍后再试' }
  } finally {
    checking = false
  }
}

module.exports = { checkForUpdate }
