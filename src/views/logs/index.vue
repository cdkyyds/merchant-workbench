<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { useOperationLogs, statusLabel, actionLabel } from '@/store/operationLogs.js'
import { dataDir, hasNativeStore, openDataDir, retentionDays } from '@/store/persist.js'
import { valueText } from '@/utils/aiColumns.js'

const router = useRouter()
const { logs, stats, clearLogs } = useOperationLogs()
const storagePath = dataDir || '浏览器本地存储（开发模式）'

function openDir() {
  openDataDir()
}

const featureFilter = ref('all')
const actionFilter = ref('all')
const statusFilter = ref('all')
const rangeFilter = ref('7d')
const keyword = ref('')
const expandedId = ref('')
const drawerOpen = ref(false)
const current = ref(null)
const page = ref(1)
const pageSize = 20

const featureOptions = computed(() => {
  const map = new Map()
  for (const log of logs.value) {
    const key = log.featureTitle || '其他操作'
    map.set(key, (map.get(key) || 0) + 1)
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({ value, label: `${value}（${count}）` }))
})

const filtered = computed(() => {
  const now = Date.now()
  const dayStart = new Date()
  dayStart.setHours(0, 0, 0, 0)
  const cutoff = rangeFilter.value === 'today'
    ? dayStart.getTime()
    : rangeFilter.value === '30d'
      ? now - 30 * 24 * 60 * 60 * 1000
      : rangeFilter.value === 'all'
        ? 0
        : now - 7 * 24 * 60 * 60 * 1000
  const text = keyword.value.trim().toLowerCase()
  return logs.value.filter((log) => {
    if (log.time < cutoff) return false
    if (featureFilter.value !== 'all' && (log.featureTitle || '其他操作') !== featureFilter.value) return false
    if (actionFilter.value !== 'all' && log.actionType !== actionFilter.value) return false
    if (statusFilter.value !== 'all') {
      if (statusFilter.value === 'problem') {
        if (log.status !== 'partial' && log.status !== 'failed') return false
      } else if (log.status !== statusFilter.value) return false
    }
    if (!text) return true
    const haystack = [log.title, log.featureTitle, log.shopName, log.shopId, log.taskId, ...itemsOf(log).map((item) => `${item.goodsId} ${item.goodsName}`)]
      .join(' ')
      .toLowerCase()
    return haystack.includes(text)
  })
})

const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))

const groups = computed(() => {
  const map = new Map()
  for (const log of paged.value) {
    const key = dateKey(log.time)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(log)
  }
  return [...map.entries()].map(([key, list]) => ({ key, label: dateLabel(key), list }))
})

const textCell = ({ text }) => valueText(text)
const queryColumns = [
  { title: '商品ID', dataIndex: 'goodsId', key: 'goodsId', width: 140, ellipsis: true },
  { title: '商品/店铺', dataIndex: 'goodsName', key: 'goodsName', ellipsis: true },
  { title: '状态', dataIndex: 'result', key: 'result', width: 100, customRender: textCell },
]
const actionColumns = [
  { title: '商品ID', dataIndex: 'goodsId', key: 'goodsId', width: 130, ellipsis: true },
  { title: '商品/店铺', dataIndex: 'goodsName', key: 'goodsName', ellipsis: true },
  { title: '操作前', dataIndex: 'before', key: 'before', width: 120, ellipsis: true, customRender: textCell },
  { title: '操作后', dataIndex: 'after', key: 'after', width: 120, ellipsis: true, customRender: textCell },
  { title: '结果', dataIndex: 'result', key: 'result', width: 90, customRender: textCell },
  { title: '原因', dataIndex: 'message', key: 'message', ellipsis: true, customRender: textCell },
]

function columnsOf(log) {
  return log?.actionType === 'query' ? queryColumns : actionColumns
}

