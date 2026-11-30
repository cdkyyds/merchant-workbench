import { reactive } from 'vue'

/** 当前页面店铺勾选。AI 和操作日志都读这里，不拿店铺列表的第一家当默认。 */
export const pageShop = reactive({
  ids: [],
  shops: [],
})

export function rememberShops(shops) {
  pageShop.shops = (shops || []).map((shop) => ({
    shopId: String(shop.shopId || ''),
    shopName: String(shop.shopName || ''),
  })).filter((shop) => shop.shopId)
}

export function shopById(id) {
  const key = String(id || '')
  if (!key) return null
  return pageShop.shops.find((shop) => shop.shopId === key) || null
}
