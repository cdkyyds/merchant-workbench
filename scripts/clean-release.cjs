const fs = require('node:fs')
const path = require('node:path')

/** release 只留当前版本的安装包、blockmap 和 latest.yml。 */
const pkg = require('../package.json')
const releaseDir = path.join(__dirname, '..', 'release')
const keep = new Set([
  `super-workbench_${pkg.version}.exe`,
  `super-workbench_${pkg.version}.exe.blockmap`,
  'latest.yml',
])

if (!fs.existsSync(releaseDir)) process.exit(0)

for (const name of fs.readdirSync(releaseDir)) {
  if (!/^super-workbench_.*\.(exe|blockmap)$/.test(name) && name !== 'latest.yml') continue
  if (keep.has(name)) continue
  fs.rmSync(path.join(releaseDir, name), { force: true })
  console.log(`删除旧产物 ${name}`)
}
