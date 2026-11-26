<script setup>
import { ref } from 'vue'
import { DownloadOutlined, EyeOutlined } from '@ant-design/icons-vue'

defineProps({
  tasks: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
})

const statusText = {
  0: '排队中',
  1: '生成中',
  3: '已完成',
  5: '生成失败',
}
const previewOpen = ref(false)
const previewUrl = ref('')

function preview(url) {
  previewUrl.value = url
  previewOpen.value = true
}

function extOf(url) {
  const match = String(url || '').match(/\.(png|jpe?g|webp|gif|bmp)(?:\?|$)/i)
  return match ? match[1].toLowerCase() : 'png'
}

async function download(url) {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) throw new Error('下载失败')
    const blob = await res.blob()
    const type = blob.type || ''
    const ext = type.includes('jpeg') ? 'jpg'
      : type.includes('png') ? 'png'
        : type.includes('webp') ? 'webp'
          : type.includes('gif') ? 'gif'
            : extOf(url)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `feiying-${Date.now()}.${ext}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  } catch {
    window.open(url, '_blank', 'noopener')
  }
}
</script>

<template>
  <section class="fy-stage" aria-live="polite">
    <p v-if="loading && !tasks.length" class="empty">正在读取历史记录</p>
    <p v-else-if="!tasks.length" class="empty">生成结果会显示在这里。提交后可以继续填写下一张，不用等这一张结束。</p>
    <article v-for="task in tasks" :key="task.taskNo" class="task-card">
      <header>
        <strong>{{ task.title }}</strong>
        <span v-if="task.tag" class="task-tag">{{ task.tag }}</span>
        <span class="task-status">{{ statusText[task.status] || '生成中' }}</span>
      </header>
      <div v-if="task.status === 3 && task.images.length" class="images">
        <div v-for="url in task.images" :key="url" class="image-item">
          <img :src="url" alt="生成结果" loading="lazy" @click="preview(url)" />
          <div class="image-actions">
            <button type="button" title="预览" aria-label="预览" @click.stop="preview(url)">
              <EyeOutlined />
            </button>
            <button type="button" title="下载" aria-label="下载" @click.stop="download(url)">
              <DownloadOutlined />
            </button>
          </div>
        </div>
      </div>
      <div v-else-if="task.status === 3 && task.video" class="video-box">
        <video :src="task.video" controls />
        <button type="button" class="video-download" title="下载视频" @click="download(task.video)">
          <DownloadOutlined /> 下载
        </button>
      </div>
      <p v-else-if="task.status === 5" class="error">{{ task.message || '生成失败' }}</p>
      <div v-else class="task-pending" aria-hidden="true" />
    </article>

    <a-modal v-model:open="previewOpen" :footer="null" :width="860" centered :z-index="2000" destroy-on-close>
      <img v-if="previewUrl" :src="previewUrl" class="preview-image" alt="预览" />
    </a-modal>
  </section>
</template>

<style scoped>
.images { display: flex; flex-wrap: wrap; gap: 10px; }
.image-item { position: relative; border-radius: 8px; overflow: hidden; background: #f2f3f5; }
.image-item img { display: block; width: 220px; height: 220px; object-fit: cover; cursor: zoom-in; }
.image-actions { position: absolute; right: 6px; bottom: 6px; display: flex; gap: 6px; opacity: 0; transition: opacity .2s; }
.image-item:hover .image-actions { opacity: 1; }
.image-actions button { width: 28px; height: 28px; border: 0; border-radius: 6px; background: rgba(0, 0, 0, .55); color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.image-actions button:hover { background: rgba(0, 0, 0, .75); }
.video-box { position: relative; }
.video-box video { width: 100%; max-width: 360px; border-radius: 8px; display: block; }
.video-download { position: absolute; right: 8px; bottom: 8px; border: 0; border-radius: 6px; background: rgba(0, 0, 0, .55); color: #fff; padding: 4px 8px; cursor: pointer; font-size: 12px; }
.preview-image { display: block; width: 100%; max-height: 78vh; object-fit: contain; }
</style>
