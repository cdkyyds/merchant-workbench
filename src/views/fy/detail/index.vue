<script setup>
import { ref } from 'vue'
import MediaUpload from '@/components/fy/MediaUpload.vue'
import OptionPicks from '@/components/fy/OptionPicks.vue'
import TaskList from '@/components/fy/TaskList.vue'
import ErrorSummary from '@/components/form/ErrorSummary.vue'
import { createTask, helpWrite } from '@/api/fy.js'
import { useFyTasks } from '@/composables/useFyTasks.js'
import { useConnectionStore } from '@/store/connection.js'

const IMAGE = '.jpeg,.jpg,.png,.bmp,.webp,image/jpeg,image/png,image/bmp,image/webp'
const LANGUAGES = ['简体中文', '繁体中文', '英语', '泰语', '俄语', '越南语', '马来语', '葡萄牙语', '西班牙语', '法语', '德语', '日语', '韩语', '意大利语', '阿拉伯语', '印尼语', '菲律宾语']
  .map((value) => ({ label: value, value }))
const COLORS = [
  { label: '默认', value: '', colors: ['#000000', '#FFFFFF', '#666666', '#F5F5F5'] },
  { label: '薰衣草紫', value: '薰衣草紫', colors: ['#A78BFA', '#8B5CF6', '#5B21B6', '#EDE9FE'] },
  { label: '海洋蓝', value: '海洋蓝', colors: ['#0EA5E9', '#68B5DD', '#0369A1', '#E0F2FE'] },
  { label: '夕阳橙', value: '夕阳橙', colors: ['#F97316', '#EA580C', '#DC2626', '#FEF3C7'] },
  { label: '森林绿', value: '森林绿', colors: ['#059669', '#047857', '#065F46', '#ECFDF5'] },
  { label: '经典黑白', value: '经典黑白', colors: ['#000000', '#FFFFFF', '#666666', '#f5f5f5'] },
  { label: '玫瑰粉', value: '玫瑰粉', colors: ['#F472B6', '#EC4899', '#9D174D', '#FCE7F3'] },
  { label: '奢华金', value: '奢华金', colors: ['#F59E0B', '#D97706', '#B45309', '#FFFBEB'] },
  { label: '午夜蓝', value: '午夜蓝', colors: ['#1e293b', '#0f172a', '#020617', '#f1f5f9'] },
]
const connection = useConnectionStore()
const { tasks, loading, pushTask } = useFyTasks(() => 71)
const media = ref([])
const productName = ref('')
const prompt = ref('')
const ratio = ref('3:4')
const language = ref('简体中文')
const colorScheme = ref('')
const num = ref(9)
const writing = ref(false)
const submitting = ref(false)
const errorText = ref('')
const errorBox = ref(null)

function report(message) {
  errorText.value = message
  errorBox.value?.focus()
}

async function writePoints() {
  const image = media.value.find((item) => item.url)?.url
  if (!image) return report('请先上传商品图片')
  if (!(await connection.ensureFyToken())) return report('请先打开并登录飞影，工作台会自动读取 ApiKey')
  writing.value = true
  try {
    const data = await helpWrite(connection.fyToken.trim(), image)
    const point = data.result || data.Result || {}
    if (point.ProductName) productName.value = point.ProductName
    const lines = []
    ;(point.SellingPoints || []).forEach((item, index) => lines.push(`${index + 1}. ${item}`))
    if (lines.length) prompt.value = `${lines.join('\n')}\n生成要求： 图片内要有文案出现`
    if (!(data.code === 0 || data.success === true)) report(data.msg || '帮写失败')
  } catch (error) {
    report(error instanceof Error ? error.message : '帮写失败')
  } finally {
    writing.value = false
  }
}

async function submit() {
  errorText.value = ''
  const urls = media.value.filter((item) => item.url).map((item) => item.url)
  if (media.value.some((item) => item.uploading)) return report('图片还在上传')
  if (!urls.length) return report('请先上传商品图片')
  if (!productName.value.trim()) return report('请填写商品名称')
  if (!prompt.value.trim()) return report('请填写商品说明')
  if (!(await connection.ensureFyToken())) return report('请先打开并登录飞影，工作台会自动读取 ApiKey')
  submitting.value = true
  try {
    const created = await createTask('/productAi/productDetailDescriptionGenerate', {
      imgUrl: urls.slice(0, 5).join(','),
      productName: productName.value.trim(),
      vocInfo: prompt.value.trim(),
      language: language.value,
      style: colorScheme.value,
      imageCount: num.value,
      ratio: ratio.value,
    }, connection.fyToken.trim())
    if (!created.ok) return report(created.message)
    pushTask({ taskNo: created.taskNo, title: '电商详情图', token: connection.fyToken.trim() })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="fy-page">
    <form class="fy-panel" @submit.prevent="submit">
      <h2 class="fy-title">电商详情图</h2>
      <ErrorSummary ref="errorBox" :message="errorText" />
      <MediaUpload
        v-model="media"
        label="生成图片（最多五张）"
        format-hint="图片格式：jpeg、jpg、png、bmp、webp"
        size-hint="文件大小：单张图片不超过10MB"
        :accept="IMAGE"
        :max-count="5"
        :max-m-b="10"
        :token="connection.fyToken"
      />
      <div class="zzb_form_input">
        <div class="zzb_form_input_label_row"><span class="zzb_form_input_required">*</span><span>商品名称</span></div>
        <input v-model="productName" class="zzb_form_input_field" type="text" placeholder="上传后可点帮写识别" />
      </div>
      <div class="zzb_form_textarea_group">
        <span class="zzb_form_textarea_group_label" id="detail-prompt"><span class="zzb_form_textarea_group_required">*</span>商品说明</span>
        <button type="button" class="text-btn" :disabled="writing" @click="writePoints">{{ writing ? '帮写中' : '帮写卖点' }}</button>
        <div class="zzb_form_textarea_group_box">
          <textarea v-model="prompt" class="zzb_form_textarea_group_field" aria-labelledby="detail-prompt" placeholder="请输入商品卖点、使用场景或用户群体" />
        </div>
      </div>
      <OptionPicks v-model="ratio" label="图片尺寸" :options="[{ label: '1:1', value: '1:1' }, { label: '3:4', value: '3:4' }, { label: '9:16', value: '9:16' }]" />
      <OptionPicks v-model="language" label="语言选择" :options="LANGUAGES" />
      <OptionPicks v-model="colorScheme" label="配色方案" :options="COLORS" :columns="2" />
      <OptionPicks v-model="num" label="生成数量" :options="[1, 6, 7, 8, 9, 10].map((value) => ({ label: String(value), value }))" />
      <div class="zzb_form_submit">
        <button type="submit" class="zzb_form_submit_btn" :disabled="submitting">{{ submitting ? '提交中' : '开始生成' }}</button>
        <p class="zzb_form_submit_notice">飞影AI生成内容均由人工智能模型生成，不代表平台立场</p>
      </div>
    </form>
    <TaskList :tasks="tasks" :loading="loading" />
  </div>
</template>
