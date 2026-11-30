import { computed, ref } from 'vue'
import { readXfShop, saveXfShop, xfCall, xfPage } from '@/api/xf.js'
import { useConnectionStore } from '@/store/connection.js'

const shops = ref([])
const currentId = ref('')
const ready = ref(false)
const tokenState = ref('none')
const tokenMessage = ref('')
let pending = null

function shopKey(shop) {
  return String(shop?.id || shop?.shop_id || '')
}

function savedShop() {
  const saved = readXfShop()
  if (!saved?.token) return null
  return {
    id: saved.shopId,
    shop_id: saved.shopId,
    shop_name: saved.shopName,
    token: saved.token,
    authorize_code: saved.authorizeCode,
    app_expires_in: saved.expire,
  }
}

async function load() {
  const saved = readXfShop()
  if (!saved?.token) {
    shops.value = []
    currentId.value = ''
    ready.value = false
    tokenState.value = 'none'
    tokenMessage.value = '晓风还没授权'
    useConnectionStore().openConnect('xf', { why: tokenMessage.value })
    throw new Error(tokenMessage.value)
  }
  const rights = await xfCall('/mall/rightsInfo?getScore=true', { token: saved.token })
  const rightsOk = rights?.success === true || rights?.code === 0
  tokenState.value = rightsOk ? 'ok' : 'bad'
  tokenMessage.value = rightsOk ? '晓风已认这个店铺 token' : (rights?.msg || '晓风没有认这个店铺 token')
  if (!rightsOk) {
    useConnectionStore().openConnect('xf', { why: tokenMessage.value })
    throw new Error(tokenMessage.value)
  }
  let rows = []
  try {
    const data = await xfCall('/mall/listV2', { token: saved.token, query: { page: 1, size: 100 } })
    const page = xfPage(data)
    if (data?.success === false) throw new Error(data.msg || '店铺列表没有返回')
    rows = page.rows
  } catch (error) {
    rows = []
    tokenMessage.value = `权益接口可用。店铺列表：${error.message}`
  }
  if (!rows.length) rows = [savedShop()]
  shops.value = rows
  const current = rows.find((item) => item.token === saved.token) || rows[0]
  if (!currentId.value || !rows.some((item) => shopKey(item) === currentId.value)) {
    currentId.value = shopKey(current)
  }
  ready.value = true
}

export function useXfShop() {
  const current = computed(() => shops.value.find((item) => shopKey(item) === currentId.value) || savedShop())

  function token() {
    return current.value?.token || readXfShop()?.token || ''
  }

  async function ensure(force = false) {
    if (ready.value && !force) return
    if (pending && !force) return pending
    pending = load().finally(() => {
      pending = null
    })
    return pending
  }

  function select(id) {
    currentId.value = String(id)
    const shop = shops.value.find((item) => shopKey(item) === currentId.value)
    if (!shop?.token) return
    saveXfShop({
      token: shop.token,
      shopId: String(shop.shop_id || shop.id || ''),
      shopName: shop.shop_name || '',
      authorizeCode: shop.authorize_code || '',
      expire: shop.app_expires_in || '',
    })
  }

  function get(path, query, shopToken) {
    return xfCall(path, { token: shopToken || token(), query })
  }

  function post(path, body, shopToken) {
    return xfCall(path, { method: 'POST', token: shopToken || token(), body })
  }

  return { shops, current, currentId, ready, tokenState, tokenMessage, ensure, select, get, post, token }
}
