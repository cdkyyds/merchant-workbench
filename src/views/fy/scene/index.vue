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
const ZH = '文字要求简体中文'
const connection = useConnectionStore()
const { tasks, loading, pushTask } = useFyTasks(() => 20)
const mode = ref('single')
const media = ref([])
const prompt = ref(`我是卖这个商品的电商商家，帮我生成一张爆款首图，${ZH}`)
const ratio = ref('1:1')
const num = ref(1)
const submitting = ref(false)
const errorText = ref('')
const errorBox = ref(null)
const maxCount = computed(() => (mode.value === 'batch' ? 20 : 3))

function report(message) {
  errorText.value = message
  errorBox.value?.focus()
}

function ensureZh(text) {
  const value = String(text || '').trim()
  if (!value || value.includes(ZH)) return value
  return /[。！？!?，,、；;：:]$/.test(value) ? `${value}${ZH}` : `${value}，${ZH}`
}

async function submit() {
  errorText.value = ''
  const urls = media.value.filter((item) => item.url && !item.uploading).map((item) => item.url)
  if (media.value.some((item) => item.uploading)) return report('图片还在上传')
  if (!urls.length) return report('请先上传商品图片')
  if (mode.value === 'single' && urls.length > 3) return report('单次生成最多 3 张商品图')
  const text = ensureZh(prompt.value)
  prompt.value = text
  if (!text) return report('请填写商品说明')
  if (!(await connection.ensureFyToken())) return report('请先打开并登录飞影，工作台会自动读取 ApiKey')
  submitting.value = true
  try {
    const groups = mode.value === 'batch' ? urls.map((url) => [url]) : [urls]
    for (const group of groups) {
      const created = await createTask('/productAi/sceneImgGen', {
        imgUrl: group.join(','),
        prompt: text,
        ratio: ratio.value,
        num: mode.value === 'batch' ? 1 : num.value,
      }, connection.fyToken.trim())
      if (!created.ok) return report(created.message)
      pushTask({ taskNo: created.taskNo, title: '爆款首图', token: connection.fyToken.trim() })
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="fy-page">
    <form class="fy-panel" @submit.prevent="submit">
      <h2 class="fy-title">爆款首图</h2>
      <FormTabs v-model="mode" :tabs="[{ key: 'single', label: '单次生成' }, { key: 'batch', label: '批量生成' }]" />
      <ErrorSummary ref="errorBox" :message="errorText" />
      <MediaUpload
        v-model="media"
        :label="mode === 'batch' ? '商品图片（可批量上传）' : '商品图片（最多三张）'"
        format-hint="图片格式：jpeg、jpg、png、bmp、webp"
        size-hint="文件大小：单个文件不超过10MB"
        :accept="IMAGE"
        :max-count="maxCount"
        :max-m-b="10"
        :token="connection.fyToken"
      />
      <div class="zzb_form_textarea_group">
        <span class="zzb_form_textarea_group_label">{{ mode === 'batch' ? '统一商品说明' : '商品说明' }}</span>
        <div class="zzb_form_textarea_group_box">
          <textarea v-model="prompt" class="zzb_form_textarea_group_field" placeholder="上传图片后可以改这段说明" />
        </div>
      </div>
      <OptionPicks v-model="ratio" label="图片尺寸" :options="[{ label: '1:1', value: '1:1' }, { label: '3:4', value: '3:4' }]" :columns="2" />
      <OptionPicks
        v-if="mode === 'single'"
        v-model="num"
        label="生成组数"
        :options="[1, 2, 3, 4, 5].map((value) => ({ label: String(value), value }))"
      />
      <div class="zzb_form_submit">
        <button type="submit" class="zzb_form_submit_btn" :disabled="submitting">{{ submitting ? '提交中' : '开始生成' }}</button>
        <p class="zzb_form_submit_notice">飞影AI生成内容均由人工智能模型生成，不代表平台立场</p>
      </div>
    </form>
    <TaskList :tasks="tasks" :loading="loading" />
  </div>
</template>
