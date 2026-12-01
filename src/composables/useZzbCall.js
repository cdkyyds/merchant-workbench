import { ref } from 'vue'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

export function useZzbCall() {
  const connection = useConnectionStore()
  const loading = ref(false)
  const errorText = ref('')

  async function call(tool, args = {}) {
    errorText.value = ''
    const token = await connection.ensureZzbToken()
    if (!token) {
      errorText.value = connection.zzbMessage || '请先打开并登录至尊宝。'
      return null
    }
    loading.value = true
    try {
      const data = await callZzbTool(tool, args, token)
      if (data.ok === false) {
        errorText.value = data.message || '调用失败'
        return null
      }
      return data
    } catch (error) {
      errorText.value = error instanceof Error ? error.message : '调用失败'
      return null
    } finally {
      loading.value = false
    }
  }

  return { loading, errorText, call }
}

export function splitList(value) {
  return String(value || '').split(/[,，\n]/).map((item) => item.trim()).filter(Boolean)
}
