const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron')
const { readHomeConfig } = require('./config.cjs')
const { startLocalServer } = require('./server.cjs')
const { checkForUpdate } = require('./update.cjs')
const { WorkbenchStore } = require('./store.cjs')

function windowIcon() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'assets', 'icon.png')
  return path.join(__dirname, 'assets', 'icon.png')
}

const SERVER_ONLY = process.argv.includes('--server-only')
const DEV_SERVER_URL = String(process.env.WB_DEV_SERVER_URL || '').trim()
const INFO_FILE = path.join(os.tmpdir(), 'workbench-server.json')
const LOG_FILE = path.join(os.tmpdir(), 'workbench-client.log')

let mainWindow = null
let serverHandle = null
let store = null

function log(...args) {
  const line = `[${new Date().toISOString()}] ${args
    .map((item) => (item instanceof Error ? `${item.message}\n${item.stack}` : String(item)))
    .join(' ')}`
  try {
    console.log(line)
  } catch {
    // GUI 进程没有控制台时忽略
  }
  store?.appendClientLog(line)
  try {
    // 保留临时目录的一份，方便 --server-only 联调时看
    fs.appendFileSync(LOG_FILE, `${line}\n`, 'utf8')
  } catch {
    // 日志写不了不影响运行
  }
}

/** 页面的配置、秘钥、操作日志都走这里，不再依赖会随端口变化的 localStorage */
function registerStoreIpc(instance) {
  ipcMain.on('wb-store:hydrate', (event) => {
    event.returnValue = instance.hydrate()
  })
  ipcMain.on('wb-store:logs', (event) => {
    event.returnValue = instance.readLogs()
  })
  ipcMain.handle('wb-store:write', (_event, key, value) => instance.write(key, value))
  ipcMain.handle('wb-store:logs:append', (_event, item) => instance.appendLog(item))
  ipcMain.handle('wb-store:logs:update', (_event, id, patch) => instance.updateLog(id, patch))
  ipcMain.handle('wb-store:logs:clear', () => instance.clearLogs())
  ipcMain.handle('wb-store:open-dir', () => instance.openDataDir())
}

function createWindow(baseUrl) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    title: '电商商家工作台',
    icon: windowIcon(),
    backgroundColor: '#ffffff',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  })

  const reveal = () => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) mainWindow.show()
  }
  mainWindow.once('ready-to-show', reveal)

  // 外链交给系统浏览器，不在客户端里开新窗口
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    log('渲染进程退出', details.reason)
  })

  mainWindow.webContents.on('did-fail-load', (_event, code, desc, url) => {
    log(`页面加载失败 code=${code} desc=${desc} url=${url}`)
    reveal()
  })

  void (DEV_SERVER_URL ? mainWindow.loadURL(DEV_SERVER_URL) : mainWindow.loadURL(baseUrl))

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

async function bootstrap() {
  store = new WorkbenchStore()
  store.cleanup()
  registerStoreIpc(store)

  const { mode, remoteUrl } = readHomeConfig()
  const distDir = path.join(app.getAppPath(), 'dist')
  const cacheDir = path.join(app.getPath('userData'), 'page-cache')

  serverHandle = await startLocalServer({
    mode,
    remoteUrl,
    distDir,
    cacheDir,
    clientVersion: app.getVersion(),
    onCheckUpdate: (manual) => checkForUpdate({ manual, getWindow: () => mainWindow, log }),
  })
  log(`本地服务已启动 mode=${mode} port=${serverHandle.port}`)

  if (SERVER_ONLY) {
    const info = { port: serverHandle.port, mode, baseUrl: serverHandle.baseUrl, at: Date.now() }
    fs.writeFileSync(INFO_FILE, JSON.stringify(info, null, 2), 'utf8')
    log(`WB_SERVER_PORT=${serverHandle.port}`)
    return
  }

  Menu.setApplicationMenu(null)
  createWindow(serverHandle.baseUrl)
  // 窗口还没显示时弹更新框，对话框会挂在隐藏窗口上，用户看不到。
  // 和至尊宝一样：页面出来之后再检查，有新版本才弹出。
  const opened = mainWindow
  void opened.once('show', () => {
    void checkForUpdate({ manual: false, getWindow: () => mainWindow, log })
  })
}

if (process.platform === 'win32') app.setAppUserModelId('电商商家工作台')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(bootstrap).catch((error) => {
    log('启动失败', error)
    app.quit()
  })

  app.on('activate', () => {
    if (!SERVER_ONLY && BrowserWindow.getAllWindows().length === 0 && serverHandle) {
      createWindow(serverHandle.baseUrl)
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' || SERVER_ONLY) {
      void serverHandle?.close()
      app.quit()
    }
  })

  app.on('will-quit', () => {
    store?.flush()
  })
}
