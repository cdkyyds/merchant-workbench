<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCapabilities } from '@/store/capabilities.js'
import { useOperationLogs } from '@/store/operationLogs.js'
import { connectLocation, featureTree, railKey } from '@/navigation/chrome.js'
import RailGlyph from '@/components/menu/RailGlyph.vue'

const route = useRoute()
const router = useRouter()
const capabilities = useCapabilities()
const { logs: operationLogs } = useOperationLogs()
const picked = ref('')
const rail = computed(() => picked.value || railKey(route))
const tree = computed(() => featureTree(route, rail.value))

const platforms = [
  { id: 'dy', label: '抖店', icon: 'note' },
  { id: 'pdd', label: '拼多多', icon: 'tag' },
  { id: 'draw', label: '作图', icon: 'image' },
]

const extras = [
  { id: 'connect', label: '接入配置', icon: 'plug', to: '/connect' },
  { id: 'model', label: '模型配置', icon: 'sliders', to: '/model' },
  { id: 'logs', label: '操作日志', icon: 'list', to: '/logs' },
  { id: 'member', label: '会员中心', icon: 'user', lock: 'zzb' },
]

const entries = {
  member: { name: 'zzb-platform', params: { platform: 'member' } },
}

const FOLDER_KEY = 'workbench.menu.folders'
const open = reactive(new Set())
let foldersReady = false

function readFolders() {
  try {
    const raw = localStorage.getItem(FOLDER_KEY)
    if (raw == null) return null
    return new Set(JSON.parse(raw))
  } catch {
    return new Set()
  }
}

function saveFolders() {
  localStorage.setItem(FOLDER_KEY, JSON.stringify([...open]))
}

function walkFolders(rows, visit) {
  for (const row of rows || []) {
    if (!row.children?.length) continue
    visit(row)
    walkFolders(row.children, visit)
  }
}

function holdsActive(row) {
  if (row.active) return true
  return (row.children || []).some((child) => holdsActive(child))
}

watch(tree, (rows) => {
  if (!foldersReady) {
    const saved = readFolders()
    if (saved) saved.forEach((id) => open.add(id))
    else walkFolders(rows, (row) => open.add(row.id))
    foldersReady = true
  }
  walkFolders(rows, (row) => {
    if (holdsActive(row)) open.add(row.id)
  })
  saveFolders()
}, { immediate: true })

function toggle(id) {
  if (open.has(id)) open.delete(id)
  else open.add(id)
  saveFolders()
}

function locked(id) {
  if (id === 'zzb' || id === 'member') return !capabilities.isUnlocked('zzb')
  if (id === 'xf') return !capabilities.isUnlocked('xf')
  if (id === 'fy') return !capabilities.isUnlocked('fy')
  return false
}

function nodeLocked(node) {
  return Boolean(node?.lock && locked(node.lock))
}

function blockedTo(node) {
  return connectLocation(node.lock, route, { need: true, from: node.title })
}

function firstOpen(rows) {
  for (const row of rows || []) {
    if (row.to && !nodeLocked(row)) return row
    const nested = firstOpen(row.children)
    if (nested) return nested
  }
  return null
}

watch(() => route.fullPath, () => {
  picked.value = ''
})

function onRail(item) {
  if (item.id === 'member') {
    if (locked('zzb')) router.push(connectLocation('zzb', route, { need: true, from: '会员中心' }))
    else if (rail.value !== 'member') router.push(entries.member)
    return
  }
  if (item.to) {
    if (rail.value === item.id) return
    router.push(item.to)
    return
  }
  const rows = featureTree(route, item.id)
  const hit = firstOpen(rows)
  if (hit) {
    if (rail.value === item.id) return
    router.push(hit.to)
    return
  }
  picked.value = item.id
}
</script>

