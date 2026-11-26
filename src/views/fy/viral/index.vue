<script setup>
import { computed, ref } from 'vue'
import MediaUpload from '@/components/fy/MediaUpload.vue'
import OptionPicks from '@/components/fy/OptionPicks.vue'
import TaskList from '@/components/fy/TaskList.vue'
import ErrorSummary from '@/components/form/ErrorSummary.vue'
import { createTask } from '@/api/fy.js'
import { useFyTasks } from '@/composables/useFyTasks.js'
import { useConnectionStore } from '@/store/connection.js'

const IMAGE = '.jpeg,.jpg,.png,.webp,image/jpeg,image/png,image/webp'
const VIDEO = 'video/mp4,video/quicktime,.mp4,.mov'
const connection = useConnectionStore()
const { tasks, loading, pushTask } = useFyTasks(() => 90)
const mode = ref(1)
const videos = ref([])
const images = ref([])
const productName = ref('')
const prompt = ref('')
const resolution = ref('720P')
const duration = ref(0)
const submitting = ref(false)
const errorText = ref('')
const errorBox = ref(null)
const personMode = computed(() => mode.value === 2)

function report(message) {
  errorText.value = message
  errorBox.value?.focus()
}

function readDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      const value = video.duration
      URL.revokeObjectURL(url)
      resolve(value)
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(0)
    }
    video.src = url
  })
}

async function checkVideo(file) {
  const seconds = await readDuration(file)
  if (!seconds) return '无法读取视频'
  if (seconds < 3 || seconds > 60) return '参考视频时长需在 3～60 秒'
  duration.value = Math.round(seconds)
  return ''
}

async function checkImage(file) {
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return '无法读取图片'
  const { width, height } = bitmap
  bitmap.close?.()
  if (Math.min(width, height) < 300) return '参考图短边不能小于 300px'
  if (Math.max(width, height) / Math.min(width, height) > 2.5) return '参考图比例不能超过 2.5'
  return ''
}

async function submit() {
  errorText.value = ''
  const video = videos.value.find((item) => item.url)
  const urls = images.value.filter((item) => item.url).map((item) => item.url)
  if ([...videos.value, ...images.value].some((item) => item.uploading)) return report('素材还在上传')
  if (!video) return report('请上传参考视频')
  if (!urls.length) return report('请上传 1 到 5 张参考图')
  if (!personMode.value && !productName.value.trim()) return report('请填写商品名称')
  if (!prompt.value.trim()) return report('请填写生成要求')
  if (!duration.value) return report('没有读到视频秒数')
  if (!(await connection.ensureFyToken())) return report('请先打开并登录飞影，工作台会自动读取 ApiKey')
  submitting.value = true
  try {
    const created = await createTask('/videoRecreate/createTask', {
      videoUrl: video.url,
      imgUrls: urls.slice(0, 5).join(','),
      prompt: personMode.value || !productName.value.trim()
        ? prompt.value.trim()
        : `商品名称：${productName.value.trim()}\n${prompt.value.trim()}`,
      resolution: '720P',
      originDuration: duration.value,
    }, connection.fyToken.trim())
    if (!created.ok) return report(created.message)
    pushTask({ taskNo: created.taskNo, title: '爆款复刻', token: connection.fyToken.trim() })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="fy-page">
    <form class="fy-panel" @submit.prevent="submit">
      <h2 class="fy-title">爆款复刻</h2>
      <OptionPicks v-model="mode" label="替换方式" :options="[{ label: '商品替换', value: 1 }, { label: '人物替换', value: 2 }]" :columns="2" />
      <ErrorSummary ref="errorBox" :message="errorText" />
      <MediaUpload
        v-model="videos"
        label="参考素材"
        format-hint="视频格式：mp4、mov"
        size-hint="不超过 100MB，时长 3～60 秒"
        :accept="VIDEO"
        :max-count="1"
        :max-m-b="100"
        kind="file"
        :token="connection.fyToken"
        :check-file="checkVideo"
      />
      <MediaUpload
        v-model="images"
        :label="personMode ? '人物素材' : '商品素材'"
        format-hint="图片格式：jpeg、jpg、png、webp"
        size-hint="不超过 20MB，短边至少 300px，最多 5 张"
        :accept="IMAGE"
        :max-count="5"
        :max-m-b="20"
        :token="connection.fyToken"
        :check-file="checkImage"
      />
      <div v-if="!personMode" class="zzb_form_input">
        <div class="zzb_form_input_label_row"><span class="zzb_form_input_required">*</span><span>商品名称</span></div>
        <input v-model="productName" class="zzb_form_input_field" type="text" placeholder="请输入商品名称" />
      </div>
      <div class="zzb_form_textarea_group">
        <span class="zzb_form_textarea_group_label">{{ personMode ? '人物描述' : '商品详情' }}</span>
        <div class="zzb_form_textarea_group_box">
          <textarea v-model="prompt" class="zzb_form_textarea_group_field" :placeholder="personMode ? '请描述目标人物的外貌、服装' : '请描述商品特点、材质、用途'" />
        </div>
      </div>
      <OptionPicks v-model="resolution" label="视频分辨率" :options="[{ label: '720P', value: '720P' }]" :columns="1" />
      <div class="zzb_form_submit">
        <button type="submit" class="zzb_form_submit_btn" :disabled="submitting">{{ submitting ? '提交中' : '开始生成' }}</button>
        <p class="zzb_form_submit_notice">飞影AI生成内容均由人工智能模型生成，不代表平台立场</p>
      </div>
    </form>
    <TaskList :tasks="tasks" :loading="loading" />
  </div>
</template>
