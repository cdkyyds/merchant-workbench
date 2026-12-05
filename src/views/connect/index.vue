<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { ensureFyMcpLogin, fyMcpAuthStatus, readFyAccount, saveFyAccount, saveFyMcpUrl, saveFyToken } from '@/api/fy.js'
import { createXfAuthLink, exchangeXfLoginCode, parseXfApiKey, parseXfAuthCode, readXfShop, resolveXfShopByApiKey, saveXfShop, waitXfAuth, xfTokenWorks } from '@/api/xf.js'
import { parseZzbRelayInput, readZzbRelay, zzbUsesLocal } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'
import { logOutcome } from '@/store/actionLog.js'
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
  key: '',
  nickname: readFyAccount().nickname || '',
  credit: String(readFyAccount().credit || '').replace(/^总算力\s*/, ''),
})
const xf = reactive({
  shop: readXfShop(),
  link: '',
  waiting: false,
  mode: 'auto',
  paste: '',
  exchanging: false,
})
let xfAbort = null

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
      logOutcome({ title: '保存至尊宝凭证', featureTitle: '接入配置' }, false, errorText.value)
      return
    }
    notice.value = '至尊宝 skill 已接入'
    logOutcome({ title: '保存至尊宝凭证', featureTitle: '接入配置' }, true, '至尊宝 skill 已接入')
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

const FY_MCP_URL = 'https://fyaimcp.feiyingai.com/mcp'
const FY_NEED_MCP = '请粘贴飞影「复制 MCP」的配置。'
const FY_NO_TOKEN = '这份 MCP 配置里没有 Token，请在飞影里重新复制一份。'

/** 飞影新版「复制 MCP」把 ApiKey 放在 headers.Token 里 */
function pickMcpKey(server) {
  const headers = server?.headers || {}
  for (const name of ['Token', 'token', 'Authorization', 'authorization']) {
    const value = headers[name]
    if (value) return String(value).replace(/^Bearer\s+/i, '').trim()
  }
  return ''
}

function readFyInput(text) {
  const raw = String(text || '').trim()
  if (!raw.includes('{')) return { error: FY_NEED_MCP }
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (end <= start) return { error: '配置不完整，请重新粘贴。' }
  let data
  try {
    data = JSON.parse(raw.slice(start, end + 1))
  } catch {
    return { error: '配置不完整，请重新粘贴。' }
  }
  const server = data?.mcpServers?.['fyai-mcp'] || {}
  const url = String(server.url || '').trim().replace(/\/$/, '').split('?')[0]
  if (url !== FY_MCP_URL) return { error: FY_NEED_MCP }
  return { apiKey: pickMcpKey(server) }
}

/** 通道 + 登录：先验通再落盘，失败不留坏凭证；返回登录信息用于展示账号 */
async function loginFyMcp(apiKey) {
  const login = await ensureFyMcpLogin(apiKey, { force: true })
  const status = await fyMcpAuthStatus()
  if (!status?.configured) throw new Error(FY_NO_TOKEN)
  await saveFyToken(apiKey)
  connection.fyToken = apiKey
  await saveFyMcpUrl(FY_MCP_URL)
  connection.fyMcpUrl = FY_MCP_URL
  const member = login?.member || {}
  const total = Number(login?.generalCreditPoints || 0) + Number(login?.imageCreditPoints || 0)
  fy.nickname = member.NickName || member.UserName || ''
  fy.credit = total ? String(total) : ''
  await saveFyAccount({ nickname: fy.nickname, credit: fy.credit })
}

