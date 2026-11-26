<script setup>
import { computed, reactive, watch } from 'vue'
import { features } from '@/views/catalog.js'
import { xfSections } from '@/views/xf/catalog.js'
import { zzbMenus } from '@/views/zzb/platforms.js'
import { useRoute, useRouter } from 'vue-router'
import { useCapabilities } from '@/store/capabilities.js'
import { useOperationLogs } from '@/store/operationLogs.js'

const route = useRoute()
const router = useRouter()
const capabilities = useCapabilities()
const { logs: operationLogs } = useOperationLogs()
const fyItems = features.filter((item) => item.source === 'fy')

const pddCards = zzbMenus.filter((menu) => menu.platform === 'pdd')
const dyMenu = zzbMenus.find((menu) => menu.id === 'dy')
const qcMenu = zzbMenus.find((menu) => menu.id === 'qc')

const groups = [
  { id: 'pdd', label: '拼多多', badge: '拼', tone: 'pdd' },
  { id: 'dy', label: '抖店', badge: '抖', tone: 'dy' },
  { id: 'xf', label: '晓风', badge: '晓', tone: 'xf' },
  { id: 'fy', label: '飞影', badge: '飞', tone: 'fy' },
  { id: 'model', label: '模型', badge: '模', tone: 'model' },
]

const OPEN_KEY = 'workbench.nav.open'

function readOpen() {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || '[]'))
  } catch {
    return new Set()
  }
}

const open = reactive(readOpen())

function saveOpen() {
  localStorage.setItem(OPEN_KEY, JSON.stringify([...open]))
}

const routeGroup = computed(() => {
  if (route.params.platform === 'pdd') return 'pdd'
  if (route.params.platform === 'dy' || route.params.platform === 'qc') return 'dy'
  if (route.meta.source === 'fy' || String(route.name || '').startsWith('fy-')) return 'fy'
  if (route.meta.source === 'xf' || String(route.path || '').startsWith('/xf/')) return 'xf'
  if (route.name === 'model' || route.name === 'ai') return 'model'
  return ''
})

watch(routeGroup, (group) => {
  if (group) {
    open.add(group)
    saveOpen()
  }
}, { immediate: true })

function toggle(id) {
  if (open.has(id)) open.delete(id)
  else open.add(id)
  saveOpen()
}

const GROUP_REQUIRES = {
  pdd: 'zzb',
  dy: 'zzb',
  fy: 'fy',
  xf: 'xf',
}

function isLocked(id) {
  const requires = GROUP_REQUIRES[id]
  return requires ? !capabilities.isUnlocked(requires) : false
}

function onGroupClick(id) {
  if (isLocked(id)) {
    if (route.path === '/connect') return
    const current = route.fullPath.startsWith('/connect') ? '' : route.fullPath
    router.push({
      path: '/connect',
      query: {
        provider: GROUP_REQUIRES[id] || 'zzb',
        ...(current ? { redirect: current } : {}),
      },
    })
    return
  }
  toggle(id)
}

function countOf(group) {
  if (group.id === 'pdd') {
    return pddCards.reduce((sum, menu) => sum + menu.sections.reduce((n, section) => n + section.items.length, 0), 0)
  }
  if (group.id === 'dy') {
    const count = (menu) => (menu ? menu.sections.reduce((n, section) => n + section.items.length, 0) : 0)
    return count(dyMenu) + count(qcMenu)
  }
  if (group.id === 'fy') return fyItems.length
  if (group.id === 'xf') return xfSections.reduce((sum, section) => sum + section.items.length, 0)
  return 1
}

function itemTo(menu, feature) {
  return {
    name: 'zzb-platform',
    params: { platform: menu.platform || menu.id },
    query: feature ? { feature } : {},
  }
}

function itemActive(platformId, feature) {
  if (route.params.platform !== platformId) return false
  const current = typeof route.query.feature === 'string' ? route.query.feature : ''
  return feature ? current === feature : !current
}
</script>

