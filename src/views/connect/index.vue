<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { checkFy, fyTokenWorks, saveFyToken, readFyToken } from '@/api/fy.js'
import { createXfAuthLink, readXfShop, saveXfShop, waitXfAuth, xfTokenWorks } from '@/api/xf.js'
import { parseZzbRelayInput, readZzbRelay, zzbUsesLocal } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'
import { useCapabilities } from '@/store/capabilities.js'
import { SKILLS, connectLocation, skillPrompt } from '@/navigation/chrome.js'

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

function relayText(url, token) {
  if (!token) return ''
  return JSON.stringify({
    'zzb-desktop-agent': {
      url,
      headers: { Authorization: token },
    },
  }, null, 2)
}

const savedRelay = readZzbRelay()
const zzb = reactive({
  raw: relayText(savedRelay.url, savedRelay.token),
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
const blockedText = computed(() => {
  if (route.query.need !== '1') return ''
  const from = typeof route.query.from === 'string' ? route.query.from : ''
  const why = typeof route.query.why === 'string' ? route.query.why : ''
  return skillPrompt(provider.value, from, why)
})

watch(() => route.query.provider, (value) => {
  provider.value = value === 'fy' ? 'fy' : value === 'xf' ? 'xf' : 'zzb'
})

function pickSkill(id) {
  router.push(connectLocation(id, route))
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

function readPastedRelay() {
  const parsed = parseZzbRelayInput(zzb.raw)
  if (parsed.error) return parsed
  if (!parsed.token) return { error: '请把至尊宝「AI 接入」里复制的整段配置粘贴到这里。' }
  if (!parsed.token.startsWith('zzb_')) return { error: '设备凭证要以 zzb_ 开头。' }
  if (!/^https?:\/\//.test(parsed.url || '')) return { error: 'MCP 地址要以 http:// 或 https:// 开头。' }
  return parsed
}

async function saveZzb() {
  errorText.value = ''
  notice.value = ''
  if (!zzbUsesLocal()) {
    const parsed = readPastedRelay()
    if (parsed.error) {
      errorText.value = parsed.error
      return
    }
  }
  saving.value = true
  try {
    if (!zzbUsesLocal()) {
      const error = await connection.saveRelayInput(zzb.raw)
      if (error) {
        errorText.value = error
        return
      }
    }
    await connection.pullSessions()
    if (!zzbReady.value) {
      errorText.value = connection.zzbMessage || '至尊宝还没连上，请确认客户端已登录并允许远程调用'
      return
    }
    notice.value = '至尊宝 skill 已接入'
    message.success('至尊宝 skill 已接入')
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
      errorText.value = connection.zzbMessage || '暂时连不上至尊宝，请确认客户端已登录'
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
    else notice.value = '已打开至尊宝，登录后会自动连上'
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
    notice.value = '飞影 skill 已接入'
    message.success('飞影 skill 已接入')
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
    message.success('晓风 skill 已接入')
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
    <div class="skill-tabs" role="tablist" aria-label="接入项">
      <button
        v-for="skill in SKILLS"
        :key="skill.id"
        type="button"
        role="tab"
        class="skill-tab"
        :class="{ active: provider === skill.id }"
        :aria-selected="provider === skill.id"
        @click="pickSkill(skill.id)"
      >{{ skill.title }}</button>
      <a-button class="skill-back" @click="back">返回</a-button>
    </div>
    <a-alert v-if="blockedText" type="warning" show-icon :message="blockedText" class="need-alert" />
    <p class="connect-lead">凭证只保存在本机数据目录，不上传。</p>

    <section class="connect-panel">
        <template v-if="provider === 'zzb'">
          <div class="panel-head">
            <h2>至尊宝 skill</h2>
            <a-tag :color="zzbReady ? 'green' : 'orange'">{{ zzbReady ? '可用' : '未接入' }}</a-tag>
          </div>
          <p class="panel-tip">
            {{ zzbUsesLocal() ? '当前是本地开发，连接你正在运行的至尊宝客户端。' : '线上模式：在至尊宝「AI 接入」里复制整段 MCP 配置，粘贴到下面。' }}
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
              <a-form-item label="MCP 配置">
                <a-textarea
                  v-model:value="zzb.raw"
                  :rows="8"
                  class="relay-paste"
                  placeholder="把至尊宝「AI 接入」复制的整段贴到这里，包含地址和设备凭证"
                />
              </a-form-item>
            </a-form>
            <p v-if="connection.zzbExePath" class="field-tip">安装位置：{{ connection.zzbExePath }}</p>
          </template>
          <div v-else class="local-mode">
            <p>本地模式不需要填 Token，启动并登录至尊宝客户端即可。</p>
            <a-space>
              <a-button :loading="testing" @click="testZzb">重新检测</a-button>
              <a-button @click="openClient">打开至尊宝</a-button>
            </a-space>
          </div>

          <div class="panel-actions">
            <a-button type="primary" :loading="saving" @click="saveZzb">{{ zzbUsesLocal() ? '检测并进入' : '测试并保存' }}</a-button>
            <a-button v-if="!zzbUsesLocal()" :loading="testing" @click="testZzb">仅测试</a-button>
            <a-button v-if="!zzbUsesLocal()" :loading="opening" @click="openClient">打开至尊宝</a-button>
          </div>
        </template>

        <template v-else-if="provider === 'xf'">
          <div class="panel-head">
            <h2>晓风 skill</h2>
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
            <h2>飞影 skill</h2>
            <a-tag :color="fyReady ? 'green' : 'orange'">{{ fyReady ? '可用' : '未接入' }}</a-tag>
          </div>
          <p class="panel-tip">打开飞影官网登录，在个人中心复制 ApiKey。保存后解锁飞影 skill 的 5 个页面。</p>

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
</template>

<style scoped>
.connect-page { padding: 16px 24px 32px; max-width: 760px; }
.skill-tabs { display: flex; align-items: flex-end; gap: 4px; min-height: 44px; border-bottom: 1px solid #e5e6eb; }
.skill-tab {
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #4e5969;
  font-size: 14px;
}
.skill-tab.active { color: #3244df; border-bottom-color: #3244df; font-weight: 600; }
.skill-tab:hover { color: #1d2129; }
.skill-tab:focus-visible { outline: 2px solid #3244df; outline-offset: -2px; }
.skill-back { margin-left: auto; margin-bottom: 6px; }
.need-alert { margin-top: 14px; }
.connect-lead { margin: 14px 0; color: #4e5969; font-size: 13px; line-height: 1.6; }
.connect-panel { padding: 20px; border: 1px solid #e5e6eb; border-radius: 8px; background: #fff; }
.panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.panel-head h2 { margin: 0; font-size: 16px; font-weight: 600; color: #1d2129; }
.panel-tip { margin: 8px 0 16px; color: #4e5969; font-size: 13px; line-height: 1.6; }
.connect-alert { margin-bottom: 12px; }
.field-tip { margin: 6px 0 0; color: #4e5969; font-size: 12px; line-height: 1.6; }
.relay-paste { font-family: Consolas, "Courier New", monospace; font-size: 12px; }
.local-mode { padding: 14px 16px; border-radius: 6px; background: #f7f8fa; color: #1d2129; font-size: 13px; }
.local-mode p { margin: 0 0 10px; }
.panel-actions { display: flex; gap: 10px; margin-top: 18px; }
.fy-account { margin-top: 8px; color: #1d2129; font-size: 13px; }
.xf-link { margin-top: 12px; word-break: break-all; }
.xf-link a { color: #3244df; }
</style>
