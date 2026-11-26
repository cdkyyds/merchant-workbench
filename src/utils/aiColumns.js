// 页面有 data-key 时直接读页面表头；这里只做页面没有标记时的兜底。
const TOKENS = {
  shop: '店铺', mall: '店铺', goods: '商品', name: '名称', id: 'ID', status: '状态',
  login: '登录', open: '开店', time: '时间', category: '类目', group: '分组',
  pack: '功能包', through: '直通车', train: '直通车', on: '', sale: '在售',
  quantity: '库存', stock: '库存', price: '价格', yuan: '元', min: '最低', max: '最高',
  activity: '活动', market: '参考', discount: '折扣', range: '区间', batch: '批次',
  sn: '编号', coupon: '券', amount: '金额', init: '发行', taken: '已领取',
  valid: '有效期', start: '开始', end: '结束', type: '类型', result: '结果',
  message: '说明', reason: '原因', sold: '销量', pv: '浏览量', pay: '支付',
  ordr: '订单', qty: '件数', fav: '收藏', cnt: '数', amt: '金额', ad: '推广',
  bid: '出价', cost: '限额', spend: '花费', order: '成交', roi: 'ROI',
  impression: '曝光', click: '点击', monitor: '监控', count: '数量',
  handled: '已处理', rule: '规则', rules: '规则', action: '动作', actions: '动作',
  modify: '更新', image: '图片', food: '食品', license: '许可证', no: '编号',
  progress: '进度', total: '总', matched: '命中', feed: '视频', title: '标题',
  video: '视频', can: '可', delete: '删除', commit: '草稿', out: '外部',
  before: '原', after: '新', filtered: '不可用', text: '文案', url: '链接',
  online: '在线', offline: '离线', days: '天数', num: '数量', state: '状态',
}

const OVERRIDES = {
  category: '主营类目',
  quantity: '库存',
  onSale: '在售状态',
  takenQuantity: '已领取',
  validTimeText: '有效期',
  batchName: '券名称',
  batchId: '券ID',
  batchSn: '批次号',
  discountYuan: '优惠金额',
  initQuantity: '发行量',
  beforeName: '原标题',
  afterName: '新标题',
  marketPrice: '参考价',
  activityType: '活动类型',
  filteredReason: '不可开券原因',
  outGoodsSn: '商品编码',
  soldQuantity: '销量',
  goodsPv: '浏览量',
  payOrdrGoodsQty: '支付件数',
  payOrdrCnt: '支付订单',
  payOrdrAmt: '支付金额',
  monitorStartTime: '监控开始时间',
  monitorEndTime: '监控结束时间',
  throughTrainPack: '直通车功能包',
  goodsPack: '商品功能包',
  maxCost: '日限额',
  rules: '触发条件',
  actions: '执行动作',
  handledCount: '已处理',
  goodsCount: '商品数',
  imageCount: '图片数',
  videoCount: '视频数',
  progressText: '进度',
  totalMatched: '命中数',
  feedId: '视频ID',
  priceRangeYuan: '价格区间',
  minGroupPriceYuan: '拼单价',
  maxGroupPriceYuan: '最高拼单价',
  minActivityPriceYuan: '活动价',
  maxActivityPriceYuan: '最高活动价',
  discountRange: '折扣',
}

const STATUS_TEXT = {
  online: '在线', offline: '离线',
  on_sale: '在售', off_sale: '已下架', sold_out: '已售罄',
  valid: '有效', expired: '失效',
  active: '生效中', ended: '已结束', upcoming: '未开始', pending: '待处理',
  running: '进行中', paused: '已暂停', completed: '已完成', failed: '失败',
  draft: '草稿箱', publishing: '发布中', rejected: '已驳回',
  managed: '已托管', unmanaged: '未托管',
}

const HIDDEN_KEYS = new Set(['confirmToken', 'partition', 'skus', 'skuChanges', 'imageList', 'raw'])

export function labelOf(key) {
  if (!key) return ''
  if (OVERRIDES[key]) return OVERRIDES[key]
  const parts = String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[ _-]+/)
    .filter(Boolean)
  return parts.map((part) => TOKENS[part.toLowerCase()] ?? part).join('') || key
}

function textOf(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join('；') || '—'
  if (typeof value === 'object') {
    if (value.status) return STATUS_TEXT[value.status] || String(value.status)
    return JSON.stringify(value)
  }
  if (typeof value === 'string' && STATUS_TEXT[value]) return STATUS_TEXT[value]
  return String(value)
}

export function valueText(value) {
  return textOf(value)
}

export function fallbackColumns(rows) {
  const first = rows?.[0] || {}
  const keys = Object.keys(first).filter((key) => !HIDDEN_KEYS.has(key) && !key.startsWith('_')).slice(0, 6)
  return keys.map((key) => ({
    title: labelOf(key),
    dataIndex: key,
    key,
    ellipsis: true,
    customRender: ({ text }) => textOf(text),
  }))
}