<template>
  <div class="nav-shell">
    <nav class="rail" aria-label="平台">
      <div class="rail-group">
        <button
          v-for="item in platforms"
          :key="item.id"
          type="button"
          class="rail-btn"
          :class="{ active: rail === item.id }"
          :aria-current="rail === item.id ? 'page' : undefined"
          :aria-label="item.label"
          @click="onRail(item)"
        >
          <RailGlyph :name="item.icon" />
          <span class="rail-label">{{ item.label }}</span>
        </button>
      </div>
      <div class="rail-group tail">
        <button
          v-for="item in extras"
          :key="item.id"
          type="button"
          class="rail-btn"
          :class="{ active: rail === item.id, locked: locked(item.id) }"
          :aria-current="rail === item.id ? 'page' : undefined"
          :aria-label="item.id === 'logs' && operationLogs.length ? `${item.label}，${operationLogs.length} 条` : (locked(item.id) ? `${item.label}，未接入，点击配置` : item.label)"
          @click="onRail(item)"
        >
          <RailGlyph :name="item.icon" />
          <span class="rail-label">{{ item.label }}</span>
          <span v-if="item.id === 'logs' && operationLogs.length" class="rail-count">{{ operationLogs.length > 99 ? '99+' : operationLogs.length }}</span>
        </button>
      </div>
    </nav>

    <nav v-if="tree.length" class="func-panel" aria-label="功能">
      <template v-for="row in tree" :key="row.id">
        <div v-if="row.children?.length" class="folder">
          <div class="folder-head">
            <RouterLink
              v-if="row.to"
              class="folder-link"
              :class="{ active: row.active, locked: nodeLocked(row) }"
              :to="nodeLocked(row) ? blockedTo(row) : row.to"
              :aria-current="row.active ? 'page' : undefined"
            >{{ row.title }}<i v-if="nodeLocked(row)" class="mini-lock">未接入</i></RouterLink>
            <button
              v-else
              type="button"
              class="folder-link"
              :class="{ locked: nodeLocked(row) }"
              :aria-expanded="open.has(row.id)"
              @click="toggle(row.id)"
            >{{ row.title }}<i v-if="nodeLocked(row)" class="mini-lock">未接入</i></button>
            <button
              type="button"
              class="chev"
              :aria-expanded="open.has(row.id)"
              :aria-label="open.has(row.id) ? `收起${row.title}` : `展开${row.title}`"
              @click="toggle(row.id)"
            >
              <svg viewBox="0 0 16 16" width="12" height="12" :class="{ open: open.has(row.id) }">
                <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
          <div v-show="open.has(row.id)" class="folder-body">
            <template v-for="child in row.children" :key="child.id">
              <div v-if="child.children?.length" class="folder sub">
                <div class="folder-head">
                  <RouterLink
                    v-if="child.to"
                    class="folder-link"
                    :class="{ active: child.active, locked: nodeLocked(child) }"
                    :to="nodeLocked(child) ? blockedTo(child) : child.to"
                    :aria-current="child.active ? 'page' : undefined"
                  >{{ child.title }}<i v-if="nodeLocked(child)" class="mini-lock">未接入</i></RouterLink>
                  <button
                    v-else
                    type="button"
                    class="folder-link"
                    :class="{ locked: nodeLocked(child) }"
                    :aria-expanded="open.has(child.id)"
                    @click="toggle(child.id)"
                  >{{ child.title }}<i v-if="nodeLocked(child)" class="mini-lock">未接入</i></button>
                  <button
                    type="button"
                    class="chev"
                    :aria-expanded="open.has(child.id)"
                    :aria-label="open.has(child.id) ? `收起${child.title}` : `展开${child.title}`"
                    @click="toggle(child.id)"
                  >
                    <svg viewBox="0 0 16 16" width="12" height="12" :class="{ open: open.has(child.id) }">
                      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                </div>
                <div v-show="open.has(child.id)" class="folder-body">
                  <RouterLink
                    v-for="page in child.children"
                    :key="page.id"
                    class="leaf deep"
                    :class="{ active: page.active, locked: nodeLocked(page) }"
                    :to="nodeLocked(page) ? blockedTo(page) : page.to"
                    :aria-current="page.active ? 'page' : undefined"
                  >
                    {{ page.title }}
                    <i v-if="nodeLocked(page)" class="mini-lock">未接入</i>
                    <em v-if="page.badge" class="mark" :class="page.badge === 'NEW' ? 'is-new' : 'is-hot'">{{ page.badge }}</em>
                  </RouterLink>
                </div>
              </div>
              <RouterLink
                v-else
                class="leaf"
                :class="{ active: child.active, locked: nodeLocked(child) }"
                :to="nodeLocked(child) ? blockedTo(child) : child.to"
                :aria-current="child.active ? 'page' : undefined"
              >
                {{ child.title }}
                <i v-if="nodeLocked(child)" class="mini-lock">未接入</i>
                <em v-if="child.badge" class="mark" :class="child.badge === 'NEW' ? 'is-new' : 'is-hot'">{{ child.badge }}</em>
              </RouterLink>
            </template>
          </div>
        </div>
        <RouterLink
          v-else
          class="leaf top"
          :class="{ active: row.active, locked: nodeLocked(row) }"
          :to="nodeLocked(row) ? blockedTo(row) : row.to"
          :aria-current="row.active ? 'page' : undefined"
        >{{ row.title }}<i v-if="nodeLocked(row)" class="mini-lock">未接入</i></RouterLink>
      </template>
    </nav>
  </div>
