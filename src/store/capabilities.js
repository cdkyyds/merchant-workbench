import { computed } from 'vue'
import { readXfShop, xfShopVersion } from '@/api/xf.js'
import { isAiConfigured } from '@/store/ai.js'
import { useConnectionStore } from '@/store/connection.js'

export const CAPABILITY_META = {
  zzb: {
    label: '至尊宝 skill',
    provider: 'zzb',
    pages: '拼多多 / 抖店 / 千川',
    description: '一个设备 Token 同时解锁拼多多、抖店和千川页面。',
  },
  fy: {
    label: '飞影 skill',
    provider: 'fy',
    pages: '飞影 5 个页面',
    description: '接入 ApiKey 后解锁爆款首图、商品套图、详情图、自由创作、爆款复刻。',
  },
  xf: {
    label: '晓风 skill',
    provider: 'xf',
    pages: '晓风上货页面',
    description: '授权抖店后解锁晓风上货、批量修改、竞品复刻和店铺页面。',
  },
  model: {
    label: '模型配置',
    provider: 'model',
    pages: 'AI 助手',
    description: '配置一次，整个工作台的 AI 助手共用。',
  },
}

export function useCapabilities() {
  const connection = useConnectionStore()

  const zzb = computed(() => Boolean(connection.zzbOnline && connection.zzbReady))
  const fy = computed(() => Boolean(connection.fyOnline && String(connection.fyToken || '').trim()))
  const xf = computed(() => {
    xfShopVersion.value
    return Boolean(readXfShop()?.token)
  })
  const model = computed(() => isAiConfigured())

  function isUnlocked(key) {
    if (key === 'zzb') return zzb.value
    if (key === 'fy') return fy.value
    if (key === 'xf') return xf.value
    if (key === 'model') return model.value
    return true
  }

  function stateOf(key) {
    if (isUnlocked(key)) return 'ready'
    if (key === 'zzb') return connection.zzbOnline ? 'error' : 'empty'
    if (key === 'fy') return String(connection.fyToken || '').trim() ? 'error' : 'empty'
    return 'empty'
  }

  return { connection, zzb, fy, model, isUnlocked, stateOf }
}
