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
const TYPES = [
  [1, '白底图'], [2, '引流主图'], [3, '细节展示'], [4, '核心卖点'], [5, '场景带入'],
  [6, '角度展示'], [7, '商品特效'], [8, '竞品对比'], [9, '结构特写'],
].map(([value, label]) => ({ value: String(value), label }))
const connection = useConnectionStore()
const { tasks, loading, pushTask } = useFyTasks(() => 70)
const media = ref([])
const productName = ref('')
const requirement = ref('')
const ratio = ref('1:1')
const structure = ref('smart')
const picked = ref([])
const writing = ref(false)
const submitting = ref(false)
const errorText = ref('')
const errorBox = ref(null)

function report(message) {
  errorText.value = message
  errorBox.value?.focus()
}

function toggleType(value) {
  picked.value = picked.value.includes(value)
    ? picked.value.filter((item) => item !== value)
    : [...picked.value, value]
}

async function writePoints() {
  const image = media.value.find((item) => item.url)?.url
  if (!image) return report('请先上传商品图片')
  if (!(await connection.ensureFyToken())) return report('请先打开并登录飞影，工作台会自动读取 ApiKey')
  writing.value = true
  try {
    const data = await helpWrite(connection.fyToken.trim(), image)
    const point = data.result || data.Result || {}
    if (point.ProductName && !productName.value) productName.value = point.ProductName
    const lines = []
    ;(point.SellingPoints || []).forEach((item, index) => lines.push(`${index + 1}. ${item}`))
    if (lines.length) requirement.value = lines.join('\n')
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
  if (structure.value === 'custom' && !picked.value.length) return report('请选择套图类型')
  if (!(await connection.ensureFyToken())) return report('请先打开并登录飞影，工作台会自动读取 ApiKey')
  submitting.value = true
  try {
    const created = await createTask('/productAi/productSuiteGenerate', {
      imgUrl: urls.slice(0, 3).join(','),
      productName: productName.value.trim(),
      ratio: ratio.value,
      mode: 1,
      suiteTypes: structure.value === 'custom' ? picked.value.join(',') : '',
      imageCount: 1,
      userInputRequirement: requirement.value.trim(),
    }, connection.fyToken.trim())
    if (!created.ok) return report(created.message)
    pushTask({ taskNo: created.taskNo, title: '商品套图', token: connection.fyToken.trim() })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="fy-page">
    <form class="fy-panel" @submit.prevent="submit">
      <h2 class="fy-title">商品套图</h2>
      <ErrorSummary ref="errorBox" :message="errorText" />
      <div class="zzb_form_input">
        <div class="zzb_form_input_label_row"><span class="zzb_form_input_required">*</span><span>商品名称</span></div>
        <input v-model="productName" class="zzb_form_input_field" type="text" placeholder="请输入商品名称" :disabled="writing" />
      </div>
      <MediaUpload
        v-model="media"
        label="商品图片（最多三张）"
        format-hint="图片格式：jpeg、jpg、png、bmp、webp"
        size-hint="文件大小：单个文件不超过10MB"
        :accept="IMAGE"
        :max-count="3"
        :max-m-b="10"
        :token="connection.fyToken"
      />
      <OptionPicks v-model="ratio" label="图片尺寸" :options="[{ label: '1:1', value: '1:1' }, { label: '3:4', value: '3:4' }]" :columns="2" />
      <div class="zzb_form_textarea_group">
        <span class="zzb_form_textarea_group_label" id="suite-points">商品卖点&要求</span>
        <button type="button" class="text-btn" :disabled="writing" @click="writePoints">{{ writing ? '帮写中' : '帮写卖点' }}</button>
        <div class="zzb_form_textarea_group_box">
          <textarea v-model="requirement" class="zzb_form_textarea_group_field" aria-labelledby="suite-points" placeholder="1.核心卖点&#10;2.适用人群&#10;3.期望场景" />
        </div>
      </div>
      <OptionPicks v-model="structure" label="套图结构" :options="[{ label: '智能匹配', value: 'smart' }, { label: '自定义', value: 'custom' }]" :columns="2" />
      <div v-if="structure === 'custom'" class="zzb_form_radio_btns_grid" style="grid-template-columns: repeat(3, minmax(0, 1fr)); width: 320px; margin-bottom: 16px;">
        <button
          v-for="item in TYPES"
          :key="item.value"
          type="button"
          class="zzb_form_radio_btns_item"
          :class="{ zzb_form_radio_btns_item_active: picked.includes(item.value) }"
          :aria-pressed="picked.includes(item.value)"
          @click="toggleType(item.value)"
        >
          {{ item.label }}
        </button>
      </div>
      <div class="zzb_form_submit">
        <button type="submit" class="zzb_form_submit_btn" :disabled="submitting">{{ submitting ? '提交中' : '开始生成' }}</button>
        <p class="zzb_form_submit_notice">飞影AI生成内容均由人工智能模型生成，不代表平台立场</p>
      </div>
    </form>
    <TaskList :tasks="tasks" :loading="loading" />
  </div>
</template>
