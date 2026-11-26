<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FeatureMenu from '@/components/menu/FeatureMenu.vue'
import AiAssistant from '@/components/ai/AiAssistant.vue'
import { zzbUsesLocal } from '@/api/zzb.js'
import { useCapabilities } from '@/store/capabilities.js'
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
  router.replace({
    path: '/connect',
    query: {
      provider: requires === 'fy' ? 'fy' : requires === 'xf' ? 'xf' : 'zzb',
      redirect: route.fullPath,
    },
  })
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
    <header class="topbar">
      <div class="brand">
        <span class="logo" aria-hidden="true" />
        <h1>超级工作台</h1>
      </div>
      <div class="top-actions">
        <p class="pill" :class="connection.zzbOnline ? 'on' : 'off'">
          <span class="dot" aria-hidden="true" />
          {{ connection.zzbOnline ? (zzbUsesLocal() ? '本地小尊宝已连接' : '小尊宝已连接') : (zzbUsesLocal() ? '本地小尊宝未连接' : '小尊宝未连接') }}
        </p>
        <button type="button" class="text-btn" @click="connection.pullSessions">重新检测</button>
        <button type="button" class="text-btn" :disabled="checkingUpdate" @click="checkUpdate">
          {{ checkingUpdate ? '检查中' : '检查更新' }}
        </button>
      </div>
    </header>
    <div class="workspace">
      <FeatureMenu />
      <router-view v-if="pageReady" />
      <p v-else class="opening">正在连接本机客户端</p>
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
