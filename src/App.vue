<script setup>
import { onBeforeUnmount, onErrorCaptured, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Modal } from 'ant-design-vue'
import { startPageVersionCheck } from '@/utils/pageVersion.js'

const router = useRouter()
const errorText = ref('')
let lastAiIssueAt = 0

/**
 * 模型配置被拒（Key 失效、模型名不对、Base URL 连不上）时，
 * 直接提示并跳到模型页重新填，保存后马上生效，不用重启客户端。
 */
function onAiConfigIssue(event) {
  const detail = event?.detail || {}
  const now = Date.now()
  if (now - lastAiIssueAt < 4000) return
  lastAiIssueAt = now
  const network = detail.kind === 'network'
  Modal.confirm({
    title: network ? '模型接口连不上' : '模型配置需要重新填写',
    content: `${detail.message || '模型请求失败'}。${network
      ? '检查 Base URL 和网络后重试，也可以换一个模型地址。'
      : '重新填写 API Key 和模型名后会自动保存，不用重启客户端。'}`,
    okText: '去重新配置',
    cancelText: '稍后再试',
    onOk: () => {
      router.push('/model')
    },
  })
}

onMounted(() => {
  startPageVersionCheck()
  window.addEventListener('workbench:ai-config-error', onAiConfigIssue)
})

onBeforeUnmount(() => {
  window.removeEventListener('workbench:ai-config-error', onAiConfigIssue)
})

onErrorCaptured((error) => {
  errorText.value = error?.message || String(error || '页面加载失败')
  console.error('[workbench]', error)
  return false
})

function reload() {
  location.reload()
}

function goHome() {
  location.hash = '#/zzb/pdd'
  location.reload()
}
</script>

<template>
  <div v-if="errorText" class="app-error">
    <h1>页面加载失败</h1>
    <p>页面遇到一个错误，刷新通常可以恢复。日志仍保存在本机，不会丢。</p>
    <pre>{{ errorText }}</pre>
    <div class="app-error-actions">
      <button type="button" class="primary" @click="reload">重新加载</button>
      <button type="button" @click="goHome">回到工作台</button>
    </div>
  </div>
  <router-view v-else />
</template>

<style scoped>
.app-error {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  max-width: 640px;
  margin: 80px auto;
  padding: 24px;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  background: #fff;
  color: #1d2129;
}
.app-error h1 { margin: 0; font-size: 20px; }
.app-error p { margin: 0; color: #4e5969; font-size: 13px; line-height: 1.7; }
.app-error pre {
  width: 100%;
  max-height: 160px;
  overflow: auto;
  margin: 4px 0;
  padding: 10px;
  border-radius: 6px;
  background: #f7f8fa;
  color: #f53f3f;
  font-size: 12px;
  white-space: pre-wrap;
}
.app-error-actions { display: flex; gap: 10px; }
.app-error-actions button {
  height: 32px;
  padding: 0 14px;
  border: 1px solid #d0d5dd;
  border-radius: 6px;
  background: #fff;
  color: #1d2129;
  cursor: pointer;
}
.app-error-actions button.primary { border-color: #3244df; background: #3244df; color: #fff; }
</style>
