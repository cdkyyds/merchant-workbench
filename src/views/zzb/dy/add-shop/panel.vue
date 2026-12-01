<script setup>
import { ref } from 'vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

const connection = useConnectionStore()
const busy = ref(false)
const errorText = ref('')
const message = ref('')

function failMessage(data) {
  if (data.code === 'ZZB_OFFLINE' || data.code === 'NOT_LOGGED_IN' || data.code === 'RENDERER_NOT_READY') {
    connection.zzbOnline = false
    return '至尊宝没有开，或主窗口还没就绪。请打开并登录至尊宝。'
  }
  return data.message || '调用失败'
}

async function openLogin() {
  errorText.value = ''
  message.value = ''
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
    const data = await callZzbTool('add_dy_shop_account', {}, connection.zzbToken.trim())
    if (data.ok === false) {
      errorText.value = failMessage(data)
      return
    }
    message.value = data.message || data.next || '登录窗已在至尊宝打开。请在那个窗口里完成登录，然后回到店铺管理刷新。'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="goods-sale">
    <p class="status">这一步会在至尊宝客户端打开抖店登录窗。账号和验证在那个窗口里完成。</p>
    <p v-if="errorText" class="error" role="alert">{{ errorText }}</p>
    <p v-if="message" class="status">{{ message }}</p>
    <button type="button" class="submit" :disabled="busy" @click="openLogin">
      {{ busy ? '打开中' : '打开登录窗' }}
    </button>
  </section>
</template>
