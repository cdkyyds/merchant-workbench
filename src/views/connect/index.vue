<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { checkFy, fyTokenWorks, saveFyToken, readFyToken } from '@/api/fy.js'
import { createXfAuthLink, readXfShop, saveXfShop, waitXfAuth, xfTokenWorks } from '@/api/xf.js'
import { zzbUsesLocal } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'
import { useCapabilities } from '@/store/capabilities.js'

const route = useRoute()
const router = useRouter()
const connection = useConnectionStore()
const capabilities = useCapabilities()

const provider = ref(route.query.provider === 'fy' ? 'fy' : route.query.provider === 'xf' ? 'xf' : 'zzb')
const saving = ref(false)
const testing = ref(false)
const opening = ref(false)
const errorText = ref('')
const notice = ref('')

const zzb = reactive({
  url: 'https://jingflowapi.zzbtool.com/zzbrelay/agent-relay/mcp',
  token: connection.zzbRelayToken || '',
})
const fy = reactive({
  key: connection.fyToken || readFyToken() || '',
  nickname: '',
  credit: '',
})
const xf = reactive({
  shop: readXfShop(),
  link: '',
  waiting: false,
})

const redirect = computed(() => {
  const value = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  if (!value.startsWith('/')) return ''
  if (value.startsWith('/connect')) return ''
  return value
})

const zzbReady = computed(() => capabilities.zzb.value)
const fyReady = computed(() => capabilities.fy.value)

watch(() => route.query.provider, (value) => {
  provider.value = value === 'fy' ? 'fy' : value === 'xf' ? 'xf' : 'zzb'
})

function switchProvider(next) {
  provider.value = next
  errorText.value = ''
  notice.value = ''
}

function rememberXf(shop) {
  saveXfShop(shop)
  xf.shop = shop
}

function back() {
  if (redirect.value) router.replace(redirect.value)
  else router.replace(provider.value === 'fy' ? '/fy-scene' : '/zzb/pdd')
}

async function afterSuccess() {
  if (redirect.value) {
    await router.replace(redirect.value)
  } else {
    await router.replace(provider.value === 'fy' ? '/fy-scene' : '/zzb/pdd')
  }
}

async function saveZzb() {
  errorText.value = ''
  notice.value = ''
  if (!zzbUsesLocal()) {
    if (!zzb.token.trim().startsWith('zzb_')) {
      errorText.value = '设备凭证要以 zzb_ 开头'
      return
    }
    if (!/^https?:\/\//.test(zzb.url.trim())) {
      errorText.value = 'MCP 地址要以 http:// 或 https:// 开头'
      return
    }
  }
  saving.value = true
  try {
    if (!zzbUsesLocal()) {
      const payload = JSON.stringify({
        'zzb-desktop-agent': {
          url: zzb.url.trim(),
          headers: { Authorization: zzb.token.trim() },
        },
      })
      const error = await connection.saveRelayInput(payload)
      if (error) {
        errorText.value = error
        return
      }
    }
    await connection.pullSessions()
    if (!zzbReady.value) {
      errorText.value = connection.zzbMessage || '小尊宝还没连上，请确认客户端已登录并允许远程调用'
      return
    }
    notice.value = '小尊宝已接入'
    message.success('小尊宝已接入')
    await afterSuccess()
  } finally {
    saving.value = false
  }
}

async function testZzb() {
  testing.value = true
  errorText.value = ''
  notice.value = ''
  try {
    await connection.pullSessions()
    if (zzbReady.value) {
      notice.value = '连接正常'
    } else {
      errorText.value = connection.zzbMessage || '暂时连不上小尊宝，请确认客户端已登录'
    }
  } finally {
    testing.value = false
  }
}

async function openClient() {
  opening.value = true
  errorText.value = ''
  notice.value = ''
  try {
    const error = await connection.openZzbLogin()
    if (error) errorText.value = error
    else notice.value = '已打开小尊宝，登录后会自动连上'
  } finally {
    opening.value = false
  }
}

async function saveFy() {
  errorText.value = ''
  notice.value = ''
  const key = fy.key.trim()
  if (!key) {
    errorText.value = '请填写飞影 ApiKey'
    return
  }
  saving.value = true
  try {
    const works = await fyTokenWorks(key)
    if (!works) {
      errorText.value = 'ApiKey 验证失败，请检查是否复制完整或是否已过期'
      return
    }
    let info = null
    try {
      info = await checkFy(key)
    } catch {
      info = null
    }
    const result = info?.result || info?.Result || {}
    fy.nickname = result.NickName || result.nickName || ''
    fy.credit = result.CreditStr || (result.Credit != null ? `￥${(Number(result.Credit) / 100).toFixed(2)}` : '')
    connection.fyToken = key
    connection.fyOnline = true
    saveFyToken(key)
    notice.value = '飞影已接入'
    message.success('飞影已接入')
    await afterSuccess()
  } finally {
    saving.value = false
  }
}

