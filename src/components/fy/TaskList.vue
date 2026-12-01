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

/** 结果格按任务自己的比例出（9:16 就是竖版）；拿不到比例就按图片自身比例撑开，都不裁图 */
const CELL_WIDTH = 220

function ratioOf(task) {
  const [a, b] = String(task?.ratio || '').split(':').map(Number)
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return null
  return { w: a, h: b }
}

function cellHeight(task) {
  const ratio = ratioOf(task)
  if (!ratio) return 0
  return Math.round((CELL_WIDTH * ratio.h) / ratio.w)
}

function cellStyle(task) {
  const height = cellHeight(task)
  return height ? { width: `${CELL_WIDTH}px`, height: `${height}px` } : { width: `${CELL_WIDTH}px` }
}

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
        <div v-for="url in task.images" :key="url" class="image-item" :style="cellStyle(task)">
          <img
            :src="url"
            :width="CELL_WIDTH"
            :height="cellHeight(task)"
            alt="生成结果"
            loading="lazy"
            decoding="async"
            @click="preview(url)"
          />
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
      <p v-else-if="task.status === 3" class="empty">任务已完成，但没有返回可预览的结果。</p>
      <div v-else class="task-pending" aria-hidden="true" />
    </article>

    <a-modal v-model:open="previewOpen" :footer="null" :width="860" centered :z-index="2000" destroy-on-close>
      <img v-if="previewUrl" :src="previewUrl" class="preview-image" alt="预览" />
    </a-modal>
  </section>
</template>

<style scoped>
.images { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; }
.image-item { position: relative; flex: 0 0 auto; border-radius: 8px; overflow: hidden; background: #f2f3f5; }
.image-item img {
  display: block;
  width: 100%;
  height: 100%;
  max-height: 420px;
  object-fit: contain;
  cursor: zoom-in;
}
.image-actions { position: absolute; right: 6px; bottom: 6px; display: flex; gap: 6px; opacity: 0; visibility: hidden; }
.image-item:hover .image-actions { opacity: 1; visibility: visible; }
.image-actions button { width: 28px; height: 28px; border: 0; border-radius: 6px; background: rgba(0, 0, 0, .55); color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.image-actions button:hover { background: rgba(0, 0, 0, .75); }
.video-box { position: relative; }
.video-box video { width: 100%; max-width: 360px; border-radius: 8px; display: block; }
.video-download { position: absolute; right: 8px; bottom: 8px; border: 0; border-radius: 6px; background: rgba(0, 0, 0, .55); color: #fff; padding: 4px 8px; cursor: pointer; font-size: 12px; }
.preview-image { display: block; width: 100%; max-height: 78vh; object-fit: contain; }
</style>