async function saveFy() {
  errorText.value = ''
  notice.value = ''
  const parsed = readFyInput(fy.key)
  if (parsed.error) {
    errorText.value = parsed.error
    return
  }
  if (!parsed.apiKey) {
    errorText.value = FY_NO_TOKEN
    return
  }
  saving.value = true
  try {
    await loginFyMcp(parsed.apiKey)
    fy.key = ''
    notice.value = '飞影 skill 已接入（MCP）'
    logOutcome({ title: '保存飞影 MCP 配置', featureTitle: '接入配置' }, true, '飞影 skill 已接入')
    message.success('飞影 skill 已接入')
    await afterSuccess()
  } catch (error) {
    errorText.value = error.message || '飞影 MCP 连不上'
    logOutcome({ title: '保存飞影 MCP 配置', featureTitle: '接入配置' }, false, errorText.value)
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
    notice.value = '已打开授权页：登录抖店，点「确认授权」。完成后回到这里，店铺会自动出现。'
    xfAbort = new AbortController()
    const shop = await waitXfAuth(created.state, xfAbort.signal)
    const works = await xfTokenWorks(shop.token)
    if (!works) {
      errorText.value = '拿到了 token，但晓风接口没有认'
      return
    }
    rememberXf(shop)
    notice.value = `${shop.shopName || '店铺'} 已接入`
    logOutcome({ title: '晓风店铺授权', featureTitle: '接入配置' }, true, `${shop.shopName || '店铺'} 已接入`)
    message.success('晓风 skill 已接入')
  } catch (error) {
    // 手动粘贴先成功时会主动中断自动等待，这里不算失败
    if (error?.name === 'AbortError') return
    errorText.value = '这次没收到授权结果。可以再点一次「去授权」，或改用「手动授权」粘贴网址。'
    logOutcome({ title: '晓风店铺授权', featureTitle: '接入配置' }, false, error?.message || '没有收到授权结果')
  } finally {
    xfAbort = null
    xf.waiting = false
  }
}

