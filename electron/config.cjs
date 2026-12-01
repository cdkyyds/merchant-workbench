const fs = require('node:fs')
const path = require('node:path')
const { app } = require('electron')

/** 默认远程首页。测试桶上与 zzbtoolapp、fyToolApp 同级，不放进至尊宝目录。 */
const DEFAULT_REMOTE_HOME_URL =
  'https://webtest2.tos-cn-beijing.volces.com/workbench/index.html'

/**
 * 首页加载方式：
 * - local：加载安装包自带的 dist（断网可用）
 * - remote：加载 TOS 上的页面（发版只传 TOS）
 *
 * 优先级：env > resources/config/app-home-mode.json > 源码 app-home-mode.json > 默认 local
 */
function readHomeConfig() {
  const envMode = String(process.env.WB_HOME_MODE || '').trim().toLowerCase()
  const envUrl = String(process.env.WB_REMOTE_HOME_URL || '').trim()

  let bundled = null
  const candidates = []
  if (app.isPackaged) candidates.push(path.join(process.resourcesPath, 'config', 'app-home-mode.json'))
  candidates.push(path.join(app.getAppPath(), 'app-home-mode.json'))
  for (const file of candidates) {
    try {
      bundled = JSON.parse(fs.readFileSync(file, 'utf8'))
      break
    } catch {
      // 没有这个文件就找下一处
    }
  }

  const mode = (envMode || bundled?.mode || 'local').trim().toLowerCase() === 'remote' ? 'remote' : 'local'
  const remoteUrl = (envUrl || bundled?.remoteUrl || DEFAULT_REMOTE_HOME_URL).trim()
  return { mode, remoteUrl }
}

module.exports = { readHomeConfig, DEFAULT_REMOTE_HOME_URL }
