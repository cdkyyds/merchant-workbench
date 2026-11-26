import { createRouter, createWebHashHistory } from 'vue-router'
import Layout from '@/layout/index.vue'
import { featureRoutes } from './routes.js'
import { useConnectionStore } from '@/store/connection.js'
import { useCapabilities } from '@/store/capabilities.js'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: Layout,
      redirect: '/fy-scene',
      children: featureRoutes,
    },
  ],
})

function connectLocation(to) {
  const requires = to.meta?.requires
  return {
    path: '/connect',
    query: {
      provider: requires === 'fy' ? 'fy' : requires === 'xf' ? 'xf' : 'zzb',
      redirect: to.fullPath,
    },
  }
}

router.beforeEach((to) => {
  const requires = to.meta?.requires
  if (!requires) return true
  const connection = useConnectionStore()
  // 连接探测还没结束时先进入页面外壳，不挡住第一屏
  if (!connection.sessionReady) return true
  const capabilities = useCapabilities()
  if (capabilities.isUnlocked(requires)) return true
  return connectLocation(to)
})

router.onError((error) => {
  const message = String(error?.message || '')
  if (!/dynamically imported module|Importing a module script failed/i.test(message)) return
  const key = 'workbench.chunk-reload'
  if (sessionStorage.getItem(key)) return
  sessionStorage.setItem(key, '1')
  location.reload()
})

router.afterEach(() => {
  try {
    sessionStorage.removeItem('workbench.chunk-reload')
  } catch {
    // ignore
  }
})

export default router
