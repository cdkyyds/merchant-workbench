<script setup>
import { computed, ref } from 'vue'
import FormTabs from '@/components/fy/FormTabs.vue'
import MediaUpload from '@/components/fy/MediaUpload.vue'
import OptionPicks from '@/components/fy/OptionPicks.vue'
import TaskList from '@/components/fy/TaskList.vue'
import ErrorSummary from '@/components/form/ErrorSummary.vue'
import { createTask } from '@/api/fy.js'
import { useFyTasks } from '@/composables/useFyTasks.js'
import { useConnectionStore } from '@/store/connection.js'

const IMAGE = '.jpeg,.jpg,.png,.bmp,.webp,image/jpeg,image/png,image/bmp,image/webp'
const MODES = [
  { label: '自由创作', value: 'base', path: '/productAi/commonImgGen', placeholder: '在此自由输入画面描述' },
  { label: '模特换装', value: 'dress', path: '/productAi/modelDressUp', placeholder: '举例：把[图1]的服装试穿到图2的人物身上，保持[图2]的人物和姿势不变' },
  { label: '跨境翻译', value: 'trans', path: '/productAi/productTrans', placeholder: '举例：把[图1]的中文改为英文，其他内容保持不变' },
  { label: '首饰上身', value: 'jewelry', path: '/productAi/jewelryTryOn', placeholder: '举例：让[图1]的女孩穿上[图2]的上衣，[图3]的裤子，[图4]的鞋子，坐在椅子上' },
]
const connection = useConnectionStore()
const kind = ref('base')
const taskTypeOf = { base: 50, dress: 30, trans: 40, jewelry: 80 }
const { tasks, loading, pushTask } = useFyTasks(() => taskTypeOf[kind.value])
const mode = ref('single')
const media = ref([])
const prompt = ref('')
const ratio = ref('1:1')
const num = ref(1)
const submitting = ref(false)
const errorText = ref('')
const errorBox = ref(null)
const current = computed(() => MODES.find((item) => item.value === kind.value))
const maxCount = computed(() => (mode.value === 'batch' ? 20 : 5))

function report(message) {
  errorText.value = message
  errorBox.value?.focus()
}

async function checkImage(file) {
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return '无法读取图片'
  const { width, height } = bitmap
  bitmap.close?.()
  if (width < 240 || height < 240 || width > 8000 || height > 8000) return '图片宽高需在 240～8000px'
  if (Math.max(width, height) / Math.min(width, height) > 8) return '图片比例需在 1:8～8:1'
  return ''
}

async function submit() {
  errorText.value = ''
  const urls = media.value.filter((item) => item.url).map((item) => item.url)
  if (media.value.some((item) => item.uploading)) return report('图片还在上传')
  if (!urls.length) return report('请先上传参考图')
  if (!prompt.value.trim()) return report('请填写生成说明')
  if (!(await connection.ensureFyToken())) return report('请先打开并登录飞影，工作台会自动读取 ApiKey')
  submitting.value = true
  try {
    const groups = mode.value === 'batch' ? urls.map((url) => [url]) : [urls.slice(0, 5)]
    for (const group of groups) {
      const created = await createTask(current.value.path, {
        imgUrl: group.join(','),
        prompt: prompt.value.trim(),
        ratio: ratio.value,
        num: mode.value === 'batch' ? 1 : num.value,
      }, connection.fyToken.trim())
      if (!created.ok) return report(created.message)
      pushTask({ taskNo: created.taskNo, title: current.value.label, token: connection.fyToken.trim() })
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="fy-page">
    <form class="fy-panel" @submit.prevent="submit">
      <h2 class="fy-title">{{ current.label }}</h2>
      <FormTabs v-model="kind" :tabs="MODES.map((item) => ({ key: item.value, label: item.label }))" />
      <FormTabs v-model="mode" :tabs="[{ key: 'single', label: '单次生成' }, { key: 'batch', label: '批量生成' }]" />
      <ErrorSummary ref="errorBox" :message="errorText" />
      <MediaUpload
        v-model="media"
        :label="mode === 'batch' ? '参考图（可批量上传）' : '参考图（最多五张）'"
        format-hint="图片：jpeg、jpg、png、bmp、webp"
        size-hint="≤20MB（宽高 240～8000px，比例 1:8～8:1）"
        :accept="IMAGE"
        :max-count="maxCount"
        :max-m-b="20"
        :token="connection.fyToken"
        :check-file="checkImage"
      />
      <div class="zzb_form_textarea_group">
        <span class="zzb_form_textarea_group_label">{{ mode === 'batch' ? '统一生成说明' : '生成说明' }}</span>
        <div class="zzb_form_textarea_group_box">
          <textarea v-model="prompt" class="zzb_form_textarea_group_field" :placeholder="current.placeholder" />
        </div>
      </div>
      <OptionPicks v-model="ratio" label="图片尺寸" :options="[{ label: '1:1', value: '1:1' }, { label: '3:4', value: '3:4' }, { label: '9:16', value: '9:16' }]" />
      <OptionPicks v-if="mode === 'single'" v-model="num" label="生成数量" :options="[1, 2, 3, 4, 5].map((value) => ({ label: String(value), value }))" />
      <div class="zzb_form_submit">
        <button type="submit" class="zzb_form_submit_btn" :disabled="submitting">{{ submitting ? '提交中' : '开始生成' }}</button>
        <p class="zzb_form_submit_notice">飞影AI生成内容均由人工智能模型生成，不代表平台立场</p>
      </div>
    </form>
    <TaskList :tasks="tasks" :loading="loading" />
  </div>
</template>