async function exchangeXfCode() {
  errorText.value = ''
  notice.value = ''
  const apiKey = parseXfApiKey(xf.paste)
  const code = apiKey ? '' : parseXfAuthCode(xf.paste)
  if (!apiKey && !code) {
    errorText.value = '没找到 ApiKey。请在晓风网页里点「商品优化 Skills」→「复制」，把 shop- 开头的那串粘贴过来。'
    return
  }
  xf.exchanging = true
  try {
    let shop = null
    if (apiKey) {
      const works = await xfTokenWorks(apiKey)
      if (!works) {
        errorText.value = '这个 ApiKey 晓风没有认，可能没复制完整或已经失效，请重新复制一次。'
        return
      }
      shop = await resolveXfShopByApiKey(apiKey)
    } else {
      shop = await exchangeXfLoginCode(code)
      const works = await xfTokenWorks(shop.token)
      if (!works) {
        errorText.value = '这个店铺现在还不能用（授权可能没成功或已到期），请重新点「去授权」再试一次。'
        return
      }
    }
    xfAbort?.abort()
    xfAbort = null
    xf.waiting = false
    rememberXf(shop)
    xf.paste = ''
    notice.value = `${shop.shopName || '店铺'} 已接入`
    logOutcome({ title: '晓风店铺授权（手动粘贴）', featureTitle: '接入配置' }, true, `${shop.shopName || '店铺'} 已接入`)
    message.success('晓风 skill 已接入')
  } catch (error) {
    const msg = String(error?.message || '')
    errorText.value = /授权信息|过期|无效|失效/.test(msg)
      ? '这个凭证已经失效了，请回晓风网页重新复制一次 ApiKey。'
      : (msg || '接入失败，请重试')
    logOutcome({ title: '晓风店铺授权（手动粘贴）', featureTitle: '接入配置' }, false, msg || '接入失败')
  } finally {
    xf.exchanging = false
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
    const parsed = readFyInput(fy.key)
    if (parsed.error) {
      errorText.value = parsed.error
      return
    }
    if (!parsed.apiKey) {
      errorText.value = FY_NO_TOKEN
      return
    }
    const login = await ensureFyMcpLogin(parsed.apiKey)
    const status = await fyMcpAuthStatus()
    if (!status?.configured) {
      errorText.value = FY_NO_TOKEN
      return
    }
    const member = login?.member || {}
    const total = Number(login?.generalCreditPoints || 0) + Number(login?.imageCreditPoints || 0)
    notice.value = `连接正常（MCP 已登录）${member.NickName ? ` · ${member.NickName}` : ''}${total ? ` · 总算力 ${total}` : ''}`
  } catch (error) {
    errorText.value = error.message || '飞影 MCP 连不上'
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
          <p class="panel-tip">选一种方式完成授权，成功后店铺会出现在这里。</p>
          <a-alert v-if="errorText" type="error" show-icon :message="errorText" class="connect-alert" />
          <a-alert v-if="notice" type="success" show-icon :message="notice" class="connect-alert" />
          <div v-if="xf.shop" class="fy-account xf-shop">
            <span>
              {{ xf.shop.shopName || '已授权店铺' }}
              <span v-if="xf.shop.shopId"> · {{ xf.shop.shopId }}</span>
              <span v-if="xf.shop.appType"> · {{ xf.shop.appType }}</span>
              <span v-if="xf.shop.expire"> · 到期 {{ xf.shop.expire }}</span>
            </span>
            <a-button type="link" size="small" :disabled="xf.waiting" @click="clearXf">清除</a-button>
          </div>

          <a-radio-group v-model:value="xf.mode" button-style="solid" class="xf-mode">
            <a-radio-button value="auto">自动授权</a-radio-button>
            <a-radio-button value="manual">手动授权</a-radio-button>
          </a-radio-group>

          <template v-if="xf.mode === 'auto'">
            <p class="xf-step">点「去授权」→ 登录抖店 → 点「确认授权」，完成后会自动保存。</p>
            <div class="panel-actions">
              <a-button type="primary" :loading="xf.waiting" @click="startXfAuth">{{ xf.waiting ? '等待授权…' : '去授权' }}</a-button>
            </div>
            <div v-if="xf.link" class="xf-link">
              授权页没打开？<a :href="xf.link" target="_blank" rel="noreferrer">点这里重新打开</a>
            </div>
          </template>

          <template v-else>
            <p class="xf-step">在晓风网页右上角点「商品优化 Skills」，再点「复制」拿到 ApiKey，粘贴到下面。</p>
            <a-textarea
              v-model:value="xf.paste"
              :rows="2"
              class="xf-paste"
              spellcheck="false"
              placeholder="粘贴 ApiKey（shop- 开头）"
            />
            <div class="panel-actions">
              <a-button type="primary" :loading="xf.exchanging" @click="exchangeXfCode">确认接入</a-button>
            </div>
          </template>
        </template>

        <template v-else>
          <div class="panel-head">
            <h2>飞影 skill</h2>
            <a-tag :color="fyReady ? 'green' : 'orange'">{{ fyReady ? '可用' : '未接入' }}</a-tag>
          </div>
          <p class="panel-tip">在飞影里点「复制 MCP」，把整段 JSON 贴进来。</p>

          <a-alert v-if="errorText" type="error" show-icon :message="errorText" class="connect-alert" />
          <a-alert v-if="notice" type="success" show-icon :message="notice" class="connect-alert" />

          <a-form layout="vertical">
            <a-form-item label="MCP 配置">
              <a-textarea
                v-model:value="fy.key"
                :rows="4"
                class="relay-paste"
                spellcheck="false"
                placeholder="粘贴飞影「复制 MCP」的 JSON"
              />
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
.xf-link { margin-top: 12px; word-break: break-all; font-size: 13px; color: #86909c; }
.xf-link a { color: #3244df; }
.xf-shop { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.xf-mode { margin: 4px 0 14px; }
.xf-step { margin: 0 0 14px; color: #4e5969; font-size: 13px; line-height: 1.7; }
.xf-paste { margin-bottom: 12px; }
</style>
