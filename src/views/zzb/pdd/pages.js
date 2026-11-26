const shop = { key: 'shopId', label: '店铺', type: 'shop' }
const goodsIds = { key: 'goodsIds', label: '商品ID', type: 'ids', placeholder: '多个用逗号或换行' }
const keyword = { key: 'keyword', label: '关键词', placeholder: '商品名称或ID' }

function opt(labels) {
  return labels.map((item) => (typeof item === 'string' ? { label: item, value: item } : item))
}

export const pddPages = [
  {
    id: 'pdd-shops',
    menu: '拼多多商品优化',
    section: '店铺管理',
    title: '店铺列表',
    tool: 'list_pdd_shops_detail',
    fields: [
      { key: 'keyword', label: '店铺信息', placeholder: '店铺名称或店铺ID' },
      { key: 'status', label: '登录状态', type: 'select', options: opt([{ label: '全部', value: 'all' }, { label: '在线', value: 'online' }, { label: '离线', value: 'offline' }]) },
      { key: 'featureStatus', label: '功能包', type: 'select', options: opt([{ label: '全部', value: 'all' }, { label: '有效', value: 'valid' }, { label: '失效', value: 'expired' }]) },
      { key: 'groupName', label: '分组名' },
    ],
    buttons: [{ label: '搜索', tool: 'list_pdd_shops_detail' }],
    rowActions: [
      { label: '打开后台', tool: 'open_pdd_shop_backend', args: (row) => ({ shopId: row.shopId }) },
      { label: '登录', tool: 'open_pdd_shop_backend', args: (row) => ({ shopId: row.shopId, relogin: true }) },
    ],
  },
  {
    id: 'pdd-assets',
    menu: '拼多多商品优化',
    section: '店铺管理',
    title: '店铺资产',
    fields: [shop],
    buttons: [{ label: '查询', tool: 'get_pdd_store_assets' }],
  },
  {
    id: 'pdd-stats',
    menu: '拼多多商品优化',
    section: '店铺管理',
    title: '店铺统计',
    fields: [
      shop,
      { key: 'dateRange', label: '日期', type: 'select', options: opt([{ label: '今日', value: 'today' }, { label: '昨日', value: 'yesterday' }, { label: '近7日', value: 'last7' }, { label: '近30日', value: 'last30' }]) },
    ],
    buttons: [{ label: '查询', tool: 'get_pdd_shop_statistics' }],
  },
  {
    id: 'pdd-coupon',
    menu: '拼多多商品优化',
    section: '活动营销',
    title: '商品立减券',
    fields: [
      shop,
      { key: 'status', label: '券状态', type: 'select', options: opt([{ label: '生效中', value: 'active' }, { label: '已结束', value: 'ended' }, { label: '待激活', value: 'pending' }, { label: '全部', value: 'all' }]) },
      keyword,
      { key: 'goodsIds', label: '商品ID导入', type: 'ids', search: true, placeholder: '多个用逗号或换行，只加载这些商品' },
      { key: 'batchSns', label: '券批次号', type: 'ids', placeholder: '结束券时填写 batch_sn' },
      { key: 'action', label: '操作', type: 'select', options: opt([{ label: '创建', value: 'create' }, { label: '结束', value: 'close' }, { label: '增加发行量', value: 'add_quantity' }]) },
      { key: 'saleType', label: '优惠方式', type: 'select', options: opt([{ label: '官方推荐', value: 'recommend' }, { label: '立减', value: 'amount' }, { label: '折扣', value: 'discount' }]) },
      { key: 'discountValue', label: '面值', type: 'number', placeholder: '立减元或折扣' },
    ],
    buttons: [
      { label: '查询券', tool: 'list_pdd_coupons' },
      { label: '加载商品', tool: 'list_pdd_coupon_goods' },
      { label: '不可开券商品', tool: 'list_pdd_disabled_coupon_goods' },
      { label: '预览', tool: 'preview_pdd_coupon_action', confirm: 'confirm_pdd_coupon_action', task: 'get_pdd_coupon_task' },
    ],
  },
  {
    id: 'pdd-limit',
    menu: '拼多多商品优化',
    section: '活动营销',
    title: '限时限量购',
    fields: [
      shop,
      { key: 'status', label: '活动状态', type: 'select', options: opt([{ label: '进行中', value: 'active' }, { label: '未开始', value: 'upcoming' }, { label: '已结束', value: 'ended' }, { label: '全部', value: 'all' }]) },
      { key: 'activityType', label: '活动类型', type: 'select', options: opt([{ label: '限量促销', value: 'quantity_promo' }, { label: '限时促销', value: 'time_promo' }]) },
      goodsIds,
      { key: 'promoMode', label: '优惠模式', type: 'select', options: opt([{ label: '折扣', value: 'discount' }, { label: '减价', value: 'amount' }]) },
      { key: 'discountValue', label: '折扣或减价', type: 'number' },
      { key: 'quantity', label: '限量件数', type: 'number' },
      { key: 'items', label: '结束活动', type: 'json', placeholder: '[{"activityId":"","goodsId":""}]' },
    ],
    buttons: [
      { label: '查询活动', tool: 'list_pdd_marketing_activities' },
      { label: '可选商品', tool: 'list_pdd_activity_goods' },
      { label: '预览创建', tool: 'preview_pdd_activity_create', confirm: 'confirm_pdd_activity_create', task: 'get_pdd_activity_create_task', build: 'activityStage' },
      { label: '预览结束', tool: 'preview_pdd_activity_stop', confirm: 'confirm_pdd_activity_stop', task: 'get_pdd_activity_task' },
    ],
  },
  {
    id: 'pdd-sale',
    menu: '拼多多商品优化',
    section: '商品管理',
    title: '批量上下架',
    fields: [
      shop,
      { key: 'status', label: '商品状态', type: 'select', options: opt([{ label: '在售', value: 'on_sale' }, { label: '下架', value: 'off_sale' }, { label: '售罄', value: 'sold_out' }]) },
      keyword,
      goodsIds,
    ],
    buttons: [
      { label: '查询', tool: 'list_pdd_goods' },
      { label: '预览上架', tool: 'preview_pdd_goods_sale', extra: { action: 'on_sale' }, confirm: 'confirm_pdd_goods_sale', task: 'get_pdd_goods_sale_task' },
      { label: '预览下架', tool: 'preview_pdd_goods_sale', extra: { action: 'off_sale' }, confirm: 'confirm_pdd_goods_sale', task: 'get_pdd_goods_sale_task' },
    ],
  },
  {
    id: 'pdd-delete',
    menu: '拼多多商品优化',
    section: '商品管理',
    title: '批量删除',
    fields: [
      shop,
      { key: 'source', label: '来源', type: 'select', options: opt([{ label: '普通商品', value: 'goods' }, { label: '草稿类', value: 'draft' }]) },
      { key: 'status', label: '草稿状态', type: 'select', options: opt([{ label: '草稿箱', value: 'draft' }, { label: '发布中', value: 'publishing' }, { label: '已驳回', value: 'rejected' }]) },
      { key: 'onSalePolicy', label: '在售处理', type: 'select', options: opt([{ label: '跳过在售', value: 'skip' }, { label: '先下架再删', value: 'off_sale_and_delete' }]) },
      goodsIds,
    ],
    buttons: [
      { label: '查询草稿', tool: 'list_pdd_draft_goods' },
      { label: '预览删除', tool: 'preview_pdd_goods_delete', confirm: 'confirm_pdd_goods_delete', task: 'get_pdd_goods_delete_task', danger: true },
    ],
  },
  {
    id: 'pdd-price',
    menu: '拼多多商品优化',
    section: '商品管理',
    title: '批量改价',
    fields: [
      shop,
      goodsIds,
      { key: 'mode', label: '改价方式', type: 'select', options: opt([{ label: '统一新价', value: 'uniform' }, { label: '公式', value: 'formula' }, { label: '改小数', value: 'decimal' }]) },
      { key: 'newPrice', label: '新价格', type: 'number' },
      { key: 'decimal', label: '小数位', placeholder: '如 99' },
      { key: 'skuRange', label: 'SKU范围', type: 'select', options: opt([{ label: '全部', value: 'all' }, { label: '最高价', value: 'highest' }, { label: '最低价', value: 'lowest' }]) },
    ],
    buttons: [{ label: '预览改价', tool: 'preview_pdd_goods_price', confirm: 'confirm_pdd_goods_price', task: 'get_pdd_goods_price_task' }],
  },
  {
    id: 'pdd-title',
    menu: '拼多多商品优化',
    section: '商品管理',
    title: '批量改标题',
    fields: [
      shop,
      goodsIds,
      { key: 'targetType', label: '修改对象', type: 'select', options: opt([{ label: '商品标题', value: 'goods' }, { label: 'SKU规格名', value: 'sku' }]) },
      { key: 'titleSearch', label: '替换关键词', placeholder: '被替换的词' },
      { key: 'titleReplace', label: '替换为', placeholder: '可留空' },
      { key: 'titlePrefix', label: '标题前缀' },
      { key: 'titleSuffix', label: '标题后缀' },
      { key: 'titleRemove', label: '删除关键词', placeholder: '多个词用空格分隔' },
    ],
    buttons: [{ label: '预览', tool: 'preview_pdd_goods_title', confirm: 'confirm_pdd_goods_title', task: 'get_pdd_goods_title_task' }],
  },
  {
    id: 'pdd-image',
    menu: '拼多多商品优化',
    section: '商品管理',
    title: '批量改图',
    fields: [
      shop,
      goodsIds,
      { key: 'action', label: '主图操作', type: 'select', options: opt([{ label: '替换', value: 'replace' }, { label: '删除', value: 'delete' }, { label: '对调', value: 'swap' }]) },
      { key: 'position', label: '主图序号', type: 'number', placeholder: '替换或删除的第几张，1 起' },
      { key: 'swapFrom', label: '对调从', type: 'number' },
      { key: 'swapTo', label: '对调到', type: 'number' },
      { key: 'image', label: '新图片', placeholder: '图片链接或本地路径' },
    ],
    buttons: [
      { label: '预览主图', tool: 'preview_pdd_goods_main_pic', confirm: 'confirm_pdd_goods_image_task', task: 'get_pdd_goods_image_task' },
      { label: '预览SKU图', tool: 'preview_pdd_goods_sku_pic', extra: { action: 'replace_all' }, confirm: 'confirm_pdd_goods_image_task', task: 'get_pdd_goods_image_task' },
    ],
  },
  {
    id: 'pdd-label',
    menu: '拼多多商品优化',
    section: '商品管理',
    title: '批量标签图',
    fields: [
      shop,
      goodsIds,
      { key: 'image', label: '标签图', placeholder: '图片链接，多张用换行' },
      { key: 'foodLicenseNo', label: '食品许可证', placeholder: 'SC 加 14 位数字，可留空' },
    ],
    buttons: [
      { label: '查询要求', tool: 'get_pdd_label_pic_rules' },
      { label: '预览', tool: 'preview_pdd_goods_label_pic', confirm: 'confirm_pdd_goods_image_task', task: 'get_pdd_goods_image_task', build: 'labelImages' },
    ],
  },
  {
    id: 'pdd-clear',
    menu: '拼多多商品优化',
    section: '商品管理',
    title: '清理无流量',
    fields: [
      shop,
      { key: 'flowCycle', label: '流量周期', type: 'select', options: opt([{ label: '昨天', value: 'yesterday' }, { label: '近7天', value: 'last7' }, { label: '近30天', value: 'last30' }]) },
      { key: 'status', label: '商品来源', type: 'select', options: opt([{ label: '售卖中', value: 'on_sale' }, { label: '已下架', value: 'off_sale' }]) },
      { key: 'maxPageViews', label: '浏览量不高于', type: 'number' },
      { key: 'maxTotalSales', label: '总销量不高于', type: 'number' },
    ],
    buttons: [
      { label: '开始分析', tool: 'start_pdd_no_traffic_analysis', task: 'get_pdd_no_traffic_analysis' },
      { label: '预览下架', tool: 'preview_pdd_goods_sale', extra: { action: 'off_sale' }, confirm: 'confirm_pdd_goods_sale', task: 'get_pdd_goods_sale_task' },
      { label: '预览删除', tool: 'preview_pdd_goods_delete', confirm: 'confirm_pdd_goods_delete', task: 'get_pdd_goods_delete_task', danger: true },
    ],
  },
  {
    id: 'video-data',
    menu: '多多视频',
    section: '多多视频',
    title: '视频数据',
    fields: [
      shop,
      { key: 'dateRange', label: '时间', type: 'select', options: opt([{ label: '1天', value: '1d' }, { label: '近7日', value: '7d' }, { label: '近30天', value: '30d' }]) },
      { key: 'statType', label: '视频类型', type: 'select', options: opt([{ label: '全部', value: 'all' }, { label: '商家视频', value: 'merchant' }, { label: '达人视频', value: 'talent' }]) },
    ],
    buttons: [{ label: '查询', tool: 'get_pdd_video_stats' }],
  },
  {
    id: 'video-manage',
    menu: '多多视频',
    section: '多多视频',
    title: '视频管理',
    fields: [
      shop,
      { key: 'tab', label: '列表', type: 'select', options: opt([{ label: '内容视频', value: 'content' }, { label: '待审核讲解', value: 'review' }, { label: '带货视频', value: 'goods' }]) },
      { key: 'feedIds', label: '视频ID', type: 'ids', placeholder: '删除时填写 feedId' },
    ],
    buttons: [
      { label: '查询', tool: 'list_pdd_videos' },
      { label: '提交审核', tool: 'preview_pdd_video_manage', dialog: 'videoReview' },
      { label: '预览删除', tool: 'preview_pdd_video_manage', extra: { action: 'delete_video' }, confirm: 'confirm_pdd_video_manage', task: 'get_pdd_video_manage_task', danger: true },
    ],
  },
  {
    id: 'car-click',
    menu: '拼多多直通车',
    section: '直通车',
    title: '一键推广',
    fields: [
      shop,
      keyword,
      goodsIds,
      { key: 'bidType', label: '出价', type: 'select', options: opt([{ label: '目标投产比', value: '1' }, { label: '成交出价', value: '2' }]) },
      { key: 'bidValue', label: '出价数值', type: 'number', placeholder: '不填用平台推荐' },
    ],
    buttons: [
      { label: '推荐商品', tool: 'list_pdd_recommend_promotion_goods' },
      { label: '预览创建', tool: 'preview_pdd_promotion_create', confirm: 'confirm_pdd_promotion_create', task: 'get_pdd_promotion_create_task', build: 'bidTypeNumber' },
    ],
  },
  {
    id: 'car-trust',
    menu: '拼多多直通车',
    section: '直通车',
    title: '全店托管',
    fields: [
      shop,
      { key: 'listType', label: '商品', type: 'select', options: opt([{ label: '已托管', value: 'managed' }, { label: '未托管', value: 'unmanaged' }]) },
      keyword,
      { key: 'action', label: '操作', type: 'select', options: opt([{ label: '改配置', value: 'update_config' }, { label: '添加商品', value: 'add_goods' }, { label: '开启', value: 'start' }, { label: '暂停', value: 'pause' }, { label: '删除', value: 'delete' }]) },
      goodsIds,
      { key: 'adIds', label: '推广ID', type: 'ids' },
      { key: 'maxCost', label: '日限额', type: 'number' },
      { key: 'planTargetRoi', label: '目标ROI', type: 'number' },
    ],
    buttons: [
      { label: '查询', tool: 'get_pdd_trusteeship_info' },
      { label: '预览', tool: 'preview_pdd_trusteeship_action', confirm: 'confirm_pdd_trusteeship_action', task: 'get_pdd_trusteeship_task' },
    ],
  },
  {
    id: 'car-limit',
    menu: '拼多多直通车',
    section: '直通车',
    title: '限流解除',
    fields: [shop, keyword, { key: 'adIds', label: '推广ID', type: 'ids' }],
    buttons: [
      { label: '查询限流', tool: 'list_pdd_throttled_plans' },
      { label: '预览解除', tool: 'preview_pdd_unthrottle', confirm: 'confirm_pdd_unthrottle', task: 'get_pdd_unthrottle_task' },
    ],
  },
  {
    id: 'car-creative',
    menu: '拼多多直通车',
    section: '直通车',
    title: '图片投放',
    fields: [
      shop,
      { key: 'adIds', label: '推广ID', type: 'ids' },
      { key: 'images', label: '图片', type: 'ids', placeholder: '图片链接，一行一个' },
    ],
    buttons: [
      { label: '素材库', tool: 'list_pdd_creative_library' },
      { label: '预览投放', tool: 'preview_pdd_creative_delivery', extra: { action: 'bind' }, confirm: 'confirm_pdd_creative_delivery', task: 'get_pdd_creative_delivery_task' },
    ],
  },
  {
    id: 'car-manage',
    menu: '拼多多直通车',
    section: '直通车',
    title: '推广管理',
    fields: [
      shop,
      keyword,
      { key: 'adStatus', label: '状态', type: 'select', options: opt([{ label: '全部', value: 'all' }, { label: '推广中', value: 'running' }, { label: '已暂停', value: 'paused' }]) },
      { key: 'dateRange', label: '日期', type: 'select', options: opt([{ label: '今日', value: 'today' }, { label: '昨日', value: 'yesterday' }, { label: '近7日', value: 'last7' }, { label: '近30日', value: 'last30' }]) },
      { key: 'adIds', label: '推广ID', type: 'ids' },
      { key: 'action', label: '操作', type: 'select', options: opt([{ label: '开启', value: 'start' }, { label: '暂停', value: 'pause' }, { label: '删除', value: 'delete' }, { label: '改日限额', value: 'update_budget' }, { label: '改出价', value: 'update_bid' }]) },
      { key: 'maxCost', label: '日限额', type: 'number' },
      { key: 'bidValue', label: '出价', type: 'number' },
    ],
    buttons: [
      { label: '查询', tool: 'list_pdd_promotion_plans' },
      { label: '预览操作', tool: 'preview_pdd_promotion_manage', confirm: 'confirm_pdd_promotion_manage', task: 'get_pdd_promotion_manage_task' },
    ],
  },
  {
    id: 'car-monitor',
    menu: '拼多多直通车',
    section: '直通车',
    title: '推广监控',
    fields: [
      shop,
      { key: 'monitorName', label: '监控名称' },
      goodsIds,
      { key: 'rules', label: '触发条件', type: 'json', placeholder: '[{"key":"spend","rule":">","value":10}]' },
      { key: 'actions', label: '执行动作', type: 'json', placeholder: '[{"key":"stopPlan"}]' },
      { key: 'monitorId', label: '监控ID', placeholder: '暂停、删除或编辑时填写' },
      { key: 'monitorAction', label: '任务操作', type: 'select', options: opt([{ label: '暂停', value: 'pause' }, { label: '恢复', value: 'resume' }, { label: '重置进度', value: 'reset' }, { label: '删除', value: 'delete' }]) },
    ],
    buttons: [
      { label: '查询', tool: 'list_pdd_promotion_monitors' },
      { label: '创建', tool: 'create_pdd_promotion_monitor' },
      { label: '编辑监控', tool: 'update_pdd_promotion_monitor', dialog: 'monitorEdit' },
      { label: '改状态', tool: 'update_pdd_promotion_monitor_status', build: 'monitorAction' },
    ],
  },
  {
    id: 'car-flow',
    menu: '推广数据',
    section: '推广数据',
    title: '推广流水',
    fields: [shop],
    buttons: [{ label: '查询', tool: 'get_pdd_promotion_flow' }],
  },
  {
    id: 'car-report',
    menu: '推广数据',
    section: '推广数据',
    title: '推广统计',
    fields: [shop],
    buttons: [{ label: '查询', tool: 'get_pdd_promotion_report' }],
  },
  {
    id: 'car-profit',
    menu: '拼多多直通车',
    section: '直通车',
    title: '盈亏计算器',
    fields: [],
    buttons: [{ label: '计算', tool: 'calc_pdd_profit_and_loss' }],
  },
]

export function pddPageById(id) {
  return pddPages.find((item) => item.id === id) || pddPages[0]
}

export const pddMenus = []
for (const page of pddPages) {
  let card = pddMenus.find((item) => item.title === page.menu)
  if (!card) {
    card = { id: page.menu, platform: 'pdd', title: page.menu, tone: 'pdd', sections: [] }
    pddMenus.push(card)
  }
  let section = card.sections.find((item) => item.title === page.section)
  if (!section) {
    section = { title: page.section, items: [] }
    card.sections.push(section)
  }
  section.items.push({ id: page.id, title: page.title, feature: page.id })
}

export const pddFeatures = pddPages.map((page) => ({
  id: page.id,
  group: '拼多多',
  title: page.title,
  source: 'zzb',
  ready: true,
  needsShop: false,
  panel: page.id,
  tool: page.buttons[0].tool,
  write: page.buttons.some((item) => item.confirm),
  fields: [],
}))
