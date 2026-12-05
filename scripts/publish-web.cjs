const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

/**
 * 发布页面到对象存储。
 * 用法：node scripts/publish-web.cjs [tos://bucket/prefix]
 *
 * 必须同时更新 timestamp.json —— 客户端每 60 秒读它判断有没有新版本，
 * 只传 dist 不更新时间戳，线上用户永远看不到更新。
 */
const root = path.join(__dirname, '..')
const dist = path.join(root, 'dist')
const target = (process.argv[2] || 'tos://webtest2/workbench').replace(/\/+$/, '')

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist 里没有 index.html，先运行 yarn build')
  process.exit(1)
}

function tosutil(args) {
  execFileSync('tosutil', args, { cwd: root, stdio: 'inherit' })
}

console.log(`上传页面：${dist} -> ${target}`)
tosutil(['cp', dist, target, '-r', '-flat'])

const stamp = Date.now()
const temp = path.join(os.tmpdir(), `workbench-timestamp-${stamp}.json`)
fs.writeFileSync(temp, `${JSON.stringify({ t: stamp })}\n`, 'utf8')
try {
  console.log(`更新版本标记：${target}/timestamp.json (t=${stamp})`)
  tosutil(['cp', temp, `${target}/timestamp.json`])
} finally {
  fs.rmSync(temp, { force: true })
}

console.log('发布完成，客户端最多 60 秒后自动更新，重启客户端可立即生效。')
