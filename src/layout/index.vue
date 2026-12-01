<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FeatureMenu from '@/components/menu/FeatureMenu.vue'
import AiAssistant from '@/components/ai/AiAssistant.vue'
import { zzbUsesLocal } from '@/api/zzb.js'
import { useCapabilities } from '@/store/capabilities.js'
import { connectLocation, pageTitle } from '@/navigation/chrome.js'
import { useConnectionStore } from '@/store/connection.js'

const route = useRoute()
const router = useRouter()
const connection = useConnectionStore()
const capabilities = useCapabilities()
const pageReady = computed(() => {
  if (!route.meta.requires) return true
  if (!connection.sessionReady) return false
  return capabilities.isUnlocked(route.meta.requires)
})
const themeClass = computed(() => {
  if (route.meta.source === 'fy') return 'theme-fy'
  if (route.meta.source === 'xf') return 'theme-xf'
  return 'theme-zzb'
})
const checkingUpdate = ref(false)
const zzbStatus = computed(() => {
  const local = zzbUsesLocal()
  if (connection.zzbOnline) return local ? '本地至尊宝已连接' : '至尊宝已连接'
  return local ? '本地至尊宝未连接' : '至尊宝未连接'
})

async function checkUpdate() {
  if (checkingUpdate.value) return
  checkingUpdate.value = true
  try {
    const response = await fetch('/client/update', { method: 'POST' })
    const data = await response.json().catch(() => ({}))
    if (data.message && data.status === 'dev') window.alert(data.message)
  } finally {
    checkingUpdate.value = false
  }
}

watch(() => connection.sessionReady, (ready) => {
  if (!ready || !route.meta.requires) return
  if (capabilities.isUnlocked(route.meta.requires)) return
  const requires = route.meta.requires
  const provider = requires === 'fy' ? 'fy' : requires === 'xf' ? 'xf' : 'zzb'
  router.replace(connectLocation(provider, route, { need: true, from: pageTitle(route) }))
})

onMounted(() => {
  connection.pullSessions()
  connection.startConnectionWatch()
})

onBeforeUnmount(() => {
  connection.stopConnectionWatch()
})
</script>

<template>
  <div class="shell" :class="themeClass">
    <a class="skip" href="#main">跳到内容</a>
    <header class="topbar">
      <div class="brand">
        <span class="mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <rect x="3" y="5" width="18" height="3.5" rx="1.4" fill="#fff" />
            <rect x="6.2" y="8.6" width="2.2" height="9" rx="1" fill="#fff" />
            <rect x="15.6" y="8.6" width="2.2" height="9" rx="1" fill="#fff" />
          </svg>
        </span>
        <h1>电商商家工作台</h1>
      </div>
      <div class="top-actions">
        <p class="pill" :class="connection.zzbOnline ? 'on' : 'off'">
          <span class="dot" aria-hidden="true" />
          {{ zzbStatus }}
        </p>
        <button type="button" class="text-btn" @click="connection.pullSessions">重新检测</button>
        <button type="button" class="text-btn" :disabled="checkingUpdate" @click="checkUpdate">
          {{ checkingUpdate ? '检查中' : '检查更新' }}
        </button>
      </div>
    </header>
    <div class="workspace">
      <FeatureMenu />
      <div class="main">
        <div id="main" class="main-body" tabindex="-1">
          <router-view v-if="pageReady" />
          <p v-else class="opening">正在连接本机客户端</p>
        </div>
      </div>
    </div>
    <AiAssistant />
  </div>
</template>

<style scoped>
.opening {
  margin: 0;
  padding: 48px 24px;
  color: #4e5969;
  font-size: 13px;
}
</style>
