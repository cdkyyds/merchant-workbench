export const ACTION_LABELS = {
  query: '查询',
  create: '新增',
  update: '修改',
  delete: '删除',
  generate: '生成',
}

export const STATUS_LABELS = {
  pending: '待确认',
  running: '执行中',
  success: '成功',
  partial: '部分失败',
  failed: '失败',
}

const RULES = [
  { test: /pdd_goods_delete/, action: 'delete' },
  { test: /pdd_activity_create/, action: 'create' },
  { test: /no_traffic_analysis/, action: 'query' },
  { test: /pdd_.*clear/, action: 'delete' },
  { test: /^fy_generate/, action: 'generate', unit: '张' },
]

export function metaForTool(name, context = {}) {
  const tool = String(name || '')
  const rule = RULES.find((item) => item.test.test(tool))
  const isQuery = /^(list|get|query|search|read)_/.test(tool) || /_task$/.test(tool)
  return {
    tool,
    action: rule?.action || (isQuery ? 'query' : 'update'),
    unit: rule?.unit || '件商品',
    featureTitle: context.featureTitle || '其他操作',
  }
}

export function buildTitle(meta, count) {
  if (meta.action === 'query') return `查询 ${count || 0} 条`
  if (!count) return meta.featureTitle
  return `${ACTION_LABELS[meta.action] || '操作'} ${count} ${meta.unit}`
}

export function normalizeRows(rows) {
  if (!Array.isArray(rows)) return []
  return rows.slice(0, 100).map((row) => ({
    goodsId: row.goodsId ?? row.goods_id ?? row.outGoodsSn ?? row.shopId ?? row.id ?? '',
    goodsName: row.goodsName ?? row.name ?? row.title ?? row.shopName ?? '',
    before: row.beforeName ?? row.beforePrice ?? row.onSale ?? row.marketPrice ?? row.minGroupPriceYuan ?? row.oldPrice ?? '',
    after: row.afterName ?? row.afterPrice ?? row.result ?? row.priceRangeYuan ?? row.minActivityPriceYuan ?? '',
    result: row.result ?? row.status ?? row.state ?? '',
    message: row.message ?? row.reason ?? row.error ?? '',
    image: row.image ?? row.imageUrl ?? '',
  }))
}

export function countsOf(rows, summary) {
  const list = Array.isArray(rows) ? rows : []
  const failed = Number(summary?.failed ?? list.filter((row) => /失败|failed|error/i.test(String(row.result || row.message || ''))).length)
  const success = Number(summary?.submitted ?? summary?.success ?? list.filter((row) => /成功|success|完成/i.test(String(row.result || ''))).length)
  const total = Number(summary?.total ?? Math.max(list.length, success + failed))
  return {
    itemCount: total,
    successCount: success,
    failedCount: failed,
    unknownCount: Number(summary?.unknown ?? Math.max(0, total - success - failed)),
  }
}

export function statusOf(counts) {
  if (!counts.failedCount && !counts.unknownCount) return 'success'
  if (counts.successCount > 0) return 'partial'
  return 'failed'
}
