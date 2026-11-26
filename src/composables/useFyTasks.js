import { onMounted, onUnmounted, ref, unref, watch } from 'vue'
import { listTasks, pullFySession, watchTask } from '@/api/fy.js'
import { saveFyToken } from '@/api/fy.js'
import { useConnectionStore } from '@/store/connection.js'

function preload(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve()
      return
    }
    const image = new Image()
    const done = () => resolve()
    image.onload = done
    image.onerror = done
    image.decoding = 'async'
    image.src = url
    setTimeout(done, 8000)
  })
}

export function useFyTasks(getTaskType) {
  const connection = useConnectionStore()
  const tasks = ref([])
  const loading = ref(false)
  const stops = []

  function stopAll() {
    while (stops.length) stops.pop()()
  }

  function track(item, token) {
    if (item.status === 3 || item.status === 5) return
    const stop = watchTask(item.taskNo, token, (view) => {
      const current = tasks.value.find((row) => row.taskNo === item.taskNo)
      if (!current) return
      current.status = view.status
      current.message = view.message
      current.video = view.video
      if (view.status === 3 && view.images?.length) {
        Promise.all(view.images.map(preload)).then(() => {
          current.images = view.images
        })
      }
    })
    stops.push(stop)
  }

  async function load() {
    const taskType = Number(typeof getTaskType === 'function' ? getTaskType() : unref(getTaskType))
    if (!taskType) return
    if (!connection.fyToken.trim()) {
      const session = await pullFySession()
      if (session.apiKey) {
        connection.fyToken = session.apiKey
        saveFyToken(session.apiKey)
      }
    }
    const token = connection.fyToken.trim()
    if (!token) {
      tasks.value = []
      return
    }
    loading.value = true
    stopAll()
    try {
      const result = await listTasks(taskType, token)
      tasks.value = result.list
      result.list.forEach((item) => track(item, token))
    } finally {
      loading.value = false
    }
  }

  function pushTask({ taskNo, title, token }) {
    const item = { taskNo, title, status: 1, images: [], video: '', message: '' }
    tasks.value = [item, ...tasks.value.filter((row) => row.taskNo !== taskNo)]
    track(item, token)
    return item
  }

  function onAiTask(event) {
    const detail = event?.detail || {}
    if (!detail.taskNo) return
    if (tasks.value.some((row) => row.taskNo === detail.taskNo)) return
    const token = connection.fyToken.trim()
    if (!token) return
    pushTask({ taskNo: detail.taskNo, title: detail.title || 'AI 生成', token })
  }

  onMounted(() => {
    load()
    window.addEventListener('workbench:fy-task', onAiTask)
  })
  watch(() => (typeof getTaskType === 'function' ? getTaskType() : unref(getTaskType)), load)
  onUnmounted(() => {
    stopAll()
    window.removeEventListener('workbench:fy-task', onAiTask)
  })

  return { tasks, loading, pushTask, reload: load }
}