function dateKey(time) {
  const date = new Date(time)
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

function dateLabel(key) {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.round((today.getTime() - date.getTime()) / (24 * 60 * 60 * 1000))
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  return `${year}年${month}月${day}日`
}

function formatTime(time) {
  const date = new Date(time)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function statusClass(status) {
  return `is-${status}`
}

function shopText(log) {
  return log.shopName || (log.shopId ? `店铺 ${log.shopId}` : '')
}

function itemsOf(log) {
  return Array.isArray(log?.items) ? log.items : []
}

function rowKey(row, index) {
  return row.goodsId || `${row.goodsName || 'row'}-${index}`
}

function unitOf(log) {
  if (log.actionType === 'query') return '条'
  if (log.actionType === 'generate') return '张'
  return '件'
}

function toggle(log) {
  expandedId.value = expandedId.value === log.id ? '' : log.id
}

function openDetail(log) {
  current.value = log
  drawerOpen.value = true
}

function filterByFeature(value) {
  featureFilter.value = value
  page.value = 1
}

function onPage(value) {
  page.value = value
}

function clearAll() {
  clearLogs()
  page.value = 1
  message.success('操作日志已清空')
}

function exportCsv() {
  const header = ['时间', '功能', '操作', '结果', '店铺', '商品数', '成功', '失败', '说明']
  const rows = filtered.value.map((log) => [
    new Date(log.time).toLocaleString('zh-CN'),
    log.featureTitle,
    actionLabel(log.actionType),
    statusLabel(log.status),
    shopText(log),
    log.itemCount || 0,
    log.successCount || 0,
    log.failedCount || 0,
    log.summary || log.error || '',
  ])
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `操作日志-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="logs-page">
    <header class="logs-head">
      <div>
        <div class="title-line">
          <h2>操作日志</h2>
          <span class="local-tag">仅本机</span>
        </div>
        <p>AI 帮你做过的增删改查，保存在本机，最多 500 条、保留 {{ retentionDays }} 天，超过自动清理。</p>
        <p class="log-path">位置：<code>{{ storagePath }}</code></p>
      </div>
      <a-space>
        <a-button v-if="hasNativeStore" @click="openDir">打开数据目录</a-button>
        <a-button @click="exportCsv">导出</a-button>
        <a-popconfirm title="确定清空全部操作日志？" ok-text="清空" cancel-text="取消" @confirm="clearAll">
          <a-button danger>清空</a-button>
        </a-popconfirm>
      </a-space>
    </header>

    <div class="stat-grid">
      <div class="stat-card">
        <span class="stat-label">今日操作</span>
        <strong class="stat-value">{{ stats.todayCount }}</strong>
        <span class="stat-unit">次</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">成功</span>
        <strong class="stat-value ok">{{ stats.successCount }}</strong>
        <span class="stat-unit">次</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">部分失败 / 失败</span>
        <strong class="stat-value warn">{{ stats.problemCount }}</strong>
        <span class="stat-unit">次</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">涉及商品</span>
        <strong class="stat-value">{{ stats.itemCount }}</strong>
        <span class="stat-unit">件</span>
      </div>
    </div>

    <div class="filter-bar">
      <a-select
        v-model:value="featureFilter"
        class="filter-feature"
        :options="[{ value: 'all', label: '全部功能' }, ...featureOptions]"
        @change="page = 1"
      />
      <a-radio-group v-model:value="actionFilter" button-style="solid" class="filter-actions" @change="page = 1">
        <a-radio-button value="all">全部</a-radio-button>
        <a-radio-button value="query">查询</a-radio-button>
        <a-radio-button value="create">新增</a-radio-button>
        <a-radio-button value="update">修改</a-radio-button>
        <a-radio-button value="delete">删除</a-radio-button>
        <a-radio-button value="generate">生成</a-radio-button>
      </a-radio-group>
      <a-select
        v-model:value="statusFilter"
        class="filter-status"
        :options="[
          { value: 'all', label: '全部结果' },
          { value: 'success', label: '成功' },
          { value: 'pending', label: '待确认' },
          { value: 'running', label: '执行中' },
          { value: 'problem', label: '部分失败 / 失败' },
        ]"
        @change="page = 1"
      />
      <a-select
        v-model:value="rangeFilter"
        class="filter-range"
        :options="[
          { value: 'today', label: '今天' },
          { value: '7d', label: '近 7 天' },
          { value: '30d', label: '近 30 天' },
          { value: 'all', label: `全部（${retentionDays} 天内）` },
        ]"
        @change="page = 1"
      />
      <a-input v-model:value="keyword" class="filter-keyword" placeholder="搜索商品、店铺、任务号" allow-clear @change="page = 1" />
    </div>

    <div v-if="!filtered.length" class="logs-empty">
      <span class="empty-icon" aria-hidden="true">
        <svg viewBox="0 0 48 48" width="48" height="48">
          <rect x="8" y="6" width="32" height="36" rx="4" fill="none" stroke="#d0d5dd" stroke-width="2" />
          <path d="M16 16h16M16 24h16M16 32h10" stroke="#d0d5dd" stroke-width="2" stroke-linecap="round" />
        </svg>
      </span>
      <h3>还没有 AI 操作记录</h3>
      <p>去工作台让 AI 帮你查商品、批量改价或生成图片，操作完成后会出现在这里。</p>
      <a-button type="primary" @click="router.push('/zzb/pdd')">去工作台</a-button>
    </div>

    <template v-else>
      <div class="log-list">
        <section v-for="group in groups" :key="group.key" class="log-group">
          <div class="date-head">{{ group.label }}</div>
          <article v-for="log in group.list" :key="log.id" class="log-card">
            <div class="log-time">{{ formatTime(log.time) }}</div>
            <div class="log-body">
              <div class="log-title-row">
                <a-tag class="feature-tag" @click="filterByFeature(log.featureTitle)">{{ log.featureTitle }}</a-tag>
                <span class="log-title">{{ log.title }}</span>
                <span class="status-pill" :class="statusClass(log.status)">{{ statusLabel(log.status) }}</span>
              </div>
              <div class="log-meta">
                <span v-if="shopText(log)">{{ shopText(log) }}</span>
                <span v-if="log.status === 'pending' && log.summary">{{ log.summary }}</span>
                <span v-if="log.itemCount && log.actionType === 'query'">共 {{ log.itemCount }} 条</span>
                <span v-else-if="log.itemCount">共 {{ log.itemCount }} {{ unitOf(log) }} · 成功 {{ log.successCount }}<template v-if="log.failedCount"> · 失败 {{ log.failedCount }}</template></span>
                <span v-else-if="log.summary">{{ log.summary }}</span>
                <span v-if="log.error" class="log-error">{{ log.error }}</span>
              </div>
              <div class="log-actions">
                <button type="button" class="link-btn" @click="toggle(log)">
                  {{ expandedId === log.id ? '收起明细' : '展开明细' }}
                </button>
                <button type="button" class="link-btn" @click="openDetail(log)">查看详情</button>
              </div>
              <div v-if="expandedId === log.id" class="log-detail">
                <a-table
                  v-if="itemsOf(log).length"
                  :columns="columnsOf(log)"
                  :data-source="itemsOf(log).slice(0, 5)"
                  :pagination="false"
                  :scroll="{ x: 640 }"
                  size="small"
                  :row-key="rowKey"
                />
                <div v-else class="no-items">这次操作没有商品明细。</div>
                <button v-if="itemsOf(log).length > 5" type="button" class="link-btn" @click="openDetail(log)">
                  查看全部 {{ itemsOf(log).length }} 条
                </button>
              </div>
            </div>
          </article>
        </section>
      </div>

      <div class="logs-pager">
        <a-pagination
          :current="page"
          :page-size="pageSize"
          :total="filtered.length"
          :show-size-changer="false"
          size="small"
          @change="onPage"
        />
      </div>
    </template>

    <a-drawer v-model:open="drawerOpen" title="操作详情" width="720">
      <template v-if="current">
        <div class="drawer-head">
          <a-tag class="feature-tag">{{ current.featureTitle }}</a-tag>
          <span class="status-pill" :class="statusClass(current.status)">{{ statusLabel(current.status) }}</span>
          <span class="drawer-time">{{ new Date(current.time).toLocaleString('zh-CN') }}</span>
        </div>
        <h3 class="drawer-title">{{ current.title }}</h3>
        <p v-if="current.summary && current.summary !== current.title" class="drawer-summary">{{ current.summary }}</p>

        <div class="drawer-grid">
          <div><span>操作类型</span><strong>{{ actionLabel(current.actionType) }}</strong></div>
          <div><span>店铺</span><strong>{{ shopText(current) || '—' }}</strong></div>
          <div><span>涉及数量</span><strong>{{ current.itemCount || 0 }} {{ unitOf(current) }}</strong></div>
          <div v-if="current.actionType !== 'query'"><span>成功 / 失败</span><strong>{{ current.successCount || 0 }} / {{ current.failedCount || 0 }}</strong></div>
        </div>

        <h4 class="drawer-section">{{ current.actionType === 'query' ? '查询结果' : '操作明细' }}</h4>
        <a-table
          v-if="itemsOf(current).length"
          :columns="columnsOf(current)"
          :data-source="itemsOf(current)"
          :pagination="itemsOf(current).length > 20 ? { pageSize: 20 } : false"
          size="small"
          :row-key="rowKey"
        />
        <div v-else class="no-items">这次操作没有商品明细。</div>
      </template>
    </a-drawer>
  </div>
</template>

<style scoped>
.logs-page { padding: 20px 24px 32px; max-width: 1220px; }
.logs-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.logs-head h2 { margin: 0 0 6px; font-size: 20px; color: #1d2129; }
.title-line { display: flex; align-items: center; gap: 8px; }
.local-tag { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 6px; background: #e8ffea; color: #00a870; font-size: 11px; }
.logs-head p { margin: 0; color: #86909c; font-size: 13px; }
.log-path { margin-top: 4px; color: #98a2b3; font-size: 12px; word-break: break-all; }
.log-path code { color: #4e5969; }
.stat-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
.stat-card { display: flex; align-items: baseline; gap: 6px; padding: 12px 14px; border: 1px solid #f0f0f0; border-radius: 8px; background: #fff; }
.stat-label { color: #86909c; font-size: 12px; }
.stat-value { color: #1d2129; font-size: 22px; font-weight: 600; }
.stat-value.ok { color: #00a870; }
.stat-value.warn { color: #ff7d00; }
.stat-unit { color: #86909c; font-size: 12px; }
.filter-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px; margin-bottom: 14px; border: 1px solid #f0f0f0; border-radius: 8px; background: #fff; }
.filter-feature { width: 200px; }
.filter-actions :deep(.ant-radio-button-wrapper) { padding: 0 10px; }
.filter-status { width: 140px; }
.filter-range { width: 120px; }
.filter-keyword { width: 220px; }
.log-list { display: flex; flex-direction: column; gap: 18px; }
.date-head { position: sticky; top: 0; z-index: 2; padding: 4px 2px 8px; background: #f7f8fa; color: #86909c; font-size: 12px; font-weight: 500; }
.log-card { display: flex; gap: 16px; padding: 14px 16px; margin-bottom: 8px; border: 1px solid #f0f0f0; border-radius: 8px; background: #fff; }
.log-time { width: 42px; flex: none; color: #86909c; font-size: 12px; line-height: 22px; }
.log-body { flex: 1; min-width: 0; }
.log-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.feature-tag { margin: 0; border: 0; background: #eef2ff; color: #3244df; cursor: pointer; }
.log-title { color: #1d2129; font-size: 14px; font-weight: 500; }
.status-pill { display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: 10px; font-size: 11px; white-space: nowrap; }
.status-pill.is-success { color: #00a870; background: #e8ffea; }
.status-pill.is-partial { color: #ff7d00; background: #fff7e8; }
.status-pill.is-failed { color: #f53f3f; background: #ffece8; }
.status-pill.is-pending { color: #ff7d00; background: #fff7e8; }
.status-pill.is-running { color: #3244df; background: #eef2ff; }
.log-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; color: #86909c; font-size: 12px; line-height: 1.6; }
.log-error { color: #f53f3f; }
.log-actions { display: flex; gap: 14px; margin-top: 8px; }
.link-btn { padding: 0; border: 0; background: transparent; color: #3244df; font-size: 12px; cursor: pointer; }
.link-btn:focus-visible { outline: 2px solid #3244df; outline-offset: 2px; }
.log-detail { margin-top: 10px; padding-top: 10px; border-top: 1px dashed #eef0f3; }
.no-items { padding: 12px 0; color: #86909c; font-size: 12px; }
.logs-pager { display: flex; justify-content: flex-end; margin-top: 16px; }
.logs-empty { padding: 56px 20px; border: 1px solid #f0f0f0; border-radius: 8px; background: #fff; text-align: center; }
.empty-icon { display: inline-flex; margin-bottom: 8px; }
.logs-empty h3 { margin: 0 0 6px; color: #1d2129; font-size: 15px; }
.logs-empty p { margin: 0 0 16px; color: #86909c; font-size: 13px; }
.drawer-head { display: flex; align-items: center; gap: 10px; }
.drawer-time { margin-left: auto; color: #86909c; font-size: 12px; }
.drawer-title { margin: 12px 0 4px; color: #1d2129; font-size: 17px; }
.drawer-summary { margin: 0 0 14px; color: #4e5969; font-size: 13px; }
.drawer-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; padding: 12px; border-radius: 8px; background: #f7f8fa; }
.drawer-grid div { display: flex; flex-direction: column; gap: 4px; }
.drawer-grid span { color: #86909c; font-size: 11px; }
.drawer-grid strong { color: #1d2129; font-size: 13px; font-weight: 500; }
.drawer-section { margin: 18px 0 8px; color: #1d2129; font-size: 13px; }
@media (max-width: 900px) {
  .stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .filter-feature, .filter-keyword { width: 100%; }
  .log-card { flex-direction: column; gap: 6px; }
  .log-time { width: auto; }
}
</style>
