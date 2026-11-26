import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fyTokenWorks, pullFySession, readFyToken, saveFyToken } from '@/api/fy.js'
import { callZzbTool, noteZzbRelayAvailable, openZzbApp, parseZzbRelayInput, pullZzbLocal, pullZzbSession, readZzbRelay, readZzbToken, saveZzbRelay, saveZzbToken, zzbHealth, zzbRelayReady, zzbUsesLocal, zzbUsesServerRelay } from '@/api/zzb.js'

export const useConnectionStore = defineStore('connection', () => {
  const fyToken = ref(readFyToken())
  const zzbToken = ref(readZzbToken())
  const zzbRelayToken = ref(readZzbRelay().token)
  const zzbOnline = ref(false)
  const zzbReady = ref(false)
  const zzbMessage = ref('')
  const zzbExePath = ref('')
  const zzbMcpUrl = ref('')
  const fyOnline = ref(false)
  const sessionReady = ref(false)
  const pulling = ref(false)
  let sessionTask = null
  let loginWatch = 0

  function stopLoginWatch() {
    if (!loginWatch) return
    clearInterval(loginWatch)
    loginWatch = 0
  }

  function startLoginWatch() {
    if (loginWatch) return
    let left = 40
    loginWatch = setInterval(async () => {
      left -= 1
      const local = await pullZzbLocal()
      noteZzbRelayAvailable(local.hasCredential)
      rememberZzb(local)
      if (local.ready) {
        zzbOnline.value = true
        zzbReady.value = true
        zzbMessage.value = ''
        stopLoginWatch()
        return
      }
      if (left <= 0) stopLoginWatch()
    }, 3000)
  }

  async function refreshZzb() {
    const health = await zzbHealth()
    zzbOnline.value = health.online
  }

  // 自动重连：小尊宝比工作台晚启动、或中途重启时，不用手工点「重新检测」
  let connectWatch = 0
  let connectWatchBound = false

  function markZzbOffline() {
    zzbOnline.value = false
    zzbReady.value = false
  }

  function rememberZzb(local) {
    if (local?.exePath) zzbExePath.value = local.exePath
    if (local?.mcpUrl) zzbMcpUrl.value = local.mcpUrl
  }

  async function probeConnection() {
    if (pulling.value || sessionTask) return
    try {
      if (zzbUsesLocal()) {
        const health = await zzbHealth()
        if (!health.online) {
          markZzbOffline()
          return
        }
        if (zzbReady.value) return
        await pullSessions()
        return
      }
      // 远程模式只做轻量探测，不主动拉起客户端
      const local = await pullZzbLocal()
      noteZzbRelayAvailable(local.hasCredential)
      rememberZzb(local)
      if (local.ready) {
        if (!zzbReady.value) await applyZzbLocal(local, false)
      } else if (zzbReady.value) {
        markZzbOffline()
      }
    } catch (_) {
      markZzbOffline()
    }
  }

  function startConnectionWatch() {
    if (connectWatch) return
    connectWatch = setInterval(() => {
      if (zzbUsesLocal()) void probeConnection()
    }, 4000)
    if (connectWatchBound) return
    connectWatchBound = true
    window.addEventListener('focus', () => { void probeConnection() })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void probeConnection()
    })
  }

  function stopConnectionWatch() {
    if (!connectWatch) return
    clearInterval(connectWatch)
    connectWatch = 0
  }

  async function applyLocalClient() {
    noteZzbRelayAvailable(false)
    stopLoginWatch()
    const health = await zzbHealth()
    if (!health.online) {
      zzbOnline.value = false
      zzbReady.value = false
      zzbMessage.value = '本地小尊宝没开。请在当前分支启动客户端并登录。'
      return
    }
    const status = await callZzbTool('get_app_status', {}, '')
    const loggedIn = status?.ok === true && Boolean(status.data?.loggedIn)
    zzbOnline.value = loggedIn
    zzbReady.value = loggedIn
    zzbMessage.value = loggedIn ? '' : (status?.message || '本地小尊宝已开，但还没登录。')
  }

  async function applyZzbLocal(local, openWhenNeeded) {
    noteZzbRelayAvailable(local.hasCredential)
    rememberZzb(local)
    if (local.ready) {
      zzbOnline.value = true
      zzbReady.value = true
      zzbMessage.value = ''
      stopLoginWatch()
      return
    }
    if (local.hasCredential) {
      zzbOnline.value = false
      zzbReady.value = false
      if (!local.loggedIn && openWhenNeeded) {
        const opened = await openZzbApp()
        zzbMessage.value = opened.ok
          ? '已打开小尊宝。请在窗口里登录，登录后会自动接上。'
          : (opened.message || '请打开小尊宝并登录。')
        startLoginWatch()
        return
      }
      zzbMessage.value = local.message || '小尊宝已登录，但远程没连上。请确认「允许远程 AI 调用」开着。'
      if (!local.loggedIn) startLoginWatch()
      return
    }
    noteZzbRelayAvailable(false)
    const relay = await zzbRelayReady()
    if (relay.configured) {
      zzbOnline.value = relay.online
      zzbReady.value = relay.ready
      zzbMessage.value = relay.ready ? '' : (relay.message || '小尊宝远程没连上。请确认客户端已登录，并且「允许远程 AI 调用」开着。')
      return
    }
    zzbMessage.value = ''
    await refreshZzb()
    if (!zzbOnline.value) {
      zzbReady.value = false
      const opened = openWhenNeeded ? await openZzbApp() : { ok: false }
      zzbMessage.value = opened.ok
        ? '已打开小尊宝。请在窗口里登录，登录后会自动接上。'
        : (local.message || '请先打开并登录小尊宝。')
      if (opened.ok) startLoginWatch()
      return
    }
    const zzb = await pullZzbSession()
    zzbReady.value = zzb.ok
    if (zzb.token) {
      zzbToken.value = zzb.token
      saveZzbToken(zzb.token)
    }
    if (!zzbReady.value) zzbMessage.value = '本机服务已开，但还没有读到会员身份。'
  }

  async function pullSessions() {
    if (sessionTask) return sessionTask
    sessionTask = pullSessionsNow().finally(() => {
      sessionTask = null
    })
    return sessionTask
  }

  async function pullSessionsNow() {
    pulling.value = true
    try {
      const fy = await pullFySession()
      if (fy.apiKey) {
        fyToken.value = fy.apiKey
        saveFyToken(fy.apiKey)
      }
      fyOnline.value = fy.ok || await fyTokenWorks(fyToken.value)
      if (zzbUsesLocal()) await applyLocalClient()
      else await applyZzbLocal(await pullZzbLocal(), true)
    } finally {
      pulling.value = false
      sessionReady.value = true
    }
  }

  async function openZzbLogin() {
    if (zzbUsesLocal()) {
      zzbMessage.value = '本地测试请自己启动当前分支的小尊宝，不要打开安装版。'
      return zzbMessage.value
    }
    const opened = await openZzbApp()
    zzbMessage.value = opened.ok
      ? '已打开小尊宝。请在窗口里登录，登录后会自动接上。'
      : (opened.message || '请打开小尊宝并登录。')
    if (opened.ok) startLoginWatch()
    return opened.ok ? '' : zzbMessage.value
  }

  function openConnect(provider) {
    const current = (location.hash || '#').replace(/^#/, '') || '/'
    const path = current.split('?')[0]
    if (path === '/connect' && new URLSearchParams(current.split('?')[1] || '').get('provider') === provider) return
    const redirect = path === '/connect' ? '' : `&redirect=${encodeURIComponent(current)}`
    location.hash = `#/connect?provider=${provider}${redirect}`
  }

  async function ensureFyToken() {
    if (!fyOnline.value) await pullSessions()
    if (!fyOnline.value) openConnect('fy')
    return fyOnline.value ? fyToken.value.trim() : ''
  }

  async function saveRelayInput(text) {
    const parsed = parseZzbRelayInput(text)
    if (parsed.error) return parsed.error
    if (parsed.token && !parsed.token.startsWith('zzb_')) return '设备凭证要以 zzb_ 开头。'
    saveZzbRelay(parsed.token, parsed.url)
    zzbRelayToken.value = parsed.token
    await pullSessions()
    return zzbReady.value ? '' : zzbMessage.value
  }

  async function ensureZzbToken() {
    if (!zzbOnline.value || !zzbReady.value) await pullSessions()
    if (!zzbOnline.value || !zzbReady.value) openConnect('zzb')
    if (!zzbOnline.value || !zzbReady.value) return ''
    if (zzbUsesLocal()) return 'local'
    if (zzbUsesServerRelay()) return 'server'
    return zzbRelayToken.value.trim() || zzbToken.value.trim()
  }

  return {
    fyToken,
    zzbToken,
    zzbRelayToken,
    zzbOnline,
    zzbReady,
    zzbMessage,
    fyOnline,
    sessionReady,
    pulling,
    refreshZzb,
    pullSessions,
    saveRelayInput,
    zzbExePath,
    zzbMcpUrl,
    openZzbLogin,
    ensureFyToken,
    ensureZzbToken,
    startConnectionWatch,
    stopConnectionWatch,
  }
})
