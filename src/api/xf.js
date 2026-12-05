import { ref } from 'vue'
import { readPersisted, writePersisted } from '@/store/persist.js'

const SHOP_KEY = 'workbench.xfShop'
const APP_KEY = '7046952290573518367'
export const xfShopVersion = ref(0)

export function readXfShop() {
  try {
    const data = JSON.parse(readPersisted(SHOP_KEY, '') || 'null')
    if (!data?.token) return null
    return data
  } catch {
    return null
  }
}

export function saveXfShop(shop) {
  if (!shop?.token) void writePersisted(SHOP_KEY, '')
  else void writePersisted(SHOP_KEY, JSON.stringify(shop))
  xfShopVersion.value += 1
}

async function xfFetch(path, { method = 'GET', token, body } = {}) {
  const headers = {}
  if (token) headers.token = token
  let payload
  if (body) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
    payload = new URLSearchParams()
    Object.entries(body).forEach(([key, value]) => {
      if (value !== undefined && value !== null) payload.append(key, String(value))
    })
  }
  const response = await fetch(`/xf-dy${path}`, { method, headers, body: payload })
  const data = await response.json().catch(() => ({}))
  if (!response.ok && !data.msg) throw new Error(`晓风接口失败（${response.status}）`)
  return data
}

export async function createXfAuthLink() {
  const state = `wb${Date.now()}`
  const data = await xfFetch(`/getLoginUrl?appKey=${APP_KEY}&state=${state}`)
  const url = data?.result?.url || ''
  if (!data?.success || !url) throw new Error(data?.msg || '没有拿到授权地址')
  return { url, state }
}

export async function waitXfAuth(state, signal) {
  const response = await fetch(`/xf-dy/wait?state=${encodeURIComponent(state)}`, { signal })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data?.token) throw new Error(data?.msg || '还没有拿到晓风 token')
  return data
}

/** 从粘贴内容里取 ApiKey：晓风网页「商品优化 Skills」里复制的那串 shop-xxx */
export function parseXfApiKey(text) {
  const raw = String(text || '').trim()
  const matched = raw.match(/\bshop-[0-9a-z]{16,}\b/i)
  return matched ? matched[0] : ''
}

/** 用 ApiKey 反查店铺信息（晓风网页直接发的身份凭证，本身就是请求头的 token） */
export async function resolveXfShopByApiKey(apiKey) {
  const key = String(apiKey || '').trim()
  if (!key) throw new Error('没有拿到 ApiKey')
  const data = await xfFetch('/mall/listV2?page=1&size=100', { token: key })
  const rows = data?.result?.Datas || data?.result?.Data || []
  const row = rows.find((item) => String(item?.token || '').trim() === key) || null
  return {
    token: key,
    shopId: String(row?.shop_id || row?.id || ''),
    shopName: row?.shop_name || '',
    authorizeCode: row?.authorize_code || '',
    expire: String(row?.app_expires_in || '').replace(/\s*\([^)]*\)\s*$/, ''),
    appType: row?.app_type_val || '',
  }
}

/** 从用户粘贴的内容里取 loginCode：支持整条回调链接，也支持只贴 code */
export function parseXfAuthCode(text) {
  const raw = String(text || '').trim()
  if (!raw) return ''
  const fromUrl = raw.match(/[?&]loginCode=([A-Za-z0-9_-]+)/i) || raw.match(/loginCode["'\s:=]+([A-Za-z0-9_-]+)/i)
  if (fromUrl) return fromUrl[1]
  if (/^[A-Za-z0-9_-]{8,}$/.test(raw)) return raw
  return ''
}

/** 用授权回调里的 loginCode 换店铺 token（POST /login）。手动粘贴授权结果时走这里。 */
export async function exchangeXfLoginCode(loginCode) {
  const code = String(loginCode || '').trim()
  if (!code) throw new Error('没有拿到 loginCode')
  const data = await xfFetch('/login', { method: 'POST', body: { loginCode: code } })
  const user = data?.result?.user || data?.result?.User || null
  if (!user?.token) throw new Error(data?.msg || 'loginCode 换不到店铺 token，可能已经过期')
  return {
    token: String(user.token),
    shopId: String(user.shop_id ?? user.shopId ?? ''),
    shopName: user.shop_name || user.shopName || '',
    authorizeCode: user.authorize_code || user.authorizeCode || '',
    expire: String(user.app_expire_time || user.appExpireTime || '').replace(/\s*\([^)]*\)\s*$/, ''),
    appType: user.app_type_val || user.appTypeVal || '',
  }
}

export async function xfTokenWorks(token) {
  if (!token) return false
  try {
    const data = await xfFetch('/mall/rightsInfo?getScore=true', { token })
    return data?.success === true || data?.code === 0
  } catch {
    return false
  }
}

function appendForm(payload, key, value) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => payload.append(`${key}[${index}]`, item == null ? '' : String(item)))
    return
  }
  payload.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value))
}

export async function xfCall(path, { method = 'GET', token, query, body } = {}) {
  const shop = readXfShop()
  const useToken = token || shop?.token || ''
  if (!useToken) throw new Error('还没有晓风店铺，请先在接入配置里授权')
  const params = new URLSearchParams()
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.append(key, String(value))
  })
  const search = params.toString()
  const url = `/xf-dy${path.startsWith('/') ? path : `/${path}`}${search ? `${path.includes('?') ? '&' : '?'}${search}` : ''}`
  const headers = { token: useToken, Accept: 'application/json' }
  let payload
  if (body && method !== 'GET') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
    payload = new URLSearchParams()
    Object.entries(body).forEach(([key, value]) => {
      if (value !== undefined && value !== null) appendForm(payload, key, value)
    })
  }
  const response = await fetch(url, { method, headers, body: payload })
  const data = await response.json().catch(() => ({}))
  if (!response.ok && !data.msg) throw new Error(`晓风接口失败（${response.status}）`)
  return data
}

export function xfPage(data) {
  const result = data?.result && typeof data.result === 'object' ? data.result : {}
  const nested = result.Data && typeof result.Data === 'object' && !Array.isArray(result.Data) ? result.Data : null
  const raw = result.Datas
    ?? (Array.isArray(result.Data) ? result.Data : null)
    ?? nested?.itemList
    ?? nested?.Datas
    ?? result.list
    ?? data?.list
  const rows = Array.isArray(raw) ? raw : []
  const total = Number(result.TotalNum ?? nested?.TotalNum ?? result.total ?? rows.length) || 0
  const success = data?.success === true || data?.code === 0 || data?.code === 200
  return { success, msg: data?.msg || '', rows, total, result }
}

export function xfPublic(value) {
  if (Array.isArray(value)) return value.map(xfPublic)
  if (!value || typeof value !== 'object') return value
  const out = {}
  Object.entries(value).forEach(([key, item]) => {
    if (key === 'token') return
    out[key] = xfPublic(item)
  })
  return out
}

export function yuan(cents) {
  const value = Number(cents)
  if (!Number.isFinite(value)) return ''
  return (value / 100).toFixed(2)
}

export function priceText(row) {
  const min = yuan(row?.MinPrice)
  const max = yuan(row?.MaxPrice)
  if (!min) return ''
  return !max || min === max ? min : `${min} - ${max}`
}

export function catText(row) {
  const names = row?.CatNames
  if (Array.isArray(names)) return names.filter(Boolean).join(' / ')
  return names || ''
}