async function startXfAuth() {
  errorText.value = ''
  notice.value = ''
  xf.waiting = true
  try {
    const created = await createXfAuthLink()
    xf.link = created.url
    window.open(created.url, '_blank', 'noopener')
    notice.value = '请在打开的页面登录抖店并确认授权。完成后这里会自动保存。'
    const shop = await waitXfAuth(created.state)
    const works = await xfTokenWorks(shop.token)
    if (!works) {
      errorText.value = '拿到了 token，但晓风接口没有认'
      return
    }
    rememberXf(shop)
    notice.value = `${shop.shopName || '店铺'} 已接入`
    message.success('晓风已接入')
  } catch (error) {
    errorText.value = error.message || '没有拿到晓风 token'
  } finally {
    xf.waiting = false
  }
}

function clearXf() {
  rememberXf(null)
  xf.link = ''
  notice.value = '已清除本机保存的晓风店铺'
}

async function testFy() {
  testing.value = true
  errorText.value = ''
  notice.value = ''
  try {
    const works = await fyTokenWorks(fy.key.trim())
    if (works) notice.value = '连接正常'
    else errorText.value = 'ApiKey 验证失败，请检查是否复制完整或是否已过期'
  } finally {
    testing.value = false
  }
}
</script>

<template>
  <div class="connect-page">
    <header class="connect-head">
      <div>
        <h2>接入配置</h2>
        <p>配置一次，解锁左侧对应平台；凭证只保存在本机数据目录，不上传。</p>
      </div>
      <a-button @click="back">返回</a-button>
    </header>

    <div class="connect-layout">
      <aside class="provider-list">
        <button type="button" class="provider-card" :class="{ active: provider === 'zzb' }" @click="switchProvider('zzb')">
          <span class="provider-name">小尊宝 MCP</span>
          <span class="provider-pages">拼多多 · 抖店 · 千川</span>
          <span class="provider-state" :class="zzbReady ? 'ok' : 'off'">{{ zzbReady ? '可用' : '未接入' }}</span>
        </button>
        <button type="button" class="provider-card" :class="{ active: provider === 'xf' }" @click="switchProvider('xf')">
          <span class="provider-name">晓风授权</span>
          <span class="provider-pages">抖店服务市场 · 店铺 token</span>
          <span class="provider-state" :class="xf.shop ? 'ok' : 'off'">{{ xf.shop ? '已接入' : '未接入' }}</span>
        </button>
        <button type="button" class="provider-card" :class="{ active: provider === 'fy' }" @click="switchProvider('fy')">
          <span class="provider-name">飞影 ApiKey</span>
          <span class="provider-pages">爆款首图 · 套图 · 详情图 · 自由创作 · 爆款复刻</span>
          <span class="provider-state" :class="fyReady ? 'ok' : 'off'">{{ fyReady ? '可用' : '未接入' }}</span>
        </button>
        <RouterLink class="provider-card model-card" to="/model">
          <span class="provider-name">模型配置</span>
          <span class="provider-pages">AI 助手使用</span>
          <span class="provider-state">去配置</span>
        </RouterLink>
      </aside>

      <section class="connect-panel">
        <template v-if="provider === 'zzb'">
          <div class="panel-head">
            <h3>小尊宝 MCP</h3>
            <a-tag :color="zzbReady ? 'green' : 'orange'">{{ zzbReady ? '可用' : '未接入' }}</a-tag>
          </div>
          <p class="panel-tip">
            {{ zzbUsesLocal() ? '当前是本地开发，连接你正在运行的小尊宝客户端。' : '线上模式：填入小尊宝「AI 接入」里的 MCP 地址和设备凭证。' }}
          </p>

          <a-alert v-if="errorText" type="error" show-icon :message="errorText" class="connect-alert" />
          <a-alert v-if="notice" type="success" show-icon :message="notice" class="connect-alert" />
          <a-alert
            v-if="!zzbReady && connection.zzbMessage"
            type="warning"
            show-icon
            :message="connection.zzbMessage"
            class="connect-alert"
          />

          <template v-if="!zzbUsesLocal()">
            <a-form layout="vertical">
              <a-form-item label="MCP 地址">
                <a-input v-model:value="zzb.url" placeholder="https://.../mcp" />
              </a-form-item>
              <a-form-item label="设备凭证">
                <a-input-password v-model:value="zzb.token" placeholder="zzb_..." />
                <p class="field-tip">也可把「AI 接入」里整段配置直接粘贴到凭证框，会自动识别。</p>
              </a-form-item>
            </a-form>
            <p v-if="connection.zzbExePath" class="field-tip">安装位置：{{ connection.zzbExePath }}</p>
          </template>
          <div v-else class="local-mode">
            <p>本地模式不需要填 Token，启动并登录小尊宝客户端即可。</p>
            <a-space>
              <a-button :loading="testing" @click="testZzb">重新检测</a-button>
              <a-button @click="openClient">打开小尊宝</a-button>
            </a-space>
          </div>

          <div class="panel-actions">
            <a-button type="primary" :loading="saving" @click="saveZzb">{{ zzbUsesLocal() ? '检测并进入' : '测试并保存' }}</a-button>
            <a-button v-if="!zzbUsesLocal()" :loading="testing" @click="testZzb">仅测试</a-button>
            <a-button v-if="!zzbUsesLocal()" :loading="opening" @click="openClient">打开小尊宝</a-button>
          </div>
        </template>

        <template v-else-if="provider === 'xf'">
          <div class="panel-head">
            <h3>晓风授权</h3>
            <a-tag :color="xf.shop ? 'green' : 'orange'">{{ xf.shop ? '已接入' : '未接入' }}</a-tag>
          </div>
          <p class="panel-tip">点一次就会生成授权链接并打开。你只需要登录抖店并确认授权，店铺 token 会自动保存到本机。</p>
          <a-alert v-if="errorText" type="error" show-icon :message="errorText" class="connect-alert" />
          <a-alert v-if="notice" type="success" show-icon :message="notice" class="connect-alert" />
          <div v-if="xf.shop" class="fy-account">
            {{ xf.shop.shopName || '已授权店铺' }}
            <span v-if="xf.shop.shopId"> · {{ xf.shop.shopId }}</span>
            <span v-if="xf.shop.appType"> · {{ xf.shop.appType }}</span>
            <span v-if="xf.shop.expire"> · 到期 {{ xf.shop.expire }}</span>
          </div>
          <div class="panel-actions">
            <a-button type="primary" :loading="xf.waiting" @click="startXfAuth">获取授权链接</a-button>
            <a-button v-if="xf.shop" :disabled="xf.waiting" @click="clearXf">清除</a-button>
          </div>
          <div v-if="xf.link" class="xf-link">
            <a :href="xf.link" target="_blank" rel="noreferrer">{{ xf.link }}</a>
          </div>
        </template>

        <template v-else>
          <div class="panel-head">
            <h3>飞影 ApiKey</h3>
            <a-tag :color="fyReady ? 'green' : 'orange'">{{ fyReady ? '可用' : '未接入' }}</a-tag>
          </div>
          <p class="panel-tip">打开飞影官网登录，在个人中心复制 ApiKey；配置后解锁飞影的 5 个功能页。</p>

          <a-alert v-if="errorText" type="error" show-icon :message="errorText" class="connect-alert" />
          <a-alert v-if="notice" type="success" show-icon :message="notice" class="connect-alert" />

          <a-form layout="vertical">
            <a-form-item label="ApiKey">
              <a-input-password v-model:value="fy.key" placeholder="粘贴飞影 ApiKey" />
            </a-form-item>
          </a-form>
          <div v-if="fy.nickname || fy.credit" class="fy-account">
            账号：{{ fy.nickname || '已接入' }}<span v-if="fy.credit"> · 积分 {{ fy.credit }}</span>
          </div>

          <div class="panel-actions">
            <a-button type="primary" :loading="saving" @click="saveFy">测试并保存</a-button>
            <a-button :loading="testing" @click="testFy">仅测试</a-button>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.connect-page { padding: 20px 24px; max-width: 1180px; }
