export default {
  id: 'member-power-logs',
  group: '会员',
  title: '算力日志',
  source: 'zzb',
  ready: true,
  needsShop: false,
  panel: 'member-power-logs',
  tool: 'list_power_logs',
  write: false,
  fields: [
    { key: 'startTime', label: '开始日期', placeholder: 'YYYY-MM-DD' },
    { key: 'endTime', label: '结束日期', placeholder: 'YYYY-MM-DD' },
    {
      key: 'useType',
      label: '使用类型',
      type: 'select',
      options: [
        { value: '76', label: '视频自动发布' },
        { value: '82', label: '视频采集' },
        { value: '1201', label: '负向AI申诉' },
      ],
    },
  ],
  note: '默认最近 30 天。',
}