</template>

<style scoped>
.nav-shell {
  display: flex;
  height: 100%;
  min-height: 0;
  background: #fff;
  border-right: 1px solid #e5e6eb;
}
.rail {
  width: 76px;
  flex: none;
  display: flex;
  flex-direction: column;
  padding: 8px 6px;
  background: #f7f8fa;
  border-right: 1px solid #eef0f3;
}
.rail-group { display: flex; flex-direction: column; gap: 4px; }
.rail-group.tail { margin-top: auto; padding-top: 8px; }
.rail-btn {
  position: relative;
  width: 100%;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 2px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #1d2129;
}
.rail-btn:hover { background: #eef0f3; }
.rail-btn:focus-visible { outline: 2px solid #3244df; outline-offset: -2px; }
.rail-btn.active { background: #eef2ff; color: #3244df; }
.rail-btn.locked { color: #667085; }
.rail-label { font-size: 12px; line-height: 1.2; text-align: center; }
.rail-btn.active .rail-label { font-weight: 600; }
.folder.sub { margin-left: 8px; }
.folder.sub .folder-link { font-weight: 500; color: #344054; }
.mini-lock {
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 4px;
  background: #fff7e8;
  color: #d46b08;
  font-style: normal;
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
}
.folder-link.locked, .leaf.locked { color: #667085; }
.leaf.deep { padding-left: 28px; }
.rail-lock {
  position: absolute;
  top: 4px;
  right: 4px;
  color: #d46b08;
}
.rail-count {
  position: absolute;
  top: 4px;
  right: 4px;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #f2f3f5;
  color: #4e5969;
  font-size: 10px;
  line-height: 16px;
}
.func-panel {
  width: 196px;
  flex: none;
  overflow: auto;
  padding: 8px;
}
.func-panel::-webkit-scrollbar { width: 6px; }
.func-panel::-webkit-scrollbar-thumb { background: #e5e6eb; border-radius: 3px; }
.folder + .folder, .leaf.top + .folder, .folder + .leaf.top, .leaf.top + .leaf.top { margin-top: 2px; }
.folder-head { display: flex; align-items: center; min-height: 40px; }
.folder-link {
  flex: 1;
  min-width: 0;
  min-height: 40px;
  display: flex;
  align-items: center;
  padding: 0 4px 0 10px;
  border: 0;
  background: transparent;
  color: #1d2129;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
}
.folder-link.active { color: var(--accent, #3244df); }
.folder-link:hover { color: var(--accent, #3244df); }
.folder-link:focus-visible, .chev:focus-visible, .leaf:focus-visible { outline: 2px solid var(--accent, #3244df); outline-offset: -2px; }
.chev {
  width: 32px;
  height: 32px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #667085;
}
.chev:hover { background: #f2f3f5; }
.chev svg { transition: transform 0.18s ease; }
.chev svg.open { transform: rotate(180deg); }
.leaf {
  display: flex;
  align-items: center;
  min-height: 36px;
  padding: 0 10px 0 22px;
  border-radius: 6px;
  color: #4e5969;
  font-size: 13px;
  text-decoration: none;
}
.leaf.top { padding-left: 10px; min-height: 40px; color: #1d2129; font-weight: 600; }
.leaf:hover { background: #f5f6f8; color: #1d2129; }
.leaf.active { color: var(--accent, #3244df); font-weight: 600; background: transparent; }
.mark {
  margin-left: auto;
  font-style: normal;
  font-size: 10px;
  line-height: 16px;
  padding: 0 5px;
  border-radius: 8px;
  color: #fff;
  font-weight: 600;
}
.mark.is-hot { background: #f53f3f; }
.mark.is-new { background: #00b42a; }
@media (prefers-reduced-motion: reduce) {
  .chev svg { transition: none; }
}
</style>
