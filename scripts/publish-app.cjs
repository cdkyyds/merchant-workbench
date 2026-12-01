const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

/**
 * 上传已打包的安装包和 latest.yml 到 TOS。
 * 用法：node scripts/publish-app.cjs [tos://bucket/prefix/]
 * 默认放到测试桶里、和至尊宝 zzbtoolapp、飞影 fyToolApp 同级的 workbench 前缀。
 */
const pkg = require('../package.json')
const root = path.join(__dirname, '..')
const target = (process.argv[2] || 'tos://webtest2/workbench/').replace(/\/?$/, '/')
const files = [`super-workbench_${pkg.version}.exe`, 'latest.yml', `super-workbench_${pkg.version}.exe.blockmap`]

for (const name of files) {
  const from = path.join(root, 'release', name)
  if (!fs.existsSync(from)) {
    if (name.endsWith('.blockmap')) continue
    console.error(`缺少打包产物：${from}\n先运行 yarn win`)
    process.exit(1)
  }
  console.log(`上传 ${name} -> ${target}${name}`)
  execFileSync('tosutil', ['cp', from, `${target}${name}`], { stdio: 'inherit' })
}

require('./clean-release.cjs')
console.log('完成')
