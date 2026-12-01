<script setup>
import { computed, ref } from 'vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

const connection = useConnectionStore()
const mode = ref('')
const pack = ref('')
const cardKey = ref('')
const shopName = ref('')
const shopId = ref('')
const busy = ref(false)
const errorText = ref('')
const preview = ref(null)
const confirmed = ref(false)
const done = ref('')

const modes = ['推广福利', '批量']
const packs = ['抖店商品优化', '千川超级商品卡', '算力']
const needsShop = computed(() => mode.value === '推广福利' || (mode.value === '批量' && pack.value && pack.value !== '算力'))
const rows = computed(() => (Array.isArray(preview.value?.data?.rows) ? preview.value.data.rows : []))
const columns = computed(() => (Array.isArray(preview.value?.data?.columns) ? preview.value.data.columns : []))

function resetPreview() {
  preview.value = null
  confirmed.value = false
  done.value = ''
}

function failMessage(data) {
  if (data.code === 'ZZB_OFFLINE' || data.code === 'NOT_LOGGED_IN' || data.code === 'RENDERER_NOT_READY') {
    connection.zzbOnline = false
    return '至尊宝没有开，或主窗口还没就绪。请打开并登录至尊宝。'
  }
  return data.message || '调用失败'
}

function buildArgs(action) {
  const args = { action, mode: mode.value, cardKey: cardKey.value.trim() }
  if (mode.value === '批量' && pack.value) args.pack = pack.value
  if (needsShop.value && shopName.value.trim()) args.shopName = shopName.value.trim()
  if (needsShop.value && shopId.value.trim()) args.shopId = shopId.value.trim()
  return args
}

async function callRedeem(action) {
  errorText.value = ''
  if (action === 'redeem') done.value = ''
  if (!mode.value) {
    errorText.value = '请先选择推广福利或批量卡密。'
    return
  }
  if (mode.value === '批量' && !pack.value) {
    errorText.value = '请选择批量兑换的种类：抖店商品优化、千川超级商品卡，或算力。'
    return
  }
  if (!cardKey.value.trim()) {
    errorText.value = '请填写卡密。多张用换行或逗号分隔。'
    return
  }
  if (action === 'redeem' && !confirmed.value) {
    errorText.value = '请先勾选确认。兑换不支持退款。'
    return
  }
  if (!connection.zzbOnline) {
    errorText.value = '至尊宝没有开。请先打开并登录至尊宝。'
    return
  }
  if (!(await connection.ensureZzbToken())) {
    errorText.value = '请先打开并登录至尊宝，工作台会自动读取会员 Token。'
    return
  }
  busy.value = true
  try {
    const data = await callZzbTool('redeem_card_key', buildArgs(action), connection.zzbToken.trim())
    if (data.ok === false) {
      errorText.value = failMessage(data)
      return
    }
    if (action === 'preview') {
      preview.value = data
      confirmed.value = false
      return
    }
    done.value = data.message || data.next || '兑换已提交。'
    preview.value = data
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <a-config-provider :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
  <section class="sheet">
    <div class="pageTitle">卡密兑换</div>
    <p class="status">先预览卡密能兑什么，确认后再兑换。兑换不支持退款。</p>
    <div class="field">
      <span class="field-label" id="card-mode">兑换方式</span>
      <div class="choices" role="group" aria-labelledby="card-mode">
        <button
          v-for="item in modes"
          :key="item"
          type="button"
          class="choice"
          :class="{ active: mode === item }"
          :aria-pressed="mode === item"
          @click="mode = item; resetPreview()"
        >
          {{ item }}
        </button>
      </div>
    </div>
    <div v-if="mode === '批量'" class="field">
      <span class="field-label" id="card-pack">兑换种类</span>
      <div class="choices" role="group" aria-labelledby="card-pack">
        <button
          v-for="item in packs"
          :key="item"
          type="button"
          class="choice"
          :class="{ active: pack === item }"
          :aria-pressed="pack === item"
          @click="pack = item; resetPreview()"
        >
          {{ item }}
        </button>
      </div>
    </div>
    <label class="field">
      <span class="field-label">卡密</span>
      <textarea v-model="cardKey" rows="4" placeholder="一张或多张，多张用换行或逗号分隔" @input="resetPreview" />
    </label>
    <template v-if="needsShop">
      <label class="field">
        <span class="field-label">店铺或千川名称</span>
        <input v-model="shopName" type="text" placeholder="功能包兑换时填写，算力不用" @input="resetPreview" />
      </label>
      <label class="field">
        <span class="field-label">店铺或账号 ID</span>
        <input v-model="shopId" type="text" placeholder="名称对不上时再填 ID" @input="resetPreview" />
      </label>
    </template>
    <p v-if="errorText" class="error" role="alert">{{ errorText }}</p>
    <button type="button" class="ghost" :disabled="busy" @click="callRedeem('preview')">
      {{ busy ? '校验中' : '预览' }}
    </button>
    <div v-if="preview" class="task-card">
      <p v-if="preview.next" class="status">{{ preview.next }}</p>
      <p v-else-if="preview.message" class="status">{{ preview.message }}</p>
      <div v-if="rows.length" class="table-wrap zzb-sheet">
        <table>
          <thead>
            <tr>
              <th v-for="column in columns" :key="column">{{ column }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in rows" :key="index">
              <td v-for="column in columns" :key="column">{{ row[column] ?? '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <label class="check">
        <input v-model="confirmed" type="checkbox" />
        <span>确认兑换。兑换不支持退款。</span>
      </label>
      <button type="button" class="submit" :disabled="busy || !confirmed" @click="callRedeem('redeem')">
        {{ busy ? '兑换中' : '确认兑换' }}
      </button>
    </div>
    <p v-if="done" class="status">{{ done }}</p>
  </section>
  </a-config-provider>
</template>

<style scoped>
.sheet { background: #fff; border-radius: 4px; padding: 16px; }
.pageTitle { font-size: 16px; font-weight: 600; margin-bottom: 8px; }
</style>
