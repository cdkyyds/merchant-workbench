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

export async function waitXfAuth(state) {
  const response = await fetch(`/xf-dy/wait?state=${encodeURIComponent(state)}`)
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data?.token) throw new Error(data?.msg || '还没有拿到晓风 token')
  return data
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
