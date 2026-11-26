import { xfPublic } from '@/api/xf.js'
import { holdXfConfirm } from '@/composables/useAgentChat.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { findXf } from './catalog.js'

function formOf(feature, args) {
  const form = {}
  for (const field of feature.filters || []) {
    form[field.key] = args?.[field.key] ?? field.default ?? ''
  }
  return form
}

function previewTool(feature, write) {
  const name = `preview_xf_${feature.id.replace(/-/g, '_')}_${write.key}`
  return {
    name,
    description: `${feature.title}：${write.label}。先给出将要执行的对象，等用户确认后才真正调用晓风。`,
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'string', description: '编号，多个用逗号分隔。商品填商品ID，记录填记录ID，店铺填店铺ID。' },
        input: { type: 'string', description: write.prompt || '补充内容，例如授权码' },
      },
    },
  }
}

export function xfScope(featureId) {
  const feature = findXf(featureId)
  const tools = []
  const executors = {}
  let primary = ''
  if (!feature) return { tools, executors, primary }

  if (feature.query) {
    const name = `xf_${feature.id.replace(/-/g, '_')}_query`
    const properties = { page: { type: 'integer', description: '页码，从 1 开始' } }
    for (const field of feature.filters || []) properties[field.key] = { type: 'string', description: field.label }
    tools.push({
      name,
      description: `查询${feature.title}。只读，使用当前晓风店铺。`,
      inputSchema: { type: 'object', properties },
    })
    executors[name] = async (args) => {
      const api = useXfShop()
      await api.ensure()
      const page = await feature.query({
        api,
        form: formOf(feature, args),
        page: Number(args?.page) || 1,
        size: 20,
        shop: api.current.value,
      })
      return { rows: xfPublic(page.rows || []).slice(0, 30), total: page.total || 0, msg: page.msg || '' }
    }
    primary = name
  }

  for (const write of feature.writes || []) {
    const tool = previewTool(feature, write)
    tools.push(tool)
    executors[tool.name] = async (args) => {
      const api = useXfShop()
      await api.ensure()
      const ids = String(args?.ids || '').split(/[,，\s]+/).filter(Boolean)
      const rows = ids.map((id) => ({ id, ItemId: id, shop_id: id }))
      const token = `${tool.name}-${Date.now()}`
      holdXfConfirm(token, () => write.run({
        api,
        rows,
        shop: api.current.value,
        input: args?.input || '',
      }))
      return {
        confirmToken: token,
        rows: [{ 动作: write.label, 数量: ids.length || (write.needsSelection === false ? '当前店铺' : 0), 说明: write.confirm || write.label }],
        summary: write.confirm || write.label,
      }
    }
  }

  if (feature.id === 'link') {
    tools.push({
      name: 'preview_xf_link',
      description: '链接铺货预览。links 用换行或空格分隔，templateId 不填则用店铺第一个模板。会消耗算力，必须等用户确认。',
      inputSchema: {
        type: 'object',
        properties: {
          links: { type: 'string', description: '商品链接' },
          templateId: { type: 'string', description: '铺货模板编号' },
        },
        required: ['links'],
      },
    })
    executors.preview_xf_link = async (args) => {
      const list = String(args.links || '').split(/\s+/).filter((item) => /^https?:\/\//.test(item))
      const token = `preview-xf-link-${Date.now()}`
      holdXfConfirm(token, async () => {
        const api = useXfShop()
        await api.ensure()
        const data = await api.post('/productMoveV2/productPreview', {
          templateId: args.templateId || '',
          links: list,
          startMove: false,
        })
        if (data?.success === false) throw new Error(data.msg || '预览失败')
        return { msg: data.msg || '预览已提交' }
      })
      return { confirmToken: token, rows: [{ 链接数: list.length }], summary: '确认后开始铺货预览' }
    }
    primary = primary || 'preview_xf_link'
  }

  if (feature.id === 'roi') {
    tools.push({
      name: 'xf_roi_calculate',
      description: '按晓风 ROI 计算器计算。售价和成本必填，单位是元，费率是百分数。',
      inputSchema: {
        type: 'object',
        properties: {
          sellingPrice: { type: 'number', description: '商品售价，元' },
          productCost: { type: 'number', description: '商品成本，元' },
          shippingCost: { type: 'number', description: '运费，元' },
          returnRate: { type: 'number', description: '退货率，百分数' },
          serviceRate: { type: 'number', description: '平台服务费率，百分数' },
          otherCost: { type: 'number', description: '其他成本，元' },
        },
        required: ['sellingPrice', 'productCost'],
      },
    })
    executors.xf_roi_calculate = async (args) => {
      const sellingPrice = Number(args.sellingPrice) || 0
      const productCost = Number(args.productCost) || 0
      const shipping = Number(args.shippingCost) || 0
      const returnRate = Number(args.returnRate) || 0
      const serviceRate = Number(args.serviceRate) || 0
      const other = Number(args.otherCost) || 0
      const actual = (100 - returnRate) / 100
      const gross = sellingPrice - productCost
      const net = (gross - shipping - other - (sellingPrice * serviceRate) / 100) * actual
      return {
        rows: [{
          毛利润: gross.toFixed(2),
          纯利润: net.toFixed(2),
          预估ROI: gross > 0 ? (sellingPrice / gross).toFixed(3) : '0',
          保本ROI: net > 0 ? (sellingPrice / net).toFixed(3) : '0',
        }],
        total: 1,
      }
    }
    primary = 'xf_roi_calculate'
  }

  return { tools, executors, primary }
}
