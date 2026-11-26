<script setup>
import { computed } from 'vue'

const props = defineProps({
  result: { type: Object, default: null },
  empty: { type: String, default: '结果会显示在这里' },
  title: { type: String, default: '' },
})

const labels = {
  shopId: '店铺 ID',
  shopName: '店铺名称',
  message: '说明',
  aavid: '千川账号',
  qcShopName: '千川账号',
  status: '状态',
  statusTitle: '登录状态',
  featurePackStatus: '功能包',
  expiresTime: '到期时间',
  planId: '计划 ID',
  planName: '计划名称',
  mallId: '店铺 ID',
  memberId: '会员 ID',
  userName: '用户名',
  phone: '手机号',
  credit: '积分',
  creditDisplay: '积分（元）',
  totalPower: '算力余额',
  total: '条数',
  content: '内容',
  amount: '变动',
  typeText: '类型',
  createTime: '时间',
  goodsId: '商品 ID',
  goodsName: '商品名称',
  quantity: '库存',
}

function labelOf(key) {
  if (labels[key]) return labels[key]
  return /[\u4e00-\u9fff]/.test(key) ? key : key
}

function shopName(row) {
  return row?.shopName || row?.店铺名称 || row?.shopId || row?.店铺ID || '这家店'
}

function payloadOf(result) {
  if (!result || typeof result !== 'object') return {}
  return result.data && typeof result.data === 'object' && !Array.isArray(result.data) ? result.data : result
}

function textOf(value) {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) return value.map(textOf).filter((item) => item !== '—').join('、') || '—'
  if (typeof value === 'object') {
    const parts = Object.entries(value)
      .filter(([, item]) => item != null && item !== '' && typeof item !== 'object')
      .map(([key, item]) => `${labelOf(key)} ${item}`)
    return parts.join('，') || '—'
  }
  return String(value)
}

const body = computed(() => payloadOf(props.result))

const notices = computed(() => {
  const data = body.value
  const lines = []
  for (const row of data.invalidPackList || []) {
    lines.push(`${shopName(row)} 的功能包已失效，这项数据暂时查不了。请先在小尊宝订购功能包。`)
  }
  for (const row of data.loginOutList || []) {
    lines.push(`${shopName(row)} 的登录已失效，请先在小尊宝重新登录这家店。`)
  }
  return lines
})

const COUNT_LABEL = /单量|订单数|数量/
const SUMMARY_LABELS = ['可提现金额', '货款总金额', '应冻结金额', '待结算金额', '体验保证金余额', '应缴体验保证金']

function isMoney(key) {
  return /金额|保证金|补贴/.test(key) && !COUNT_LABEL.test(key)
}

function moneyText(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return textOf(value)
  const text = number.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `¥${text}`
}

const summary = computed(() => {
  const rows = tables.value[0]?.rows || []
  if (!rows.length) return []
  return SUMMARY_LABELS.filter((label) => label in rows[0]).map((label) => ({
    label,
    value: rows.reduce((sum, row) => sum + (Number(row[label]) || 0), 0),
  }))
})
const sheetTitle = computed(() => (summary.value.length ? '店铺明细' : props.title))

const tables = computed(() => {
  const data = body.value
  const blocks = []
  for (const list of [data.list, data.rows]) {
    if (!Array.isArray(list) || !list.length || typeof list[0] !== 'object') continue
    if (blocks.some((block) => block.rows === list)) continue
    const keys = Object.keys(list[0]).filter((key) => !['ok', 'tool', 'code', 'raw'].includes(key))
    blocks.push({ keys, rows: list })
  }
  return blocks
})

const SKIP_FACT = new Set(['ok', 'tool', 'code', 'list', 'rows', 'columns', 'message', 'raw', 'page', 'pageSize', 'hasMore', 'confirmToken', 'taskId', 'statusSource', 'keyword'])

const facts = computed(() => {
  const data = body.value
  const items = []
  for (const [key, value] of Object.entries(data || {})) {
    if (SKIP_FACT.has(key) || value == null || value === '' || Array.isArray(value)) continue
    if (typeof value === 'object') {
      for (const [inner, item] of Object.entries(value)) {
        if (item == null || item === '' || typeof item === 'object') continue
        items.push({ key: inner, label: labelOf(inner), value: textOf(item) })
      }
      continue
    }
    items.push({ key, label: labelOf(key), value: textOf(value) })
  }
  return items
})

const images = computed(() => props.result?.images || [])
const video = computed(() => props.result?.video || '')
const hasContent = computed(() => images.value.length || video.value || notices.value.length || tables.value.length || facts.value.length)
</script>

<template>
  <p v-if="!result" class="empty">{{ empty }}</p>
  <div v-else class="result-body">
    <div v-if="summary.length" class="fund-overview">
      <div class="fund-overview-title">数据总览</div>
      <div class="fund-overview-row">
        <div v-for="item in summary" :key="item.label" class="fund-overview-item">
          <strong>{{ moneyText(item.value) }}</strong>
          <span>{{ item.label }}</span>
        </div>
      </div>
    </div>
    <dl v-if="facts.length" class="fact-row">
      <div v-for="item in facts" :key="item.key">
        <dt>{{ item.label }}</dt>
        <dd>{{ item.value }}</dd>
      </div>
    </dl>
    <h3 v-if="sheetTitle && (tables.length || notices.length)">{{ sheetTitle }}</h3>
    <div v-if="images.length" class="images">
      <a v-for="url in images" :key="url" :href="url" target="_blank" rel="noopener">
        <img :src="url" alt="生成结果" />
      </a>
    </div>
    <p v-if="video"><a :href="video" target="_blank" rel="noopener">打开视频</a></p>
    <ul v-if="notices.length" class="result-notes">
      <li v-for="line in notices" :key="line">{{ line }}</li>
    </ul>
    <div v-for="(block, index) in tables" :key="index" class="table-wrap zzb-sheet">
      <table>
        <thead>
          <tr>
            <th v-for="key in block.keys" :key="key">{{ labelOf(key) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, rowIndex) in block.rows.slice(0, 50)" :key="rowIndex">
            <td v-for="key in block.keys" :key="key" :class="{ money: isMoney(key), name: key === '店铺名称' || key === 'shopName' }">
              {{ isMoney(key) ? moneyText(row[key]) : textOf(row[key]) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="!hasContent" class="empty">没有查到数据。</p>
  </div>
</template>
