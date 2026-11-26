function result(value, unit, description, status) {
  const output = { value: String(value), unit, description }
  if (status) output.status = status
  return output
}

function minimumStatus(value, warning, success) {
  const number = parseFloat(value)
  if (number >= success) return 'success'
  if (number >= warning) return 'warning'
  return 'error'
}

export const formulas = [
  {
    id: 1,
    category: 'gmv',
    title: 'GMV计算',
    expression: 'GMV = 成交单量 × 件单价 = 场观 × UV价值 = 曝光量 × 曝光-成交转化率 × 件单价',
    fields: [
      { key: 'gmv_orders', label: '成交单量', unit: '单', initial: '150' },
      { key: 'gmv_price', label: '件单价', unit: '元', initial: '89.9' },
    ],
    calculate(values) {
      const orders = parseFloat(values.gmv_orders)
      const price = parseFloat(values.gmv_price)
      if (isNaN(orders) || isNaN(price) || orders <= 0 || price <= 0) {
        return { error: '请输入有效的成交单量和件单价' }
      }
      return result((orders * price).toFixed(2), '元', 'GMV（商品交易总额）是衡量电商平台或店铺规模的核心指标。注意：GMV不等于实际收入，需扣除退货、优惠等。')
    },
  },
  {
    id: 2,
    category: 'profit',
    title: '利润计算',
    expression: '利润 = 销售额 - 推广费 - 佣金扣点 - 物流 - 包装',
    fields: [
      { key: 'profit_sales', label: '销售额', unit: '元', initial: '15000' },
      { key: 'profit_promotion', label: '推广费', unit: '元', initial: '3000' },
      { key: 'profit_commission', label: '佣金扣点', unit: '元', initial: '1500' },
      { key: 'profit_logistics', label: '物流费用', unit: '元', initial: '2000' },
      { key: 'profit_packaging', label: '包装费用', unit: '元', initial: '500' },
    ],
    calculate(values) {
      const sales = parseFloat(values.profit_sales) || 0
      const promotion = parseFloat(values.profit_promotion) || 0
      const commission = parseFloat(values.profit_commission) || 0
      const logistics = parseFloat(values.profit_logistics) || 0
      const packaging = parseFloat(values.profit_packaging) || 0
      if (isNaN(sales) || sales < 0) return { error: '请输入有效的销售额' }
      const value = (sales - promotion - commission - logistics - packaging).toFixed(2)
      const profit = parseFloat(value)
      let status = 'success'
      if (profit < 0) status = 'error'
      else if (profit === 0) status = 'warning'
      return result(value, '元', '利润是实际到手的收入，反映了店铺的真实盈利能力。高利润意味着良好的成本控制和高效的运营管理。', status)
    },
  },
  {
    id: 3,
    category: 'conversion',
    title: '转化率计算',
    expression: '转化率 = 订单数 ÷ 访客数 × 100%',
    fields: [
      { key: 'conversion_orders', label: '订单数', unit: '单', initial: '45' },
      { key: 'conversion_visitors', label: '访客数', unit: '人', initial: '1500' },
    ],
    calculate(values) {
      const orders = parseFloat(values.conversion_orders)
      const visitors = parseFloat(values.conversion_visitors)
      if (isNaN(orders) || isNaN(visitors) || visitors <= 0) return { error: '请输入有效的订单数和访客数' }
      if (orders > visitors) return { error: '订单数不能超过访客数' }
      const value = (orders / visitors * 100).toFixed(2)
      return result(value, '%', '转化率是电商运营的核心指标。行业平均转化率约为1-3%，优秀店铺可达5%以上。高转化率意味着产品吸引力强，页面优化好。', minimumStatus(value, 1, 3))
    },
  },
  {
    id: 4,
    category: 'gmv',
    title: 'UV价值计算',
    expression: 'UV价值 = 总营业额 ÷ 总访客数',
    fields: [
      { key: 'uv_revenue', label: '总营业额', unit: '元', initial: '50000' },
      { key: 'uv_visitors', label: '总访客数', unit: '人', initial: '10000' },
    ],
    calculate(values) {
      const revenue = parseFloat(values.uv_revenue)
      const visitors = parseFloat(values.uv_visitors)
      if (isNaN(revenue) || isNaN(visitors) || visitors <= 0) return { error: '请输入有效的总营业额和总访客数' }
      return result((revenue / visitors).toFixed(2), '元', 'UV价值衡量每个访客带来的平均价值。高UV价值意味着高转化率或高客单价，是店铺健康度的重要指标。')
    },
  },
  {
    id: 5,
    category: 'traffic',
    title: '访客数计算',
    expression: '访客数 = 买家数 ÷ 转化率',
    fields: [
      { key: 'visitors_buyers', label: '买家数', unit: '人', initial: '50' },
      { key: 'visitors_conversion', label: '转化率', unit: '%', initial: '2.5' },
    ],
    calculate(values) {
      const buyers = parseFloat(values.visitors_buyers)
      const conversion = parseFloat(values.visitors_conversion)
      if (isNaN(buyers) || isNaN(conversion) || conversion <= 0 || conversion > 100) return { error: '请输入有效的买家数和转化率（0-100之间）' }
      return result(Math.ceil(buyers / (conversion / 100)), '人', '访客数是流量规模的重要指标。通过目标买家数和预期转化率，可以推算需要的访客数量。')
    },
  },
  {
    id: 6,
    category: 'conversion',
    title: '转化率计算',
    expression: '转化率 = 买家数 ÷ 访客数 × 100%',
    fields: [
      { key: 'cr_buyers', label: '买家数', unit: '人' },
      { key: 'cr_visitors', label: '访客数', unit: '人' },
    ],
    calculate(values) {
      const buyers = parseFloat(values.cr_buyers)
      const visitors = parseFloat(values.cr_visitors)
      if (isNaN(buyers) || isNaN(visitors) || visitors <= 0) return { error: '请输入有效的买家数和访客数' }
      if (buyers > visitors) return { error: '买家数不能超过访客数' }
      const value = (buyers / visitors * 100).toFixed(2)
      return result(value, '%', '转化率是电商运营的核心指标之一，反映了流量质量和页面转化能力。', minimumStatus(value, 1, 3))
    },
  },
  {
    id: 7,
    category: 'conversion',
    title: '收加率计算',
    expression: '收加率 = (收藏数 + 加购数) ÷ 访客数 × 100%',
    fields: [
      { key: 'favorite_count', label: '收藏数', unit: '次' },
      { key: 'cart_count', label: '加购数', unit: '次' },
      { key: 'fav_visitors', label: '访客数', unit: '人' },
    ],
    calculate(values) {
      const favorites = parseFloat(values.favorite_count) || 0
      const cart = parseFloat(values.cart_count) || 0
      const visitors = parseFloat(values.fav_visitors)
      if (isNaN(visitors) || visitors <= 0) return { error: '请输入有效的访客数' }
      return result(((favorites + cart) / visitors * 100).toFixed(2), '%', '收加率反映产品对访客的吸引力。高收加率通常意味着高转化潜力，是产品潜力的重要指标。')
    },
  },
  {
    id: 8,
    category: 'gmv',
    title: 'GPM计算',
    expression: 'GPM = GMV ÷ 观看量 × 1000',
    fields: [
      { key: 'gpm_gmv', label: 'GMV', unit: '元' },
      { key: 'gpm_views', label: '观看量', unit: '次' },
    ],
    calculate(values) {
      const gmv = parseFloat(values.gpm_gmv)
      const views = parseFloat(values.gpm_views)
      if (isNaN(gmv) || isNaN(views) || views <= 0) return { error: '请输入有效的GMV和观看量' }
      return result((gmv / views * 1000).toFixed(2), '元', 'GPM（千次观看成交金额）是直播电商的核心指标，衡量直播间的变现效率。')
    },
  },
  {
    id: 9,
    category: 'conversion',
    title: '点击转化率计算',
    expression: '点击转化率 = 总成交笔数 ÷ 点击量',
    fields: [
      { key: 'click_conv_orders', label: '成交笔数', unit: '笔' },
      { key: 'click_conv_clicks', label: '点击量', unit: '次' },
    ],
    calculate(values) {
      const orders = parseFloat(values.click_conv_orders)
      const clicks = parseFloat(values.click_conv_clicks)
      if (isNaN(orders) || isNaN(clicks) || clicks <= 0) return { error: '请输入有效的成交笔数和点击量' }
      if (orders > clicks) return { error: '成交笔数不能超过点击量' }
      return result((orders / clicks * 100).toFixed(2), '%', '点击转化率衡量从点击到成交的转化效率，是广告效果评估的重要指标。')
    },
  },
  {
    id: 10,
    category: 'profit',
    title: '退款率计算',
    expression: '退款率 = 退款订单 ÷ 总订单量 × 100%',
    fields: [
      { key: 'refund_orders', label: '退款订单', unit: '单' },
      { key: 'total_orders', label: '总订单量', unit: '单' },
    ],
    calculate(values) {
      const orders = parseFloat(values.refund_orders)
      const total = parseFloat(values.total_orders)
      if (isNaN(orders) || isNaN(total) || total <= 0) return { error: '请输入有效的退款订单数和总订单量' }
      if (orders > total) return { error: '退款订单数不能超过总订单量' }
      const value = (orders / total * 100).toFixed(2)
      const rate = parseFloat(value)
      let status = 'success'
      if (rate > 15) status = 'error'
      else if (rate > 5) status = 'warning'
      return result(value, '%', '退款率反映产品质量和客户满意度。高退款率会直接影响店铺评分和利润，需重点关注。', status)
    },
  },
  {
    id: 11,
    category: 'conversion',
    title: '咨询率计算',
    expression: '咨询率 = 咨询人数 ÷ 访客数 × 100%',
    fields: [
      { key: 'consultation_count', label: '咨询人数', unit: '人' },
      { key: 'consultation_visitors', label: '访客数', unit: '人' },
    ],
    calculate(values) {
      const consultation = parseFloat(values.consultation_count)
      const visitors = parseFloat(values.consultation_visitors)
      if (isNaN(consultation) || isNaN(visitors) || visitors <= 0) return { error: '请输入有效的咨询人数和访客数' }
      if (consultation > visitors) return { error: '咨询人数不能超过访客数' }
      return result((consultation / visitors * 100).toFixed(2), '%', '咨询率反映产品页面信息完整度和顾客购买疑虑。适中的咨询率有助于转化，过高可能说明页面信息不清晰。')
    },
  },
  {
    id: 12,
    category: 'advertising',
    title: '点击率计算',
    expression: '点击率 = 点击量 ÷ 展示量 × 100%',
    fields: [
      { key: 'ctr_clicks', label: '点击量', unit: '次' },
      { key: 'ctr_impressions', label: '展示量', unit: '次' },
    ],
    calculate(values) {
      const clicks = parseFloat(values.ctr_clicks)
      const impressions = parseFloat(values.ctr_impressions)
      if (isNaN(clicks) || isNaN(impressions) || impressions <= 0) return { error: '请输入有效的点击量和展示量' }
      if (clicks > impressions) return { error: '点击量不能超过展示量' }
      const value = (clicks / impressions * 100).toFixed(2)
      return result(value, '%', '点击率是衡量广告创意吸引力的核心指标。电商广告平均CTR约为0.5%-2%，优秀广告可达3%以上。', minimumStatus(value, 0.5, 2))
    },
  },
  {
    id: 13,
    category: 'profit',
    title: '毛利率计算',
    expression: '毛利率 = 毛利润 ÷ 总营业额 × 100%',
    fields: [
      { key: 'gross_profit', label: '毛利润', unit: '元' },
      { key: 'gross_revenue', label: '总营业额', unit: '元' },
    ],
    calculate(values) {
      const profit = parseFloat(values.gross_profit)
      const revenue = parseFloat(values.gross_revenue)
      if (isNaN(profit) || isNaN(revenue) || revenue <= 0) return { error: '请输入有效的毛利润和总营业额' }
      const value = (profit / revenue * 100).toFixed(2)
      return result(value, '%', '毛利率反映产品的直接盈利能力。不同品类毛利率差异较大，一般服饰类30-60%，电子产品10-20%。', minimumStatus(value, 30, 50))
    },
  },
  {
    id: 14,
    category: 'conversion',
    title: '询单转化率计算',
    expression: '询单转化率 = 询单成交笔数 ÷ 询单人数 × 100%',
    fields: [
      { key: 'inquiry_orders', label: '询单成交笔数', unit: '笔' },
      { key: 'inquiry_customers', label: '询单人数', unit: '人' },
    ],
    calculate(values) {
      const orders = parseFloat(values.inquiry_orders)
      const customers = parseFloat(values.inquiry_customers)
      if (isNaN(orders) || isNaN(customers) || customers <= 0) return { error: '请输入有效的询单成交笔数和询单人数' }
      if (orders > customers) return { error: '成交笔数不能超过询单人数' }
      return result((orders / customers * 100).toFixed(2), '%', '询单转化率反映客服团队的销售转化能力。高询单转化率意味着客服专业性强，能有效解决顾客疑虑。')
    },
  },
  {
    id: 15,
    category: 'advertising',
    title: 'PPC计算',
    expression: '广告点击成本 PPC = 花费 ÷ 点击量',
    fields: [
      { key: 'ppc_cost', label: '广告花费', unit: '元' },
      { key: 'ppc_clicks', label: '点击量', unit: '次' },
    ],
    calculate(values) {
      const cost = parseFloat(values.ppc_cost)
      const clicks = parseFloat(values.ppc_clicks)
      if (isNaN(cost) || isNaN(clicks) || clicks <= 0) return { error: '请输入有效的广告花费和点击量' }
      const value = (cost / clicks).toFixed(2)
      const ppc = parseFloat(value)
      let status = 'success'
      if (ppc > 3) status = 'error'
      else if (ppc > 1) status = 'warning'
      return result(value, '元', 'PPC（每次点击成本）是衡量广告成本效率的重要指标。不同行业PPC差异大，电商平均PPC约1-5元。', status)
    },
  },
  {
    id: 16,
    category: 'advertising',
    title: '广告ROI计算',
    expression: '广告 ROI = 广告成交金额 ÷ 广告花费',
    fields: [
      { key: 'ad_revenue', label: '广告成交金额', unit: '元' },
      { key: 'ad_cost', label: '广告花费', unit: '元' },
    ],
    calculate(values) {
      const revenue = parseFloat(values.ad_revenue)
      const cost = parseFloat(values.ad_cost)
      if (isNaN(revenue) || isNaN(cost) || cost <= 0) return { error: '请输入有效的广告成交金额和广告花费' }
      const value = (revenue / cost * 100).toFixed(2)
      return result(value, '%', '广告ROI衡量广告投入产出比。ROI>100%表示广告盈利，ROI<100%表示广告亏损。', minimumStatus(value, 100, 150))
    },
  },
  {
    id: 17,
    category: 'advertising',
    title: '获客成本计算',
    expression: '广告获客成本 = 广告花费 ÷ 订单量',
    fields: [
      { key: 'acquisition_cost', label: '广告花费', unit: '元' },
      { key: 'acquisition_orders', label: '订单量', unit: '单' },
    ],
    calculate(values) {
      const cost = parseFloat(values.acquisition_cost)
      const orders = parseFloat(values.acquisition_orders)
      if (isNaN(cost) || isNaN(orders) || orders <= 0) return { error: '请输入有效的广告花费和订单量' }
      return result((cost / orders).toFixed(2), '元/单', '获客成本衡量获取每个订单所需的广告费用。合理的获客成本应低于订单利润。')
    },
  },
  {
    id: 18,
    category: 'profit',
    title: '定价赔率计算',
    expression: '定价赔率 = 定价的销售价 ÷ 产品成本',
    fields: [
      { key: 'pricing_price', label: '销售价', unit: '元' },
      { key: 'pricing_cost', label: '产品成本', unit: '元' },
    ],
    calculate(values) {
      const price = parseFloat(values.pricing_price)
      const cost = parseFloat(values.pricing_cost)
      if (isNaN(price) || isNaN(cost) || cost <= 0) return { error: '请输入有效的销售价和产品成本' }
      return result((price / cost).toFixed(2), '倍', '定价赔率反映产品定价相对于成本的比例。赔率越高，利润空间越大，但可能影响销量。')
    },
  },
  {
    id: 19,
    category: 'operational',
    title: '纠纷计入率计算',
    expression: '纠纷计入率 = 30天内纠纷计入笔数 ÷ 30天支付子订单数',
    fields: [
      { key: 'dispute_count', label: '纠纷计入笔数', unit: '笔' },
      { key: 'dispute_orders', label: '支付子订单数', unit: '单' },
    ],
    calculate(values) {
      const disputes = parseFloat(values.dispute_count)
      const orders = parseFloat(values.dispute_orders)
      if (isNaN(disputes) || isNaN(orders) || orders <= 0) return { error: '请输入有效的纠纷计入笔数和支付子订单数' }
      if (disputes > orders) return { error: '纠纷计入笔数不能超过支付子订单数' }
      return result((disputes / orders * 100).toFixed(2), '%', '纠纷计入率反映店铺售后问题和客户满意度。高纠纷率会影响店铺信誉和平台权重。')
    },
  },
  {
    id: 20,
    category: 'operational',
    title: '人均产出计算',
    expression: '公司的人均产出 = GMV ÷ 公司人员数',
    fields: [
      { key: 'per_capita_gmv', label: 'GMV', unit: '元' },
      { key: 'employee_count', label: '公司人员数', unit: '人' },
    ],
    calculate(values) {
      const gmv = parseFloat(values.per_capita_gmv)
      const employees = parseFloat(values.employee_count)
      if (isNaN(gmv) || isNaN(employees) || employees <= 0) return { error: '请输入有效的GMV和公司人员数' }
      return result((gmv / employees).toFixed(2), '元/人', '人均产出衡量公司运营效率和员工贡献度。高人均产出意味着高效的组织管理和资源配置。')
    },
  },
  {
    id: 21,
    category: 'conversion',
    title: '加购率计算',
    expression: '加购率 = 加购数 ÷ 访客数 × 100%',
    fields: [
      { key: 'cart_only_count', label: '加购数', unit: '次' },
      { key: 'cart_only_visitors', label: '访客数', unit: '人' },
    ],
    calculate(values) {
      const cart = parseFloat(values.cart_only_count)
      const visitors = parseFloat(values.cart_only_visitors)
      if (isNaN(cart) || isNaN(visitors) || visitors <= 0) return { error: '请输入有效的加购数和访客数' }
      if (cart > visitors) return { error: '加购数不能超过访客数' }
      return result((cart / visitors * 100).toFixed(2), '%', '加购率反映产品被加入购物车的比例，是购买意向的重要指标。高加购率通常意味着高转化潜力。')
    },
  },
  {
    id: 22,
    category: 'conversion',
    title: '收藏率计算',
    expression: '收藏率 = 收藏数 ÷ 访客数 × 100%',
    fields: [
      { key: 'favorite_only_count', label: '收藏数', unit: '次' },
      { key: 'favorite_only_visitors', label: '访客数', unit: '人' },
    ],
    calculate(values) {
      const favorites = parseFloat(values.favorite_only_count)
      const visitors = parseFloat(values.favorite_only_visitors)
      if (isNaN(favorites) || isNaN(visitors) || visitors <= 0) return { error: '请输入有效的收藏数和访客数' }
      if (favorites > visitors) return { error: '收藏数不能超过访客数' }
      return result((favorites / visitors * 100).toFixed(2), '%', '收藏率反映产品被收藏的比例，是用户兴趣和潜在复购的重要指标。')
    },
  },
  {
    id: 23,
    category: 'traffic',
    title: '展现量计算',
    expression: '展现量 = 点击量 ÷ 点击率',
    fields: [
      { key: 'impressions_clicks', label: '点击量', unit: '次' },
      { key: 'impressions_ctr', label: '点击率', unit: '%' },
    ],
    calculate(values) {
      const clicks = parseFloat(values.impressions_clicks)
      const ctr = parseFloat(values.impressions_ctr)
      if (isNaN(clicks) || isNaN(ctr) || ctr <= 0 || ctr > 100) return { error: '请输入有效的点击量和点击率（0-100之间）' }
      return result(Math.ceil(clicks / (ctr / 100)), '次', '展现量是内容或广告被展示的次数。通过点击量和点击率可以反推展现量。')
    },
  },
  {
    id: 24,
    category: 'traffic',
    title: '点击量计算',
    expression: '点击量 = 展现量 × 点击率',
    fields: [
      { key: 'clicks_impressions', label: '展现量', unit: '次' },
      { key: 'clicks_ctr', label: '点击率', unit: '%' },
    ],
    calculate(values) {
      const impressions = parseFloat(values.clicks_impressions)
      const ctr = parseFloat(values.clicks_ctr)
      if (isNaN(impressions) || isNaN(ctr) || ctr < 0 || ctr > 100) return { error: '请输入有效的展现量和点击率（0-100之间）' }
      return result(Math.ceil(impressions * (ctr / 100)), '次', '点击量是内容或广告被点击的次数。通过展现量和点击率可以预测点击量。')
    },
  },
  {
    id: 25,
    category: 'operational',
    title: '店铺动销率计算',
    expression: '店铺动销率 = 店铺最近30天成交的商品数量 ÷ 店铺总商品数量 × 100%',
    fields: [
      { key: 'store_sold_products', label: '成交商品数', unit: '个' },
      { key: 'store_total_products', label: '总商品数', unit: '个' },
    ],
    calculate(values) {
      const sold = parseFloat(values.store_sold_products)
      const total = parseFloat(values.store_total_products)
      if (isNaN(sold) || isNaN(total) || total <= 0) return { error: '请输入有效的成交商品数和总商品数' }
      if (sold > total) return { error: '成交商品数不能超过总商品数' }
      return result((sold / total * 100).toFixed(2), '%', '店铺动销率反映店铺商品销售活跃度。高动销率意味着库存周转快，商品受欢迎。')
    },
  },
  {
    id: 26,
    category: 'advertising',
    title: '直通车PPC计算',
    expression: '直通车 PPC = 直通车花费 ÷ 直通车点击量',
    fields: [
      { key: 'ztc_cost', label: '直通车花费', unit: '元' },
      { key: 'ztc_clicks', label: '直通车点击量', unit: '次' },
    ],
    calculate(values) {
      const cost = parseFloat(values.ztc_cost)
      const clicks = parseFloat(values.ztc_clicks)
      if (isNaN(cost) || isNaN(clicks) || clicks <= 0) return { error: '请输入有效的直通车花费和点击量' }
      return result((cost / clicks).toFixed(2), '元', '直通车PPC是淘宝直通车广告的点击成本，是衡量直通车投放效果的重要指标。')
    },
  },
  {
    id: 27,
    category: 'advertising',
    title: '直通车ROI计算',
    expression: '直通车 ROI = 直通车的成交金额 ÷ 直通车的花费',
    fields: [
      { key: 'ztc_revenue', label: '直通车成交金额', unit: '元' },
      { key: 'ztc_spend', label: '直通车花费', unit: '元' },
    ],
    calculate(values) {
      const revenue = parseFloat(values.ztc_revenue)
      const spend = parseFloat(values.ztc_spend)
      if (isNaN(revenue) || isNaN(spend) || spend <= 0) return { error: '请输入有效的直通车成交金额和花费' }
      return result((revenue / spend * 100).toFixed(2), '%', '直通车ROI衡量直通车广告的投入产出比，是评估直通车效果的关键指标。')
    },
  },
  {
    id: 28,
    category: 'profit',
    title: '纯利率计算',
    expression: '纯利率 = 纯利润 ÷ 销售额 × 100%',
    fields: [
      { key: 'net_profit', label: '纯利润', unit: '元' },
      { key: 'net_sales', label: '销售额', unit: '元' },
    ],
    calculate(values) {
      const profit = parseFloat(values.net_profit)
      const sales = parseFloat(values.net_sales)
      if (isNaN(profit) || isNaN(sales) || sales <= 0) return { error: '请输入有效的纯利润和销售额' }
      return result((profit / sales * 100).toFixed(2), '%', '纯利率反映扣除所有成本后的实际利润率，是衡量店铺最终盈利能力的关键指标。')
    },
  },
  {
    id: 29,
    category: 'gmv',
    title: '销售额计算',
    expression: '销售额 = 订单数 × 客单价 = 流量 × 转化率 × 客单价',
    fields: [
      { key: 'sales_orders', label: '订单数', unit: '单' },
      { key: 'sales_price', label: '客单价', unit: '元' },
    ],
    calculate(values) {
      const orders = parseFloat(values.sales_orders)
      const price = parseFloat(values.sales_price)
      if (isNaN(orders) || isNaN(price) || orders <= 0 || price <= 0) return { error: '请输入有效的订单数和客单价' }
      return result((orders * price).toFixed(2), '元', '销售额是电商运营的核心指标，反映店铺的销售能力和市场规模。')
    },
  },
  {
    id: 30,
    category: 'profit',
    title: '毛利率计算',
    expression: '毛利率 = (销售额 - 产品成本) ÷ 销售额',
    fields: [
      { key: 'margin_sales', label: '销售额', unit: '元' },
      { key: 'product_cost', label: '产品成本', unit: '元' },
    ],
    calculate(values) {
      const sales = parseFloat(values.margin_sales)
      const cost = parseFloat(values.product_cost)
      if (isNaN(sales) || isNaN(cost) || sales <= 0) return { error: '请输入有效的销售额和产品成本' }
      if (cost > sales) return { error: '产品成本不能高于销售额' }
      return result(((sales - cost) / sales * 100).toFixed(2), '%', '毛利率反映销售额中扣除产品成本后的利润比例，是衡量产品盈利能力的重要指标。')
    },
  },
  {
    id: 31,
    category: 'operational',
    title: '动销率计算',
    expression: '动销率 = 近30天内成交的产品数 ÷ 全部商品数量',
    fields: [
      { key: 'sold_products', label: '成交产品数', unit: '个' },
      { key: 'all_products', label: '全部商品数', unit: '个' },
    ],
    calculate(values) {
      const sold = parseFloat(values.sold_products)
      const total = parseFloat(values.all_products)
      if (isNaN(sold) || isNaN(total) || total <= 0) return { error: '请输入有效的成交产品数和全部商品数' }
      if (sold > total) return { error: '成交产品数不能超过全部商品数' }
      return result((sold / total * 100).toFixed(2), '%', '动销率反映商品销售活跃度，高动销率意味着商品受欢迎，库存周转快。')
    },
  },
  {
    id: 32,
    category: 'advertising',
    title: 'ROI计算',
    expression: 'ROI = 销售额 ÷ 花费',
    fields: [
      { key: 'roi_sales', label: '销售额', unit: '元' },
      { key: 'roi_spend', label: '花费', unit: '元' },
    ],
    calculate(values) {
      const sales = parseFloat(values.roi_sales)
      const spend = parseFloat(values.roi_spend)
      if (isNaN(sales) || isNaN(spend) || spend <= 0) return { error: '请输入有效的销售额和花费' }
      return result((sales / spend * 100).toFixed(2), '%', 'ROI（投资回报率）是衡量投入产出效果的核心指标，广泛应用于广告、活动等投入评估。')
    },
  },
  {
    id: 33,
    category: 'gmv',
    title: '客单价计算',
    expression: '客单价 = 销售额 ÷ 订单数',
    fields: [
      { key: 'avg_order_sales', label: '销售额', unit: '元' },
      { key: 'avg_order_count', label: '订单数', unit: '单' },
    ],
    calculate(values) {
      const sales = parseFloat(values.avg_order_sales)
      const orders = parseFloat(values.avg_order_count)
      if (isNaN(sales) || isNaN(orders) || orders <= 0) return { error: '请输入有效的销售额和订单数' }
      return result((sales / orders).toFixed(2), '元', '客单价是平均每个订单的金额，反映顾客购买力和店铺的商品组合策略。')
    },
  },
  {
    id: 34,
    category: 'gmv',
    title: '平均成交客单价计算',
    expression: '平均成交客单价 = 成交金额 ÷ 成交人数',
    fields: [
      { key: 'avg_customer_sales', label: '成交金额', unit: '元' },
      { key: 'customer_count', label: '成交人数', unit: '人' },
    ],
    calculate(values) {
      const sales = parseFloat(values.avg_customer_sales)
      const customers = parseFloat(values.customer_count)
      if (isNaN(sales) || isNaN(customers) || customers <= 0) return { error: '请输入有效的成交金额和成交人数' }
      return result((sales / customers).toFixed(2), '元/人', '平均成交客单价是每个成交顾客的平均消费金额，反映顾客价值和店铺的定价策略。')
    },
  },
  {
    id: 35,
    category: 'advertising',
    title: 'ECPM计算',
    expression: 'ECPM = CTR × CVR × 出价 × 1000',
    fields: [
      { key: 'ecpm_ctr', label: 'CTR', unit: '%' },
      { key: 'ecpm_cvr', label: 'CVR', unit: '%' },
      { key: 'ecpm_bid', label: '出价', unit: '元' },
    ],
    calculate(values) {
      const ctr = parseFloat(values.ecpm_ctr)
      const cvr = parseFloat(values.ecpm_cvr)
      const bid = parseFloat(values.ecpm_bid)
      if (isNaN(ctr) || isNaN(cvr) || isNaN(bid) || bid <= 0) return { error: '请输入有效的CTR、CVR和出价' }
      return result((ctr / 100 * cvr / 100 * bid * 1000).toFixed(2), '元', 'ECPM（千次展示预期收入）是衡量广告变现效率的重要指标，常用于广告位价值评估。')
    },
  },
  {
    id: 36,
    category: 'operational',
    title: '涨粉率计算',
    expression: '涨粉率 = 关注人数 ÷ 观看人数',
    fields: [
      { key: 'followers_gained', label: '关注人数', unit: '人' },
      { key: 'followers_viewers', label: '观看人数', unit: '人' },
    ],
    calculate(values) {
      const followers = parseFloat(values.followers_gained)
      const viewers = parseFloat(values.followers_viewers)
      if (isNaN(followers) || isNaN(viewers) || viewers <= 0) return { error: '请输入有效的关注人数和观看人数' }
      if (followers > viewers) return { error: '关注人数不能超过观看人数' }
      return result((followers / viewers * 100).toFixed(2), '%', '涨粉率反映内容吸引粉丝的能力，是衡量内容质量和账号吸引力的重要指标。')
    },
  },
  {
    id: 37,
    category: 'conversion',
    title: '带货转化率计算',
    expression: '带货转化率 = 成交人数 ÷ 观看人数',
    fields: [
      { key: 'livestream_buyers', label: '成交人数', unit: '人' },
      { key: 'livestream_viewers', label: '观看人数', unit: '人' },
    ],
    calculate(values) {
      const buyers = parseFloat(values.livestream_buyers)
      const viewers = parseFloat(values.livestream_viewers)
      if (isNaN(buyers) || isNaN(viewers) || viewers <= 0) return { error: '请输入有效的成交人数和观看人数' }
      if (buyers > viewers) return { error: '成交人数不能超过观看人数' }
      return result((buyers / viewers * 100).toFixed(2), '%', '带货转化率是直播电商的核心指标，反映直播间的销售转化能力。')
    },
  },
  {
    id: 38,
    category: 'traffic',
    title: '商品曝光率计算',
    expression: '商品曝光率 = 商品曝光人数 ÷ 观看人数',
    fields: [
      { key: 'exposure_viewers', label: '商品曝光人数', unit: '人' },
      { key: 'exposure_total', label: '观看人数', unit: '人' },
    ],
    calculate(values) {
      const exposed = parseFloat(values.exposure_viewers)
      const total = parseFloat(values.exposure_total)
      if (isNaN(exposed) || isNaN(total) || total <= 0) return { error: '请输入有效的商品曝光人数和观看人数' }
      if (exposed > total) return { error: '商品曝光人数不能超过观看人数' }
      return result((exposed / total * 100).toFixed(2), '%', '商品曝光率反映商品在直播间或页面中被展示给观众的比例，是衡量商品展示效果的重要指标。')
    },
  },
  {
    id: 39,
    category: 'profit',
    title: '盈亏平衡点计算',
    expression: '盈亏平衡点 = 1 - 毛利率',
    fields: [
      { key: 'breakeven_margin', label: '毛利率', unit: '%' },
    ],
    calculate(values) {
      const margin = parseFloat(values.breakeven_margin)
      if (isNaN(margin) || margin < 0 || margin > 100) return { error: '请输入有效的毛利率（0-100之间）' }
      return result((1 - margin / 100).toFixed(4), '', '盈亏平衡点表示达到盈亏平衡所需的销售额比例，是评估业务风险的重要指标。')
    },
  },
  {
    id: 40,
    category: 'traffic',
    title: '访问深度计算',
    expression: '访问深度 = 浏览量 ÷ 访客数',
    fields: [
      { key: 'depth_pageviews', label: '浏览量', unit: '次' },
      { key: 'depth_visitors', label: '访客数', unit: '人' },
    ],
    calculate(values) {
      const pageviews = parseFloat(values.depth_pageviews)
      const visitors = parseFloat(values.depth_visitors)
      if (isNaN(pageviews) || isNaN(visitors) || visitors <= 0) return { error: '请输入有效的浏览量和访客数' }
      return result((pageviews / visitors).toFixed(2), '页/人', '访问深度反映用户浏览页面的数量，是衡量网站内容吸引力和用户体验的重要指标。')
    },
  },
]
