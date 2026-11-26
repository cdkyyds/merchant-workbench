export default {
  id: 'member-credit-logs',
  group: '会员',
  title: '积分日志',
  source: 'zzb',
  ready: true,
  needsShop: false,
  panel: 'member-credit-logs',
  tool: 'list_credit_logs',
  write: false,
  fields: [
    { key: 'keyword', label: '关键字', placeholder: '可留空' },
    { key: 'startTime', label: '开始日期', placeholder: 'YYYY-MM-DD' },
    { key: 'endTime', label: '结束日期', placeholder: 'YYYY-MM-DD' },
  ],
  note: '默认最近 30 天。',
}
