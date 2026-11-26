const ENUM_LABELS = [
  [/\bhas_?more\s*=\s*true\b/gi, '还有更多页'],
  [/\bhas_?more\s*=\s*false\b/gi, '已全部加载'],
  [/\bon_?sale\b/gi, '在售'],
  [/\boff_?sale\b/gi, '已下架'],
  [/\bsold_?out\b/gi, '已售罄'],
  [/\bpending\b/gi, '待处理'],
  [/\brunning\b/gi, '执行中'],
  [/\bonline\b/gi, '在线'],
  [/\boffline\b/gi, '离线'],
]

/** 把模型回复统一成商家能读的纯文本：去掉 Markdown、英文枚举、下划线字段名 */
export function toPlainText(text) {
  if (!text) return ''
  let out = String(text)
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').trim())
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '· ')
    .replace(/\|/g, ' ')
  for (const [pattern, label] of ENUM_LABELS) out = out.replace(pattern, label)
  return out
    .replace(/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const STATUS_WORDS = {
  on_sale: '在售',
  off_sale: '已下架',
  sold_out: '已售罄',
  active: '进行中',
  upcoming: '未开始',
  ended: '已结束',
  pending: '待处理',
  running: '执行中',
  completed: '已完成',
  draft: '草稿',
  publishing: '发布中',
  rejected: '已驳回',
  valid: '有效',
  expired: '已失效',
  managed: '已托管',
  unmanaged: '未托管',
  goods: '普通商品',
}

export function statusWord(value) {
  if (value == null || value === '') return ''
  if (typeof value === 'boolean') return value ? '是' : '否'
  return STATUS_WORDS[value] || String(value)
}