.connect-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 18px; }
.connect-head h2 { margin: 0 0 6px; font-size: 20px; color: #1d2129; }
.connect-head p { margin: 0; color: #86909c; font-size: 13px; }
.connect-layout { display: flex; gap: 16px; align-items: flex-start; }
.provider-list { width: 250px; flex: none; display: flex; flex-direction: column; gap: 10px; }
.provider-card { display: flex; flex-direction: column; gap: 4px; text-align: left; padding: 14px 16px; border: 1px solid #e5e6eb; border-radius: 8px; background: #fff; cursor: pointer; color: #1d2129; }
.provider-card:hover { border-color: #c7cdf5; }
.provider-card.active { border-color: #3244df; box-shadow: 0 0 0 1px #3244df inset; }
.provider-name { font-size: 14px; font-weight: 600; }
.provider-pages { font-size: 12px; color: #86909c; line-height: 1.5; }
.provider-state { font-size: 12px; color: #ff7d00; }
.provider-state.ok { color: #00a870; }
.model-card { text-decoration: none; }
.connect-panel { flex: 1; min-width: 0; padding: 20px; border: 1px solid #f0f0f0; border-radius: 8px; background: #fff; }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.panel-head h3 { margin: 0; font-size: 16px; color: #1d2129; }
.panel-tip { margin: 8px 0 16px; color: #86909c; font-size: 13px; line-height: 1.6; }
.connect-alert { margin-bottom: 12px; }
.field-tip { margin: 6px 0 0; color: #86909c; font-size: 12px; }
.local-mode { padding: 14px 16px; border-radius: 6px; background: #f7f8fa; color: #4e5969; font-size: 13px; }
.local-mode p { margin: 0 0 10px; }
.panel-actions { display: flex; gap: 10px; margin-top: 18px; }
.fy-account { margin-top: 8px; color: #4e5969; font-size: 13px; }
.xf-link { margin-top: 12px; word-break: break-all; }
.xf-link a { color: #3244df; }
@media (max-width: 900px) {
  .connect-layout { flex-direction: column; }
  .provider-list { width: 100%; flex-direction: row; flex-wrap: wrap; }
  .provider-card { flex: 1 1 200px; }
}
</style>
