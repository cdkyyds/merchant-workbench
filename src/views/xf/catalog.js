import { catText, priceText, xfPage } from '@/api/xf.js'

export function mustOk(data) {
  const page = xfPage(data)
  if (!page.success) throw new Error(page.msg || data?.msg || '晓风接口没有成功')
  return page
}

export const statusOptions = [
  { label: '售卖中', value: '1' },
  { label: '已下架', value: '2' },
  { label: '草稿箱', value: '4' },
]

export const goodsColumns = [
  { title: '商品', key: 'goods', width: 320 },
  { title: '类目', key: 'cats', width: 180 },
  { title: '状态', key: 'goodsStatus', width: 90 },
  { title: '价格', key: 'price', width: 120 },
  { title: '销量', dataIndex: 'SellNum', width: 80 },
  { title: '库存', dataIndex: 'Stock', width: 80 },
  { title: '创建时间', dataIndex: 'ProductCreateTime', width: 170 },
]

export function goodsText(row) {
  return {
    image: row?.MainImage || row?.pic || row?.WhiteBackImage || '',
    title: row?.Title || row?.title || '',
    id: row?.ItemId || row?.goods_id || row?.id || '',
  }
}

export function goodsStatusText(row) {
  if (row?.StatusStr) return row.StatusStr
  return { 1: '售卖中', 2: '已下架', 4: '草稿箱' }[row?.Status] || ''
}

export { catText, priceText }

export async function queryProducts(api, form, page, size, extra = {}) {
  const query = { page, size, ...extra }
  if (form.title) query.title = form.title
  if (form.itemIds) query.itemIds = form.itemIds
  if (form.status !== undefined && form.status !== '') query.status = form.status
  if (String(form.status) === '1') query.checkStatus = 3
  return mustOk(await api.get('/product/v2/list', query))
}

export async function setProductStatus(api, rows, operateType) {
  const itemIds = rows.map((row) => row.ItemId).filter(Boolean).join(',')
  if (!itemIds) throw new Error('请先勾选商品')
  return mustOk(await api.post('/productMarket/putProductLine', { itemIds, operateType }))
}

export async function deleteProducts(api, rows) {
  const itemIds = rows.map((row) => row.ItemId).filter(Boolean).join(',')
  if (!itemIds) throw new Error('请先勾选商品')
  return mustOk(await api.post('/marketProduct/delete', { itemIds }))
}

export async function syncProducts(api) {
  return mustOk(await api.post('/product/v2/sync', {}))
}

export async function loadTemplates(api) {
  const page = mustOk(await api.get('/template/listV2', { page: 1, size: 50, name: '', getDefaultTemplate: false }))
  return page.rows
}

const productFilters = [
  { key: 'title', label: '商品名称', placeholder: '请输入商品名称' },
  { key: 'itemIds', label: '商品ID', placeholder: '多个用逗号分隔' },
  { key: 'status', label: '商品状态', type: 'select', default: '1', options: statusOptions },
]

function productBoard(partial) {
  return {
    view: 'board',
    filters: productFilters,
    columns: goodsColumns,
    rowKey: 'ItemId',
    async query({ api, form, page, size }) {
      return queryProducts(api, form, page, size, partial.extra || {})
    },
    writes: partial.writes || [],
    ...partial,
    extra: undefined,
  }
}

const moveStatus = [
  { label: '全部', value: '-1' },
  { label: '未铺货', value: '0' },
  { label: '铺货中', value: '1' },
  { label: '铺货成功', value: '2' },
  { label: '铺货失败', value: '3' },
  { label: '铺货成功（审核不通过）', value: '4' },
  { label: '铺货成功（审核通过）', value: '5' },
]

