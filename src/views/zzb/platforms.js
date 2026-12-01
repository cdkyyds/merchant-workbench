import { features } from '@/views/catalog.js'
import { pddMenus } from '@/views/zzb/pdd/pages.js'

const SHOP_TOOLS = new Set(['list_dy_shops', 'list_qc_shop_login_status'])

export const platforms = [
  {
    id: 'dy',
    title: '抖店',
    shopTool: 'list_dy_shops',
    groups: ['抖店'],
  },
  {
    id: 'qc',
    title: '千川',
    shopTool: 'list_qc_shop_login_status',
    groups: ['千川'],
  },
  {
    id: 'member',
    title: '会员',
    shopTool: '',
    groups: ['会员'],
  },
  {
    id: 'pdd',
    title: '拼多多',
    shopTool: 'list_pdd_shops',
    groups: ['拼多多'],
  },
]

export const zzbMenus = [
  {
    id: 'dy',
    title: '抖店商品优化',
    tone: 'dy',
    sections: [
      {
        title: '店铺管理',
        items: [
          { id: 'dy-shops', title: '店铺管理' },
          { id: 'dy-orders', title: '售中管理', feature: 'dy-orders' },
          { id: 'dy-violations', title: '违规管理', feature: 'dy-violations' },
        ],
      },
      {
        title: '数据分析',
        items: [
          { id: 'dy-fund', title: '资金数据', feature: 'dy-fund' },
        ],
      },
    ],
  },
  {
    id: 'qc',
    title: '千川超级商品卡',
    tone: 'dy',
    sections: [
      {
        title: '全域推广',
        items: [
          { id: 'qc-account', title: '账号管理' },
          { id: 'qc-plans', title: '推广管理', feature: 'qc-plans' },
          { id: 'qc-data', title: '推广数据', feature: 'qc-data' },
        ],
      },
      {
        title: '千川乘方',
        items: [
          { id: 'qc-overall-plans', title: '乘方管理', feature: 'qc-overall-plans' },
          { id: 'qc-overall-data', title: '乘方数据', feature: 'qc-overall-data' },
        ],
      },
    ],
  },
  {
    id: 'member',
    title: '会员',
    tone: 'member',
    sections: [
      {
        title: '账户',
        items: [
          { id: 'member-info', title: '会员信息', feature: 'member-info' },
          { id: 'member-power', title: '算力余额', feature: 'member-power' },
          { id: 'member-credit-logs', title: '积分日志', feature: 'member-credit-logs' },
          { id: 'member-power-logs', title: '算力日志', feature: 'member-power-logs' },
          { id: 'member-card-key', title: '卡密兑换', feature: 'member-card-key' },
        ],
      },
    ],
  },
  ...pddMenus,
]

export function platformById(id) {
  return platforms.find((item) => item.id === id) || platforms[0]
}

export function platformOfFeature(id) {
  const feature = features.find((item) => item.id === id)
  if (!feature) return 'dy'
  return platforms.find((item) => item.groups.includes(feature.group))?.id || 'dy'
}

export const legacyZzbPaths = features
  .filter((item) => item.source === 'zzb')
  .map((item) => item.id)

export function actionsFor(platform) {
  return platform.groups.map((group) => ({
    group,
    items: features.filter((item) => item.group === group && !SHOP_TOOLS.has(item.tool)),
  })).filter((section) => section.items.length)
}

export function readShops(data) {
  const list = data?.data?.rows || data?.data?.list || data?.rows || data?.list || []
  if (!Array.isArray(list)) return []
  return list.map((row) => {
    const shopId = String(row.店铺ID || row.shopId || row.id || '').trim()
    const qcName = String(row.qcShopName || '').trim()
    const shopName = qcName || String(row.店铺名称 || row.shopName || '').trim()
    const loginStatus = row.loginStatus === 'cached_online' ? '在线' : row.loginStatus === 'cached_offline' ? '离线' : ''
    const status = String(row.登录状态 || row.statusTitle || loginStatus || (row.status === 1 ? '在线' : row.status === -1 ? '离线' : '') || '').trim()
    const pack = String(row.功能包状态 || row.featurePackStatus || '').trim()
    const auth = String(row.至尊宝上货授权状态 || '').trim()
    const aavid = String(row.aavid || '').trim()
    return {
      key: aavid || shopId || shopName,
      shopId,
      shopName,
      status,
      aavid,
      pack,
      auth,
    }
  }).filter((shop) => shop.key)
}

export function shopArgs(platform, shop) {
  if (!shop) return {}
  if (platform.id === 'qc') {
    if (shop.aavid) return { aavid: shop.aavid }
    if (shop.shopName) return { keyword: shop.shopName }
    return {}
  }
  const args = {}
  if (shop.shopId) args.shopId = shop.shopId
  if (shop.shopName) args.shopName = shop.shopName
  return args
}

const SHOP_FIELDS = new Set(['shopId', 'shopName', 'keyword'])

export function extraFields(feature) {
  return (feature?.fields || []).filter((field) => !SHOP_FIELDS.has(field.key))
}
