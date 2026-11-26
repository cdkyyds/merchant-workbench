<script setup>
import { ref, watch } from 'vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

const props = defineProps({
  shop: { type: Object, default: null },
})

const connection = useConnectionStore()
const groupName = ref('')
const busy = ref(false)
const errorText = ref('')
const message = ref('')
const existing = ref([])

function failMessage(data) {
  if (data.code === 'ZZB_OFFLINE' || data.code === 'NOT_LOGGED_IN' || data.code === 'RENDERER_NOT_READY') {
    connection.zzbOnline = false
    return '小尊宝没有开，或主窗口还没就绪。请打开并登录小尊宝。'
  }
  return data.message || '调用失败'
}

async function join(createIfMissing) {
  errorText.value = ''
  message.value = ''
  const name = groupName.value.trim()
  if (!props.shop?.shopId) {
    errorText.value = '请先在左侧选择一家店铺。'
    return
  }
  if (!name) {
    errorText.value = '请填写分组名。未分组就填「未分组」。'
    return
  }
  if (!connection.zzbOnline) {
    errorText.value = '小尊宝没有开。请先打开并登录小尊宝。'
    return
  }
  if (!(await connection.ensureZzbToken())) {
    errorText.value = '请先打开并登录小尊宝，工作台会自动读取会员 Token。'
    return
  }
  const args = {
    shopId: props.shop.shopId,
    groupName: name,
  }
  if (props.shop.shopName) args.shopName = props.shop.shopName
  if (createIfMissing) args.createIfMissing = true
  busy.value = true
  try {
    const data = await callZzbTool('join_dy_shop_group', args, connection.zzbToken.trim())
    if (data.ok === false) {
      errorText.value = failMessage(data)
      return
    }
    const groups = data.data?.已有分组
    existing.value = Array.isArray(groups) ? groups : []
    message.value = data.message || data.next || ''
  } finally {
    busy.value = false
  }
}

watch(() => props.shop?.shopId, () => {
  message.value = ''
  existing.value = []
  errorText.value = ''
})
</script>

<template>
  <section class="goods-sale">
    <p v-if="!shop?.shopId" class="empty">请先在左侧选择一家抖店。</p>
    <form v-else class="filters" @submit.prevent="join(false)">
      <label class="field">
        <span class="field-label">分组名</span>
        <input v-model="groupName" type="text" placeholder="未分组就填「未分组」" />
      </label>
      <button type="submit" class="submit" :disabled="busy">{{ busy ? '提交中' : '加入分组' }}</button>
    </form>
    <p v-if="errorText" class="error" role="alert">{{ errorText }}</p>
    <p v-if="message" class="status">{{ message }}</p>
    <div v-if="existing.length" class="task-card">
      <p class="status">已有分组：{{ existing.join('、') }}</p>
      <button type="button" class="submit" :disabled="busy" @click="join(true)">新建这个分组并加入</button>
    </div>
  </section>
</template>