<template>
  <nav class="side-nav" aria-label="功能">
    <div class="side-label">平台导航</div>

    <section v-for="group in groups" :key="group.id" class="nav-group">
      <button
        type="button"
        class="nav-group-head"
        :class="[group.tone, { locked: isLocked(group.id), active: routeGroup === group.id && !isLocked(group.id) }]"
        :aria-expanded="!isLocked(group.id) && open.has(group.id)"
        :aria-label="`${group.label}${isLocked(group.id) ? '，未接入，点击配置' : ''}`"
        :title="isLocked(group.id) ? '未接入，点击配置' : ''"
        @click="onGroupClick(group.id)"
      >
        <span class="nav-group-icon" :class="group.tone">{{ group.badge }}</span>
        <span class="nav-group-label">{{ group.label }}</span>
        <span v-if="isLocked(group.id)" class="nav-lock" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
            <rect x="3.5" y="7" width="9" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
          <span>未接入</span>
        </span>
        <span v-else class="nav-group-count">{{ countOf(group) }}</span>
        <span v-if="!isLocked(group.id)" class="nav-caret" :class="{ open: open.has(group.id) }">
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
      </button>

      <div v-show="!isLocked(group.id) && open.has(group.id)" class="nav-group-body">
        <template v-if="group.id === 'pdd'">
          <div v-for="menu in pddCards" :key="menu.id" class="nav-sub">
            <div class="nav-sub-title">{{ menu.title }}</div>
            <div v-for="section in menu.sections" :key="section.title" class="nav-section">
              <div class="nav-section-title">{{ section.title }}</div>
              <RouterLink
                v-for="item in section.items"
                :key="item.id"
                custom
                :to="itemTo(menu, item.feature)"
                v-slot="{ href, navigate }"
              >
                <a
                  :href="href"
                  class="nav-item"
                  :class="{ active: itemActive(menu.platform || menu.id, item.feature) }"
                  :aria-current="itemActive(menu.platform || menu.id, item.feature) ? 'page' : undefined"
                  @click="navigate"
                >
                  <span class="nav-dot" aria-hidden="true" />
                  {{ item.title }}
                </a>
              </RouterLink>
            </div>
          </div>
        </template>

        <template v-else-if="group.id === 'dy'">
          <div v-if="dyMenu" class="nav-sub">
            <div class="nav-sub-title">{{ dyMenu.title }}</div>
            <div v-for="section in dyMenu.sections" :key="section.title" class="nav-section">
              <div class="nav-section-title">{{ section.title }}</div>
              <RouterLink
                v-for="item in section.items"
                :key="item.id"
                custom
                :to="itemTo(dyMenu, item.feature)"
                v-slot="{ href, navigate }"
              >
                <a
                  :href="href"
                  class="nav-item"
                  :class="{ active: itemActive(dyMenu.platform || dyMenu.id, item.feature) }"
                  :aria-current="itemActive(dyMenu.platform || dyMenu.id, item.feature) ? 'page' : undefined"
                  @click="navigate"
                >
                  <span class="nav-dot" aria-hidden="true" />
                  {{ item.title }}
                </a>
              </RouterLink>
            </div>
          </div>
          <div v-if="qcMenu" class="nav-sub">
            <div class="nav-sub-title">{{ qcMenu.title }}</div>
            <div v-for="section in qcMenu.sections" :key="section.title" class="nav-section">
              <div class="nav-section-title">{{ section.title }}</div>
              <RouterLink
                v-for="item in section.items"
                :key="item.id"
                custom
                :to="itemTo(qcMenu, item.feature)"
                v-slot="{ href, navigate }"
              >
                <a
                  :href="href"
                  class="nav-item"
                  :class="{ active: itemActive(qcMenu.platform || qcMenu.id, item.feature) }"
                  :aria-current="itemActive(qcMenu.platform || qcMenu.id, item.feature) ? 'page' : undefined"
                  @click="navigate"
                >
                  <span class="nav-dot" aria-hidden="true" />
                  {{ item.title }}
                </a>
              </RouterLink>
            </div>
          </div>
        </template>

        <template v-else-if="group.id === 'xf'">
          <div v-for="section in xfSections" :key="section.title" class="nav-section">
            <div class="nav-section-title">{{ section.title }}</div>
            <RouterLink
              v-for="item in section.items"
              :key="item.id"
              :to="{ name: 'xf-feature', params: { feature: item.id } }"
              class="nav-item"
              :class="{ active: route.params.feature === item.id }"
            >
              <span class="nav-dot" aria-hidden="true" />
              {{ item.title }}
              <em v-if="item.badge" class="nav-mark" :class="item.badge === 'NEW' ? 'is-new' : 'is-hot'">{{ item.badge }}</em>
            </RouterLink>
          </div>
        </template>

        <template v-else-if="group.id === 'fy'">
          <RouterLink
            v-for="item in fyItems"
            :key="item.id"
            :to="{ name: item.id }"
            class="nav-item nav-item-fy"
            active-class="active"
          >
            <span class="nav-dot" aria-hidden="true" />
            {{ item.title }}
          </RouterLink>
        </template>

        <template v-else-if="group.id === 'model'">
          <RouterLink to="/model" class="nav-item" active-class="active">
            <span class="nav-dot" aria-hidden="true" />
            模型配置
          </RouterLink>
        </template>
      </div>
    </section>

    <div class="side-footer">
      <RouterLink to="/logs" class="nav-item nav-member" active-class="active">
        <span class="nav-dot" aria-hidden="true" />
        操作日志
        <span v-if="operationLogs.length" class="nav-log-count">{{ operationLogs.length }}</span>
      </RouterLink>
      <RouterLink to="/zzb/member" class="nav-item nav-member" active-class="active">
        <span class="nav-dot" aria-hidden="true" />
        会员中心
      </RouterLink>
    </div>
  </nav>
