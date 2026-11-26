<script>
let activeUploadZone = null
</script>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { uploadMedia } from '@/api/fy.js'
import { useConnectionStore } from '@/store/connection.js'

const connection = useConnectionStore()
const props = defineProps({
  label: { type: String, required: true },
  formatHint: { type: String, default: '' },
  sizeHint: { type: String, default: '' },
  accept: { type: String, required: true },
  maxCount: { type: Number, default: 3 },
  maxMB: { type: Number, default: 10 },
  kind: { type: String, default: 'image' },
  token: { type: String, default: '' },
  checkFile: { type: Function, default: null },
})

const items = defineModel({ type: Array, default: () => [] })
const zone = ref(null)
const input = ref(null)
const localError = ref('')
const dragOver = ref(false)

function matches(file) {
  const accept = props.accept.split(',').map((item) => item.trim().toLowerCase())
  const type = (file.type || '').toLowerCase()
  const name = file.name.toLowerCase()
  return accept.some((rule) => {
    if (!rule) return false
    if (rule.startsWith('.')) return name.endsWith(rule)
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1))
    return type === rule
  })
}

async function addFiles(fileList) {
  localError.value = ''
  const files = [...fileList]
  for (const file of files) {
    if (items.value.length >= props.maxCount) {
      localError.value = `最多 ${props.maxCount} 个`
      return
    }
    if (!matches(file)) {
      localError.value = '文件格式不符合要求'
      continue
    }
    if (file.size > props.maxMB * 1024 * 1024) {
      localError.value = `单个文件不能超过 ${props.maxMB}MB`
      continue
    }
    if (props.checkFile) {
      const problem = await props.checkFile(file)
      if (problem) {
        localError.value = problem
        continue
      }
    }
    const preview = URL.createObjectURL(file)
    const id = `${Date.now()}-${file.name}`
    const patch = (partial) => {
      items.value = items.value.map((item) => (item.id === id ? { ...item, ...partial } : item))
    }
    items.value = [...items.value, { id, name: file.name, preview, url: '', uploading: true }]
    const token = props.token.trim() || await connection.ensureFyToken()
    if (!token) {
      patch({ uploading: false })
      localError.value = '请先打开并登录飞影，工作台会自动读取 ApiKey'
      continue
    }
    try {
      patch({ url: await uploadMedia(file, token, props.kind), uploading: false })
    } catch (error) {
      localError.value = error instanceof Error ? error.message : '上传失败'
      items.value = items.value.filter((item) => item.id !== id)
      URL.revokeObjectURL(preview)
    }
  }
}

function remove(id) {
  const row = items.value.find((item) => item.id === id)
  if (row?.preview) URL.revokeObjectURL(row.preview)
  items.value = items.value.filter((item) => item.id !== id)
}

function claimZone() {
  activeUploadZone = zone.value
}

function onPaste(event) {
  if (activeUploadZone !== zone.value) return
  const files = [...(event.clipboardData?.files || [])]
  if (!files.length) return
  const active = document.activeElement
  if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT') && active !== input.value) return
  event.preventDefault()
  addFiles(files)
}

onMounted(() => {
  if (!activeUploadZone) activeUploadZone = zone.value
  window.addEventListener('paste', onPaste)
})
onUnmounted(() => {
  if (activeUploadZone === zone.value) activeUploadZone = null
  window.removeEventListener('paste', onPaste)
  items.value.forEach((item) => item.preview && URL.revokeObjectURL(item.preview))
})
</script>

<template>
  <div class="zzb_form_upload_media_area">
    <p class="zzb_form_upload_media_area_label">
      <span class="zzb_form_upload_media_area_required">*</span>{{ label }}
    </p>
    <button
      v-if="!items.length"
      ref="zone"
      type="button"
      class="zzb_form_upload_media_area_empty"
      :class="{ zzb_form_upload_media_area_empty_drag: dragOver }"
      @mouseenter="claimZone"
      @click="input?.click()"
      @dragover.prevent="dragOver = true"
      @dragleave="dragOver = false"
      @drop.prevent="dragOver = false; addFiles($event.dataTransfer.files)"
    >
      <p class="zzb_form_upload_media_area_empty_action">点击/拖拽/粘贴(Ctrl+V) 上传</p>
      <p v-if="formatHint" class="zzb_form_upload_media_area_empty_hint">{{ formatHint }}</p>
      <p v-if="sizeHint" class="zzb_form_upload_media_area_empty_hint">{{ sizeHint }}</p>
    </button>
    <div
      v-else
      ref="zone"
      class="zzb_form_upload_media_area_panel"
      @mouseenter="claimZone"
      @dragover.prevent
      @drop.prevent="addFiles($event.dataTransfer.files)"
    >
      <div class="zzb_form_upload_media_area_grid">
        <div v-for="item in items" :key="item.id" class="zzb_form_upload_media_area_cell">
          <img v-if="kind === 'image'" :src="item.preview" alt="" />
          <span v-else>{{ item.name }}</span>
          <button type="button" class="zzb_form_upload_media_area_del" @click="remove(item.id)">×</button>
        </div>
        <button v-if="items.length < maxCount" type="button" class="zzb_form_upload_media_area_add" @click="input?.click()">上传</button>
      </div>
    </div>
    <input ref="input" class="zzb_form_upload_media_area_hidden_input" type="file" :accept="accept" multiple @change="addFiles($event.target.files); $event.target.value = ''" />
    <p v-if="localError" class="zzb_form_upload_media_area_empty_hint">{{ localError }}</p>
  </div>
</template>
