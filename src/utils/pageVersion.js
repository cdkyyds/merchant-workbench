import { Modal } from 'ant-design-vue'

const CHECK_INTERVAL_MS = 60 * 1000

let timerId = 0
let bootStamp = ''
let dismissedStamp = ''
let promptOpen = false

function enabled() {
  return !import.meta.env.DEV && (location.protocol === 'http:' || location.protocol === 'https:')
}

async function fetchStamp() {
  const res = await fetch(`/timestamp.json?t=${Date.now()}`, { cache: 'no-store' })
  if (!res.ok) return ''
  const data = await res.json()
  const stamp = Number(data?.t)
  return Number.isFinite(stamp) && stamp > 0 ? String(stamp) : ''
}

function reloadPage() {
  const url = new URL(location.href)
  url.searchParams.set('_v', String(Date.now()))
  location.replace(url.toString())
}

function askRefresh(stamp) {
  if (promptOpen || dismissedStamp === stamp) return
  promptOpen = true
  Modal.confirm({
    title: '页面有更新',
    content: '新页面已经发布。刷新后即可使用，不用退出客户端。',
    okText: '立即刷新',
    cancelText: '稍后',
    centered: true,
    onOk: () => {
      reloadPage()
    },
    onCancel: () => {
      dismissedStamp = stamp
    },
    afterClose: () => {
      promptOpen = false
    },
  })
}

function embeddedStamp() {
  const value = document.querySelector('meta[name="wb-stamp"]')?.getAttribute('content') || ''
  return /^\d+$/.test(value) && value !== '0' ? value : ''
}

async function checkPageVersion() {
  if (!enabled() || document.hidden) return
  let stamp = ''
  try {
    stamp = await fetchStamp()
  } catch {
    return
  }
  if (!stamp) return
  if (!bootStamp) bootStamp = embeddedStamp() || stamp
  if (stamp !== bootStamp) askRefresh(stamp)
}

export function startPageVersionCheck() {
  if (!enabled()) return
  checkPageVersion()
  timerId = window.setInterval(checkPageVersion, CHECK_INTERVAL_MS)
  document.addEventListener('visibilitychange', checkPageVersion)
}