</template>

<style scoped>
.side-nav {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 12px 8px 10px;
  background: #fff;
  border-right: 1px solid #eef0f3;
  overflow-y: auto;
  box-sizing: border-box;
}
.side-nav::-webkit-scrollbar { width: 6px; }
.side-nav::-webkit-scrollbar-thumb { background: #e5e6eb; border-radius: 3px; }
.side-label {
  padding: 2px 10px 8px;
  color: #98a2b3;
  font-size: 11px;
  letter-spacing: 0.08em;
}
.nav-group + .nav-group { margin-top: 2px; }
.nav-group-head {
  width: 100%;
  min-height: 38px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.nav-group-head:hover { background: #f5f6f8; }
.nav-group-head:focus-visible { outline: 2px solid #3244df; outline-offset: -2px; }
.nav-group-head.active.pdd { background: #fff3f1; }
.nav-group-head.active.pdd .nav-group-label { color: #d4380d; }
.nav-group-head.active.dy { background: #eef4ff; }
.nav-group-head.active.dy .nav-group-label { color: #1d39c4; }
.nav-group-head.active.fy { background: #f5f1ff; }
.nav-group-head.active.fy .nav-group-label { color: #6d3be4; }
.nav-group-head.active.xf { background: #e8f3ff; }
.nav-group-head.active.xf .nav-group-label { color: #0068ff; }
.nav-group-head.active.model { background: #eafaf1; }
.nav-group-head.active.model .nav-group-label { color: #067a46; }
.nav-group-icon {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 11.5px;
  font-weight: 700;
  flex: none;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
}
.nav-group-icon.pdd { background: linear-gradient(135deg, #ff5a4e, #e02e24); }
.nav-group-icon.dy { background: linear-gradient(135deg, #4c8dff, #1f6bff); }
.nav-group-icon.fy { background: linear-gradient(135deg, #9a7bff, #7b4dff); }
.nav-group-icon.xf { background: linear-gradient(135deg, #3d8bff, #0068ff); }
.nav-group-icon.model { background: linear-gradient(135deg, #2fd07a, #00b42a); }
.nav-group-label { flex: 1; color: #1d2129; font-size: 13.5px; font-weight: 600; letter-spacing: 0.01em; }
.nav-group-count {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 9px;
  background: #f2f3f5;
  color: #86909c;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
}
.nav-caret { display: inline-flex; color: #98a2b3; transition: transform 0.18s ease; }
.nav-caret.open { transform: rotate(180deg); }
.nav-lock {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 6px;
  border-radius: 6px;
  background: #fff7e8;
  color: #ff7d00;
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
}
.nav-group-head.locked .nav-group-label { color: #86909c; }
.nav-group-head.locked:hover { background: #fafbfc; }
.nav-group-body { position: relative; padding: 2px 0 8px; }
.nav-group-body::before {
  content: '';
  position: absolute;
  left: 19px;
  top: 6px;
  bottom: 10px;
  width: 1px;
  background: #f0f1f3;
}
.nav-sub { margin: 2px 0 4px; }
.nav-sub-title {
  padding: 8px 10px 2px 44px;
  color: #344054;
  font-size: 12px;
  font-weight: 600;
}
.nav-section { margin-top: 2px; }
.nav-section-title {
  padding: 7px 10px 2px 44px;
  color: #98a2b3;
  font-size: 11px;
  letter-spacing: 0.02em;
}
.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 10px 0 44px;
  border-radius: 6px;
  color: #475467;
  font-size: 12.5px;
  text-decoration: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.nav-item:hover { background: #f5f6f8; color: #1d2129; }
.nav-item:focus-visible { outline: 2px solid #3244df; outline-offset: -2px; }
.nav-item.active {
  background: #eef2ff;
  color: #3244df;
  font-weight: 500;
  box-shadow: inset 2px 0 0 #3244df;
}
.nav-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #d0d5dd;
  flex: none;
}
.nav-item.active .nav-dot { background: #3244df; }
.nav-mark { margin-left: auto; font-style: normal; font-size: 10px; line-height: 16px; padding: 0 5px; border-radius: 8px; color: #fff; }
.nav-mark.is-hot { background: #f53f3f; }
.nav-mark.is-new { background: #00b42a; }
.nav-item-fy { padding-left: 44px; }
.side-footer { margin-top: auto; padding: 10px 4px 4px; border-top: 1px solid #eef0f3; }
.nav-member { padding-left: 10px; }
.nav-log-count {
  margin-left: auto;
  min-width: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: #f2f3f5;
  color: #86909c;
  font-size: 10px;
  line-height: 16px;
  text-align: center;
}
@media (prefers-reduced-motion: reduce) {
  .nav-group-head, .nav-item, .nav-caret { transition: none; }
}

</style>

