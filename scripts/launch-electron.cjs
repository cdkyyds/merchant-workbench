const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')

/**
 * 启动 Electron。做三件事，避免踩坑：
 * 1. 用 electron 包自带的二进制路径，不依赖 node_modules/.bin（Windows 上常被占用导致链接失败）
 * 2. 清掉 ELECTRON_RUN_AS_NODE —— 从别的 Electron 程序（编辑器/终端）里启动时会继承这个变量，
 *    导致主进程里 require('electron') 拿不到 app，直接崩
 * 3. --dev 时把窗口指向本地 Vite 开发服务器
 */
const electronBinary = require('electron')
const root = path.join(__dirname, '..')

const args = process.argv.slice(2).filter((arg) => arg !== '--dev')
const dev = process.argv.includes('--dev')

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
if (dev && !env.WB_DEV_SERVER_URL) {
  let url = 'http://127.0.0.1:5190'
  try {
    const info = JSON.parse(fs.readFileSync(path.join(root, '.dev-server.json'), 'utf8'))
    if (info.url) url = info.url
  } catch {
    // 开发服务还没写端口文件时，用 vite.config.js 里的默认端口
  }
  env.WB_DEV_SERVER_URL = url
}

const child = spawn(electronBinary, args.length ? args : ['.'], {
  cwd: root,
  env,
  stdio: 'inherit',
  windowsHide: false,
})

child.on('close', (code) => process.exit(code ?? 0))
child.on('error', (error) => {
  console.error('Electron 启动失败：', error.message)
  process.exit(1)
})
