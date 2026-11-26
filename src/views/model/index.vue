<script setup>
import { computed, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { aiConfig, isAiConfigured, saveAiConfig, testAiConnection } from '@/store/ai.js'
import { dataDir, hasNativeStore, openDataDir, storageEncrypted } from '@/store/persist.js'

const form = reactive({
  baseUrl: aiConfig.baseUrl,
  apiKey: aiConfig.apiKey,
  model: aiConfig.model,
  temperature: aiConfig.temperature,
})
const testing = ref(false)
const status = computed(() => (isAiConfigured() ? '已配置' : '未配置'))
const storagePath = computed(() => dataDir || '浏览器本地存储（开发模式）')

function save() {
  saveAiConfig({ ...form, temperature: Number(form.temperature) || 0.3 })
  message.success('已保存，下次打开客户端还在')
}

async function test() {
  saveAiConfig({ ...form, temperature: Number(form.temperature) || 0.3 })
  testing.value = true
  try {
    const reply = await testAiConnection()
    message.success(`连接成功：${reply}`)
  } catch (error) {
    if (error?.kind === 'config') message.error(`这个配置不能用：${error.message}。请检查 API Key、模型名后重新保存。`)
    else message.error(error.message)
  } finally {
    testing.value = false
  }
}

function openDir() {
  openDataDir()
}
</script>

<template>
  <div class="model-page">
    <div class="model-head">
      <div>
        <h2>模型配置</h2>
        <p>配置一次，整个工作台共用；保存到本机数据目录，不上传服务器。</p>
      </div>
      <span class="model-status" :class="{ ok: status === '已配置' }">{{ status }}</span>
    </div>

    <a-form layout="vertical" class="model-form">
      <a-form-item label="Base URL">
        <a-input v-model:value="form.baseUrl" placeholder="https://api.deepseek.com/v1" />
        <p class="tip">OpenAI 兼容地址，系统会请求 <code>{baseUrl}/chat/completions</code></p>
      </a-form-item>

      <a-form-item label="API Key">
        <a-input-password v-model:value="form.apiKey" placeholder="sk-..." />
        <p class="tip">保存在本机数据目录，客户端关闭、升级都不丢；不写日志，不上传。</p>
      </a-form-item>

      <a-form-item label="模型名">
        <a-input v-model:value="form.model" placeholder="deepseek-chat" />
        <p class="tip">例如 deepseek-chat、qwen-plus、moonshot-v1-8k、gpt-4o-mini；需要支持 function calling。</p>
      </a-form-item>

      <a-form-item label="温度">
        <a-input-number v-model:value="form.temperature" :min="0" :max="1" :step="0.1" style="width: 160px" />
      </a-form-item>

      <div class="model-actions">
        <a-button type="primary" @click="save">保存</a-button>
        <a-button :loading="testing" @click="test">测试连接</a-button>
      </div>
    </a-form>

    <div class="model-storage">
      <div class="model-storage-main">
        <span class="model-storage-label">保存位置</span>
        <code class="model-storage-path">{{ storagePath }}</code>
      </div>
      <a-button v-if="hasNativeStore" size="small" @click="openDir">打开数据目录</a-button>
    </div>
    <p class="model-storage-note">
      <template v-if="hasNativeStore">
        {{ storageEncrypted ? 'API Key 已用系统加密保存，只在这台电脑上能解开。' : '当前系统不支持加密，API Key 以明文保存在本机数据目录。' }}
      </template>
      <template v-else>
        当前是浏览器开发模式，配置暂存在 localStorage。
      </template>
      换电脑或清理数据目录后需要重填一次。
    </p>

    <div class="model-note">
      <strong>说明</strong>
      <ul>
        <li>保存后，AI 工作台、AI 助手和后续平台页面都读这份配置，不再各自填。</li>
        <li>Key 失效、模型名不对时，页面会提示并跳回这里，重填保存即可恢复。</li>
        <li>操作日志和客户端日志都保留 30 天，超过自动清理。</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.model-page { max-width: 720px; padding: 24px; }
.model-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
.model-head h2 { margin: 0 0 6px; font-size: 20px; color: #1d2129; }
.model-head p { margin: 0; color: #86909c; font-size: 13px; }
.model-status { font-size: 12px; color: #86909c; background: #f2f3f5; border-radius: 12px; padding: 2px 10px; }
.model-status.ok { color: #00b42a; background: #e8ffea; }
.model-form { background: #fff; border: 1px solid #e5e6eb; border-radius: 8px; padding: 20px 20px 8px; }
.tip { margin: 6px 0 0; color: #86909c; font-size: 12px; }
.model-actions { display: flex; gap: 12px; margin: 8px 0 16px; }
.model-storage { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 16px; padding: 12px 16px; border: 1px solid #e5e6eb; border-radius: 8px; background: #fff; }
.model-storage-main { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.model-storage-label { font-size: 12px; color: #86909c; }
.model-storage-path { font-size: 12px; color: #1d2129; word-break: break-all; }
.model-storage-note { margin: 8px 0 0; color: #86909c; font-size: 12px; line-height: 1.7; }
.model-note { margin-top: 16px; color: #4e5969; font-size: 13px; line-height: 1.9; }
.model-note strong { display: block; margin-bottom: 4px; color: #1d2129; }
.model-note ul { margin: 0; padding-left: 18px; }
</style>
