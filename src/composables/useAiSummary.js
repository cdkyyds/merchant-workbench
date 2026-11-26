import { ref } from 'vue'
import { isAiConfigured, requestAiChat } from '@/store/ai.js'
import { toPlainText, statusWord } from '@/utils/plainText.js'

const NAME_KEYS = ['goodsName', 'shopName', 'activityName', 'batchName', 'title', 'name']
const STATUS_KEYS = ['onSale', 'status', 'state', 'result']
const NUM_KEYS = ['quantity', 'stock', 'discountYuan', 'minGroupPriceYuan', 'takenQuantity', 'initQuantity']

const STATUS_BY_TOOL = {
  list_pdd_coupons: { 0: '全部', 2: '生效中', 3: '已结束', 4: '待激活' },
  list_pdd_marketing_activities: { 1: '未开始', 2: '进行中', 4: '已结束' },
  list_pdd_videos: { 0: '待审核', 1: '已通过', 2: '已驳回' },
  query_dy_on_sale_orders: { 1: '待支付', 2: '待发货', 3: '已发货', 4: '已完成', 5: '已关闭' },
}

function pickName(row) {
  for (const key of NAME_KEYS) {
    if (row[key]) return String(row[key]).slice(0, 24)
  }
  return ''
}

function pickStatus(row, tool) {
  for (const key of STATUS_KEYS) {
    const value = row[key]
    if (value === undefined || value === null || value === '') continue
    const table = STATUS_BY_TOOL[tool]
    if (table && typeof value === 'number' && table[value]) return table[value]
    if (typeof value === 'number') continue
    const word = statusWord(value)
    if (word) return word
  }
  return ''
}

/** 把工具返回整理成中文事实，不把原始字段名交给模型 */
export function buildFacts({ feature, tool, data }) {
  const rows = Array.isArray(data?.rows) ? data.rows : (Array.isArray(data?.list) ? data.list : [])
  const facts = { 页面: feature || '当前页面' }

  const total = data?.total ?? data?.goodsTotal
  if (total != null) facts.总数 = Number(total)
  facts.本页条数 = rows.length
  if (data?.page) facts.当前页 = Number(data.page)
  if (data?.hasMore === true) facts.还有更多页 = true
  if (data?.scanned != null) facts.本页扫描 = Number(data.scanned)

  if (Array.isArray(data?.summary) && data.summary.length) {
    facts.汇总 = data.summary
      .map((item) => `${item.title || ''}${item.value ?? ''}${item.unit || ''}`)
      .filter(Boolean)
      .join('，')
  }
  if (Array.isArray(data?.skippedShops) && data.skippedShops.length) {
    facts.跳过的店铺 = data.skippedShops.map((shop) => `${shop.shopName || shop.shopId}（${shop.reason || '不可用'}）`)
  }
  if (data?.message) facts.提示 = String(data.message)

  const statusCount = {}
  for (const row of rows) {
    const word = pickStatus(row, tool)
    if (word) statusCount[word] = (statusCount[word] || 0) + 1
  }
  if (Object.keys(statusCount).length) facts.状态分布 = statusCount

  const seen = new Set()
  const samples = []
  for (const row of rows) {
    const name = pickName(row)
    if (!name || seen.has(name)) continue
    seen.add(name)
    const item = { 名称: name }
    for (const key of NUM_KEYS) {
      if (row[key] === undefined || row[key] === null || row[key] === '') continue
      const label = key === 'quantity' || key === 'stock' ? '库存' : key === 'discountYuan' ? '优惠金额' : key
      item[label] = row[key]
    }
    samples.push(item)
    if (samples.length >= 5) break
  }
  if (samples.length) facts.部分商品 = samples

  return facts
}

export function useAiSummary() {
  const text = ref('')
  const loading = ref(false)
  const error = ref('')
  let seq = 0

  function reset() {
    seq += 1
    text.value = ''
    error.value = ''
    loading.value = false
  }

  async function summarize({ feature, tool, data, mode = 'query' }) {
    reset()
    if (!isAiConfigured()) return
    const rows = Array.isArray(data?.rows) ? data.rows : (Array.isArray(data?.list) ? data.list : [])
    if (mode === 'query' && !rows.length && !data?.summary && !data?.total) return

    const current = seq
    loading.value = true
    try {
      const facts = buildFacts({ feature, tool, data })
      const modeHint = mode === 'preview'
        ? '这是预览，还没真正执行。'
        : mode === 'task'
          ? '这是任务进度或结果。'
          : '这是查询结果。'
      const messages = [
        {
          role: 'system',
          content: [
            '你在给电商商家做结果解读，读者是店主，不是程序员。',
            modeHint,
            '只根据提供的事实说话，不要编造数字。',
            '输出 2 到 3 行，每行一句话，直接讲结论、异常、下一步。',
            '禁止出现：英文、字段名、接口、参数、页码、样例、截断、返回条数这类技术词。',
            '不要评论数据是否完整，不要说“需向接口文档确认”，不要建议用户去看文档。',
            '没有异常就说没有异常，不要硬凑。',
            '示例输出：',
            '共 194 个活动，其中 152 个进行中、42 个已结束。',
            '有 6 个活动将在今天结束，注意及时续期。',
            '接下来可以帮你看某个活动的折扣和库存。',
          ].join('\n'),
        },
        {
          role: 'user',
          content: JSON.stringify(facts),
        },
      ]
      const payload = await requestAiChat({ messages, temperature: 0.2 })
      if (current !== seq) return
      text.value = toPlainText(payload.choices?.[0]?.message?.content || '')
    } catch (err) {
      if (current !== seq) return
      error.value = err instanceof Error ? err.message : 'AI 解读失败'
    } finally {
      if (current === seq) loading.value = false
    }
  }

  return { text, loading, error, summarize, reset }
}
