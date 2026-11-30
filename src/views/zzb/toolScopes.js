import { pddPages } from '@/views/zzb/pdd/pages.js'

const dyTools = {
  'dy-shops': ['list_dy_shops', 'open_dy_shop_backend', 'authorize_dy_shop_xzb'],
  'dy-orders': ['query_dy_on_sale_orders'],
  'dy-violations': ['query_dy_violation_records', 'operate_dy_violation_goods'],
  'dy-fund': ['get_dy_shop_fund_data', 'withdraw_dy_shop_fund'],
}

const qcTools = {
  'qc-account': ['list_qc_shop_login_status'],
  'qc-plans': ['list_qc_plans'],
  'qc-data': ['get_qc_promotion_data'],
  'qc-overall-plans': ['list_qc_overall_plans'],
  'qc-overall-data': ['get_qc_overall_promotion_data'],
}

const memberTools = {
  'member-info': ['get_member_info'],
  'member-power': ['get_account_power'],
  'member-credit-logs': ['list_credit_logs'],
  'member-power-logs': ['list_power_logs'],
  'member-card-key': ['redeem_card_key'],
}

const PLATFORM_FALLBACK = {
  pdd: ['list_pdd_shops_detail', 'list_pdd_goods', 'list_pdd_coupons'],
  dy: ['list_dy_shops', 'query_dy_on_sale_orders', 'query_dy_violation_records', 'get_dy_shop_fund_data'],
  qc: ['list_qc_shop_login_status', 'list_qc_plans', 'get_qc_promotion_data'],
  member: ['get_member_info', 'get_account_power', 'list_credit_logs', 'list_power_logs'],
}

function toolsOfPddPage(page) {
  const names = new Set()
  if (page.tool) names.add(page.tool)
  for (const button of page.buttons || []) {
    if (button.tool) names.add(button.tool)
    if (button.confirm) names.add(button.confirm)
    if (button.task) names.add(button.task)
  }
  for (const action of page.rowActions || []) {
    if (action.tool) names.add(action.tool)
  }
  // 列表页顺带可用的商品查询，方便“先查再操作”
  if ([...names].some((name) => name.startsWith('preview_pdd_goods_'))) {
    names.add('list_pdd_goods')
    names.add('list_pdd_draft_goods')
  }
  return [...names]
}

const pddToolMap = new Map(pddPages.map((page) => [page.id, toolsOfPddPage(page)]))

const SHOP_LIST_TOOL = {
  pdd: 'list_pdd_shops_detail',
  dy: 'list_dy_shops',
  qc: 'list_qc_shop_login_status',
}

function withShopList(platform, names) {
  const extra = SHOP_LIST_TOOL[platform]
  if (!extra || names.includes(extra)) return names
  return [...names, extra]
}

export function toolsForPage(platform, feature) {
  if (platform === 'pdd') return withShopList(platform, pddToolMap.get(feature) || PLATFORM_FALLBACK.pdd)
  if (platform === 'dy') return withShopList(platform, dyTools[feature] || PLATFORM_FALLBACK.dy)
  if (platform === 'qc') return withShopList(platform, qcTools[feature] || PLATFORM_FALLBACK.qc)
  if (platform === 'member') return memberTools[feature] || PLATFORM_FALLBACK.member
  return []
}

export function primaryToolOfPage(platform, feature) {
  const list = toolsForPage(platform, feature)
  return list.find((name) => /^(list_|get_|query_)/.test(name)) || ''
}
