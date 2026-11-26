const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const API = 'https://api-fuwu.zzbtool.com/xf/dy/dyApi'
const WAIT_MS = 10 * 60 * 1000

function chromeDir() {
  const local = process.env.LOCALAPPDATA || ''
  if (!local) return ''
  return path.join(local, 'Google', 'Chrome', 'User Data', 'Default')
}

function readCopy(src) {
  if (!src || !fs.existsSync(src)) return null
  const dest = path.join(os.tmpdir(), `wb-xf-${process.pid}-${path.basename(src)}`)
  try {
    fs.copyFileSync(src, dest)
    return fs.readFileSync(dest)
  } catch {
    return null
  }
}

const HISTORY_QUERY = `
import json, sqlite3, sys
con = sqlite3.connect(sys.argv[1])
state = sys.argv[2]
rows = con.execute(
    "SELECT last_visit_time, ifnull(title, ''), url FROM urls WHERE url LIKE ?",
    ("%" + state + "%",),
).fetchall()
marked = [t for t, title, url in rows if ("state=" + state) in url and "/authorize" in url]
if not marked:
    print(json.dumps({"status": "pending"}))
    raise SystemExit
mark = max(marked)
later = con.execute(
    "SELECT ifnull(title, ''), url FROM urls WHERE last_visit_time >= ? ORDER BY last_visit_time DESC LIMIT 40",
    (mark,),
).fetchall()
print(json.dumps({"status": "seen", "rows": [{"title": title, "url": url} for title, url in later]}))
`

const NO_SERVICE_MESSAGE = '这家店还没开通晓风，不会出现授权页。请换一家已开通晓风的店铺再授权。'

function readAuthTrail(state) {
  const history = path.join(chromeDir(), 'History')
  const buf = readCopy(history)
  if (!buf) return { status: 'pending' }
  const dest = path.join(os.tmpdir(), `wb-xf-history-${process.pid}.db`)
  const script = path.join(os.tmpdir(), 'wb-xf-history-query.py')
  try {
    fs.writeFileSync(dest, buf)
    fs.writeFileSync(script, HISTORY_QUERY)
  } catch {
    return { status: 'pending' }
  }
  const run = spawnSync('python', [script, dest, state], { encoding: 'utf8' })
  try {
    return JSON.parse(String(run.stdout || '').trim() || '{"status":"pending"}')
  } catch {
    return { status: 'pending' }
  }
}

function isNoServicePage(url, title) {
  const text = `${title || ''} ${url || ''}`
  if (url.includes('/authorize') || url.includes('/login')) return false
  if (/服务详情|申请订购|免费试用|未订购|去订购|立即订购/.test(text)) return true
  if (url.includes('fuwu.jinritemai.com/detail')) return true
  if (url.includes('freePurTri')) return true
  return false
}

function outcomeFromTrail(trail) {
  const rows = Array.isArray(trail?.rows) ? trail.rows : []
  for (const row of rows) {
    const matched = String(row.url || '').match(/loginCode=([A-Za-z0-9]+)/)
    if (matched) return { code: matched[1] }
  }
  for (const row of rows) {
    if (isNoServicePage(row.url || '', row.title || '')) return { blocked: true }
  }
  return null
}

function shopsOnDisk() {
  const dir = path.join(chromeDir(), 'Local Storage', 'leveldb')
  if (!fs.existsSync(dir)) return []
  const sig = Buffer.from('{"id"', 'utf16le')
  const shops = []
  for (const name of fs.readdirSync(dir)) {
    if (name === 'LOCK' || name === 'CURRENT') continue
    const file = path.join(dir, name)
    let buf
    try {
      if (!fs.statSync(file).isFile()) continue
      const dest = path.join(os.tmpdir(), `wb-xf-ls-${process.pid}-${name}`)
      fs.copyFileSync(file, dest)
      buf = fs.readFileSync(dest)
    } catch {
      continue
    }
    let from = 0
    while (shops.length < 30) {
      const at = buf.indexOf(sig, from)
      if (at < 0) break
      const text = buf.subarray(at, Math.min(buf.length, at + 5000)).toString('utf16le')
      const end = text.indexOf('}')
      if (end > 0) {
        try {
          const data = JSON.parse(text.slice(0, end + 1))
          if (data?.token && data?.shop_id) shops.push(data)
        } catch {
          // 半截记录跳过
        }
      }
      from = at + sig.length
    }
  }
  return shops
}

function shopFromRecord(data) {
  if (!data?.token) return null
  return {
    token: String(data.token),
    shopId: String(data.shop_id || ''),
    shopName: data.shop_name || '',
    authorizeCode: data.authorize_code || '',
    expire: String(data.app_expire_time || '').replace(/\s*\([^)]*\)\s*$/, ''),
    appType: data.app_type_val || '',
  }
}

async function exchange(loginCode) {
  const response = await fetch(`${API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ loginCode }),
  })
  const data = await response.json().catch(() => ({}))
  const user = data?.result?.user
  if (!user?.token) return null
  return shopFromRecord({
    token: user.token,
    shop_id: user.shop_id,
    shop_name: user.shop_name,
    authorize_code: user.authorize_code,
    app_expire_time: user.app_expire_time,
    app_type_val: user.app_type_val,
  })
}

async function tokenWorks(token) {
  const response = await fetch(`${API}/mall/rightsInfo?getScore=true`, { headers: { token } })
  const data = await response.json().catch(() => ({}))
  return data?.success === true || data?.code === 0
}

function recentShop(started) {
  const floor = started - 15000
  let picked = null
  let pickedAt = 0
  for (const item of shopsOnDisk()) {
    const at = Date.parse(String(item.last_login_time || '').replace(/-/g, '/'))
    if (!Number.isFinite(at) || at < floor || at < pickedAt) continue
    picked = item
    pickedAt = at
  }
  return shopFromRecord(picked)
}

async function lookOnce(state, started) {
  const trail = readAuthTrail(state)
  const outcome = outcomeFromTrail(trail)
  if (outcome?.blocked) return { blocked: true, msg: NO_SERVICE_MESSAGE }
  if (outcome?.code) {
    const shop = await exchange(outcome.code)
    if (shop && await tokenWorks(shop.token)) return shop
  }
  const saved = recentShop(started)
  if (saved && await tokenWorks(saved.token)) return saved
  return null
}

function waitForXfShop(state) {
  const started = Date.now()
  return new Promise((resolve) => {
    const tick = async () => {
      try {
        const shop = await lookOnce(state, started)
        if (shop?.blocked) {
          resolve(shop)
          return
        }
        if (shop?.token) {
          resolve(shop)
          return
        }
      } catch {
        // 下一轮再看
      }
      if (Date.now() - started > WAIT_MS) {
        resolve(null)
        return
      }
      setTimeout(tick, 300)
    }
    void tick()
  })
}

module.exports = { waitForXfShop, lookOnce }
