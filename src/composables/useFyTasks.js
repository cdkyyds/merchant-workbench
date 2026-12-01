import { onMounted, onUnmounted, ref, unref, watch } from 'vue'
import { fetchFyHistory, watchTask } from '@/api/fy.js'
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

  function track(item) {
    if (item.status === 3 || item.status === 5) return
    let fails = 0
    const stop = watchTask(item.taskNo, (view) => {
      fails = 0
      const current = tasks.value.find((row) => row.taskNo === item.taskNo)
      if (!current) return
      current.status = view.status
      current.message = view.message
      current.video = view.video
      if (view.ratio) current.ratio = view.ratio
      if (view.status === 3 && view.images?.length) {
        Promise.all(view.images.map(preload)).then(() => {
          current.images = view.images
        })
      }
    }, () => {
      // 任务号查不到就别一直转圈：连续 3 次失败标成失败并停止轮询
      fails += 1
      if (fails < 3) return true
      const current = tasks.value.find((row) => row.taskNo === item.taskNo)
      if (current) {
        current.status = 5
        current.message = '任务查不到，可能已失效或已过期'
      }
      return false
    })
    stops.push(stop)
  }

  async function load() {
    const taskType = Number(typeof getTaskType === 'function' ? getTaskType() : unref(getTaskType))
    if (!taskType) return
    if (!connection.fyCredential) {
      tasks.value = []
      return
    }
    loading.value = true
    stopAll()
    try {
      tasks.value = await fetchFyHistory(taskType, 20)
      tasks.value.forEach((item) => track(item))
    } finally {
      loading.value = false
    }
  }

  function pushTask({ taskNo, title }) {
    const item = { taskNo, title, status: 1, images: [], video: '', message: '' }
    tasks.value = [item, ...tasks.value.filter((row) => row.taskNo !== taskNo)]
    track(item)
    return item
  }

  function onAiTask(event) {
    const detail = event?.detail || {}
    if (!detail.taskNo) return
    if (tasks.value.some((row) => row.taskNo === detail.taskNo)) return
    if (!connection.fyCredential) return
    pushTask({ taskNo: detail.taskNo, title: detail.title || 'AI 生成' })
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