export const xfFeatures = [
  {
    id: 'link',
    group: '复制上货',
    title: '链接铺货',
    view: 'link',
    hint: '粘贴商品链接，选择铺货模板后先预览。抖音普通模式在晓风客户端里还要走插件登录；这里调用的是后端预览接口。',
  },
  {
    id: 'upload',
    group: '复制上货',
    title: '数据包导入上货',
    view: 'upload',
    hint: '源页面在浏览器里解析 zip / excel。文本和链接文件可以直接预览；压缩包仍要晓风客户端解析。',
  },
  {
    id: 'multi',
    group: '复制上货',
    title: '多店铺货',
    badge: 'Hot',
    view: 'multi',
    hint: '选择店铺和模板后确认铺货。链接会交给多店任务接口；源页面还会先把链接文件传到素材存储。',
  },
  {
    id: 'combo',
    group: '复制上货',
    title: '组合铺货',
    view: 'combo',
    hint: '输入 1688 链接，拉取商品后再选模板做铺货预览。',
  },
  {
    id: 'copy',
    group: '复制上货',
    title: '授权复制',
    view: 'copy',
    hint: '用授权码找到对方店铺，勾选商品后复制到所选店铺。',
  },
  {
    id: 'move-log',
    group: '复制上货',
    title: '上货记录',
    view: 'board',
    hint: '按商品名、来源和铺货状态查询。删除记录不可恢复。',
    filters: [
      { key: 'keywords', label: '商品名称', placeholder: '请输入商品名称' },
      { key: 'out_goods_id', label: '上游商品ID', placeholder: '多个用逗号分隔' },
      { key: 'outShopName', label: '来源店铺', placeholder: '请输入来源店铺' },
      { key: 'goods_id', label: '抖店商品ID', placeholder: '请输入抖店商品ID' },
      { key: 'status', label: '铺货状态', type: 'select', default: '-1', options: moveStatus },
    ],
    columns: [
      { title: '来源商品', key: 'goods', width: 280 },
      { title: '上游ID', dataIndex: 'out_goods_id', width: 140 },
      { title: '来源店铺', dataIndex: 'out_shop_name', width: 140 },
      { title: '状态', dataIndex: 'status_str', width: 150 },
      { title: '失败原因', dataIndex: 'fall_reason', ellipsis: true },
      { title: '抖店商品ID', dataIndex: 'goods_id', width: 150 },
      { title: '创建时间', dataIndex: 'create_time', width: 170 },
    ],
    rowKey: 'id',
    async query({ api, form, page, size }) {
      return mustOk(await api.get('/moveLog/list', { page, size, ...form }))
    },
    writes: [
      {
        key: 'delete',
        label: '删除记录',
        danger: true,
        confirm: '确定要删除上货记录吗？删除记录后是不可恢复的。',
        async run({ api, rows }) {
          const moveLogId = rows.map((row) => row.id).filter(Boolean).join(',')
          if (!moveLogId) throw new Error('请先勾选记录')
          return mustOk(await api.post('/move_log/delete', { move_log_id: moveLogId, isSyncDelete: false }))
        },
      },
    ],
  },
  {
    id: 'multi-manage',
    group: '复制上货',
    title: '多店铺货数据管理',
    view: 'board',
    hint: '按店铺名查看店群，并读取各店铺货统计。',
    filters: [{ key: 'keywords', label: '店铺名', placeholder: '请输入店铺名' }],
    columns: [
      { title: '店铺', dataIndex: 'shop_name', width: 180 },
      { title: '店铺ID', dataIndex: 'shop_id', width: 140 },
      { title: '在售', key: 'onSale', width: 80 },
      { title: '已下架', key: 'offline', width: 80 },
      { title: '草稿', key: 'draft', width: 80 },
      { title: '今日铺货', key: 'today', width: 90 },
      { title: '本月成功', key: 'ok', width: 90 },
      { title: '本月失败', key: 'fail', width: 90 },
    ],
    rowKey: 'id',
    async query({ api, form, page, size }) {
      const pageData = mustOk(await api.get('/mall/listV2', { page, size, keywords: form.keywords || '' }))
      const ids = pageData.rows.map((row) => row.shop_id || row.id).filter(Boolean).join(',')
      let stats = []
      if (ids) {
        try {
          const stat = await api.get('/mall/homeStat', { shopIds: ids })
          stats = stat?.result?.ShopStats || xfPage(stat).rows
        } catch {
          stats = []
        }
      }
      const byShop = new Map(stats.map((item) => [String(item.ShopId || item.shopId || item.shop_id || ''), item]))
      pageData.rows = pageData.rows.map((row) => ({ ...row, __stat: byShop.get(String(row.shop_id || row.id || '')) || {} }))
      return pageData
    },
  },
  {
    id: 'sku',
    group: '复制上货',
    title: '同步/替换SKU',
    view: 'board',
    hint: '按状态查商品，可同步全店商品。以图搜 1688 在源页面走插件，这里不发起。',
    filters: productFilters,
    columns: goodsColumns,
    rowKey: 'ItemId',
    async query({ api, form, page, size }) {
      return queryProducts(api, form, page, size)
    },
    writes: [
      {
        key: 'sync',
        label: '商品同步',
        confirm: '确定同步当前店铺商品？',
        needsSelection: false,
        async run({ api }) {
          return syncProducts(api)
        },
      },
    ],
  },
  productBoard({
    id: 'fission',
    group: '复制上货',
    title: 'AI爆款裂变',
    hint: '先查在售商品和裂变记录。提交裂变会读取商品详情再调用裂变接口，提交前需要确认。',
    extra: { needFissionInfo: 1 },
    columns: [...goodsColumns, { title: '裂变次数', dataIndex: 'FissionRecordNum', width: 90 }],
    writes: [
      {
        key: 'fission',
        label: '批量裂变',
        confirm: '确定对选中商品做爆款裂变？会按当前店铺授权码提交。',
        async run({ api, rows, shop }) {
          const code = shop?.authorize_code || ''
          if (!code) throw new Error('当前店铺没有授权码')
          for (const row of rows) {
            const info = await api.get('/marketProduct/productInfo', { itemId: row.ItemId, needSync: false })
            if (info?.success === false) throw new Error(info.msg || '没有拿到商品详情')
            const sent = await api.post('/marketProduct/fissionProductV3', {
              content: JSON.stringify(info.result || {}),
              authorizeCode: code,
            })
            if (sent?.success === false) throw new Error(sent.msg || '裂变提交失败')
          }
          return { success: true, msg: '已提交' }
        },
      },
    ],
  }),
  productBoard({
    id: 'renovate',
    group: '复制上货',
    title: '商品翻新/添加SKU',
    hint: '勾选商品后提交翻新任务。源页面还有类目和素材步骤，这里按商品 ID 创建翻新记录。',
    writes: [
      {
        key: 'renovate',
        label: '批量商品翻新',
        confirm: '确定为选中商品创建翻新任务？',
        async run({ api, rows }) {
          const itemIds = rows.map((row) => row.ItemId).join(',')
          return mustOk(await api.post('/refurbishLog/add', { itemIds, operationType: 1 }))
        },
      },
      {
        key: 'sku',
        label: '批量添加SKU',
        confirm: '确定为选中商品创建添加 SKU 任务？',
        async run({ api, rows }) {
          const itemIds = rows.map((row) => row.ItemId).join(',')
          return mustOk(await api.post('/refurbishLog/add', { itemIds, operationType: 2 }))
        },
      },
    ],
  }),
  {
    id: 'entire',
    group: '复制上货',
    title: '1688全店铺货',
    badge: 'NEW',
    view: 'entire',
    hint: '全店商品清单要晓风插件去 1688 抓取。token 可以查、删获取记录。',
  },
  productBoard({
    id: 'change',
    group: '商品批量修改',
    title: '商品批量修改',
    hint: '按状态筛选商品，上架、下架、删除都会先确认。源页面里的改标题、改价等编辑抽屉没有整份搬过来。',
    writes: [
      { key: 'up', label: '上架', confirm: '确定上架选中的商品？', async run({ api, rows }) { return setProductStatus(api, rows, 1) } },
      { key: 'down', label: '下架', confirm: '确定下架选中的商品？', async run({ api, rows }) { return setProductStatus(api, rows, 2) } },
      { key: 'remove', label: '删除', danger: true, confirm: '确定删除选中的商品？', async run({ api, rows }) { return deleteProducts(api, rows) } },
      { key: 'sync', label: '商品同步', confirm: '确定同步当前店铺商品？', needsSelection: false, async run({ api }) { return syncProducts(api) } },
    ],
  }),
  {
    id: 'bulk',
    group: '商品批量修改',
    title: '多店批量修改',
    view: 'bulk-nav',
    hint: '先选修改类型，再筛选商品做预览。提交修改任务要先把参数文件传到素材存储，这里可以预览和查看任务记录。',
  },
  {
    id: 'bulk-edit',
    group: '商品批量修改',
    title: '多店批量修改',
    hidden: true,
    view: 'bulk-edit',
  },
  {
    id: 'excel',
    group: '商品批量修改',
    title: 'EXCEL批量修改',
    view: 'excel',
    hint: '可以查导入记录、重启和删除任务。新建任务需要文件地址；源页面会先把 Excel 传到素材存储。',
  },
  productBoard({
    id: 'white',
    group: '商品批量修改',
    title: '白底图管理',
    hint: '列出商品和白底图。抠图、美图编辑依赖晓风客户端里的素材组件。',
    columns: [
      { title: '商品', key: 'goods', width: 320 },
      { title: '类目', key: 'cats', width: 180 },
      { title: '白底图', key: 'white', width: 90 },
      { title: '价格', key: 'price', width: 120 },
    ],
  }),
  {
    id: 'schedule',
    group: '商品批量修改',
    title: '定时上下架',
    view: 'schedule',
    hint: '商品列表和定时任务分开。启动、暂停、终止任务前会确认。',
  },
  {
    id: 'material',
    group: '商品批量修改',
    title: '多店素材库清理',
    view: 'material',
    hint: '勾选店铺后查看容量，再按类型清理。开始清理前会确认。',
  },
  {
    id: 'cate',
    group: '商品批量修改',
    title: '多店类目错放检测',
    view: 'bulk-edit',
    presetType: '2',
    hint: '类目错放使用多店批量修改的检测类型。可以预览商品，提交任务仍要素材存储上的参数文件。',
  },
  {
    id: 'duplicate',
    group: '商品批量修改',
    title: '多店重复铺货检测',
    view: 'duplicate',
    hint: '查看最近一次检测和重复商品。下架、删除前会确认。',
  },
  {
    id: 'violation',
    group: '商品批量修改',
    title: '多店违规监控',
    badge: 'Hot',
    view: 'violation',
    hint: '查看违规类型、监控配置和清理记录。保存配置要先同意声明；下架和删除会再确认一次。',
  },
  {
    id: 'viral-video',
    group: '竞品复刻',
    title: '竞品视频复刻',
    view: 'viral',
    contentType: 'video',
    hint: '先选本店商品，再查竞品视频榜。查看详情、分析会消耗算力，提交前会确认。',
  },
  {
    id: 'viral-image',
    group: '竞品复刻',
    title: '竞品图文复刻',
    view: 'viral',
    contentType: 'image',
    hint: '先选本店商品，再查竞品图文。分析会消耗算力，提交前会确认。',
  },
  {
    id: 'works',
    group: '竞品复刻',
    title: '作品列表',
    view: 'board',
    hint: '复刻和分析任务都在这里。发布到千川要登录千川，这里不代登录。',
    filters: [
      { key: 'taskType', label: '类型', type: 'select', default: '0', options: [
        { label: '全部', value: '0' },
        { label: '视频分析', value: '1' },
        { label: '视频复刻', value: '2' },
        { label: '图文分析', value: '3' },
        { label: '图文复刻', value: '4' },
      ] },
      { key: 'status', label: '状态', type: 'select', default: '-1', options: [
        { label: '全部', value: '-1' },
        { label: '待开始', value: '0' },
        { label: '进行中', value: '1' },
        { label: '成功', value: '3' },
        { label: '失败', value: '5' },
      ] },
    ],
    columns: [
      { title: '任务号', dataIndex: 'TaskNo', width: 180 },
      { title: '类型', dataIndex: 'TaskTypeStr', width: 110 },
      { title: '状态', dataIndex: 'StatusStr', width: 90 },
      { title: '算力', dataIndex: 'CostPower', width: 80 },
      { title: '失败原因', dataIndex: 'FailReason', ellipsis: true },
      { title: '时间', dataIndex: 'CreateTime', width: 170 },
    ],
    rowKey: 'Id',
    async query({ api, form, page, size }) {
      return mustOk(await api.get('/productRecommendation/task/list', { page, size, taskType: form.taskType, status: form.status }))
    },
  },
  {
    id: 'fy-viral',
    group: '竞品复刻',
    title: '爆款视频复刻',
    view: 'feiying',
    hint: '晓风这一页是跳到飞影。工作台里对应的是飞影爆款复刻，沿用飞影的生成接口。',
  },
  {
    id: 'roi',
    group: '竞品复刻',
    title: 'ROI计算器',
    view: 'roi',
    hint: '售价、成本、运费和费率都在本地计算，不请求晓风接口。',
  },
  {
    id: 'shops',
    group: '多店铺管理',
    title: '多店铺管理',
    view: 'board',
    hint: '搜索店群、加入或退出、刷新授权码。刷新授权码会清掉现有授权关系。',
    filters: [{ key: 'keywords', label: '店铺名', placeholder: '请输入店铺名' }],
    columns: [
      { title: '店铺ID', dataIndex: 'shop_id', width: 140 },
      { title: '店铺名称', dataIndex: 'shop_name', width: 180 },
      { title: '授权码', dataIndex: 'authorize_code', width: 160 },
      { title: '到期时间', dataIndex: 'app_expires_in', width: 170 },
      { title: '上次授权', dataIndex: 'last_login_time', width: 170 },
    ],
    rowKey: 'id',
    async query({ api, form, page, size }) {
      return mustOk(await api.get('/mall/listV2', { page, size: size || 50, keywords: form.keywords || '' }))
    },
    writes: [
      {
        key: 'join',
        label: '加入店群',
        needsSelection: false,
        prompt: '请输入其他店铺的店铺授权码',
        confirm: '确定用这个授权码加入店群？',
        async run({ api, input }) {
          if (!input) throw new Error('请填写授权码')
          return mustOk(await api.post('/mall/beInvite', { invite_code: input }))
        },
      },
      {
        key: 'refresh',
        label: '刷新授权码',
        danger: true,
        needsSelection: false,
        confirm: '刷新授权码后，其它已授权的店铺将无法从该店铺继续复制商品。确定刷新？',
        async run({ api }) {
          return mustOk(await api.post('/mallRelation/refreshAuthorizeCode', {}))
        },
      },
      {
        key: 'kick',
        label: '踢出店群',
        danger: true,
        confirm: '确定踢出选中的店铺？只有主店铺可以踢人。',
        async run({ api, rows }) {
          for (const row of rows) {
            const sent = await api.post('/mall/kickUpGroup', { mall_id: row.id })
            if (sent?.success === false) throw new Error(sent.msg || '踢出失败')
          }
          return { success: true }
        },
      },
      {
        key: 'leave',
        label: '退出店群',
        danger: true,
        needsSelection: false,
        confirm: '确定要退出当前的店群吗',
        async run({ api, shop }) {
          return mustOk(await api.post('/mall/signOutGroup', { mall_id: shop?.id || shop?.shop_id }))
        },
      },
    ],
  },
  {
    id: 'short',
    group: '主图视频工具',
    title: '种草短视频',
    view: 'short',
    hint: '可关联商品和已发布短视频走晓风接口。一键生成主图视频在源页面走抖店插件。',
  },
  {
    id: 'low',
    group: '低动销检测',
    title: '低动销检测',
    view: 'low',
    hint: '先列出店铺，再对选中店铺检测发品额度。检测结果按接口返回展示。',
  },
]

export const xfSections = []
for (const feature of xfFeatures) {
  if (feature.hidden) continue
  let section = xfSections.find((item) => item.title === feature.group)
  if (!section) {
    section = { title: feature.group, items: [] }
    xfSections.push(section)
  }
  section.items.push(feature)
}

export function findXf(id) {
  return xfFeatures.find((item) => item.id === id) || xfFeatures[0]
}
