<template>
  <div ref="box" class="zzbSearchMoreBox">
    <a-input :placeholder="inputPlaceholder" :style="inputStyle" :value="searchShowStr" :disabled="loading" readonly @click="openMore">
      <template #suffix>
        <a-popover v-model:open="open" :title="null" trigger="click" placement="bottomRight" overlay-class-name="zzbSearchMorePop" :overlay-style="{ width: `${textAreaWidth}px` }" :get-popup-container="getPopupContainer">
          <template #content>
            <a-textarea class="SearchMoreIdPopTextarea" style="width: 100%" :placeholder="textInputPlaceholder" :auto-size="{ minRows: textAreaRows, maxRows: textAreaRows }" :value="searchStr" @update:value="onText" />
            <a-row type="flex" justify="space-between" style="margin-top: 8px">
              <div />
              <a-space>
                <a-button size="small" @click="open = false">取消</a-button>
                <a-button size="small" type="primary" :disabled="loading" @click="confirm">确定</a-button>
              </a-space>
            </a-row>
          </template>
          <MoreOutlined style="padding-right: 4px" @click="openMore" />
        </a-popover>
      </template>
    </a-input>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { MoreOutlined } from '@ant-design/icons-vue'

defineProps({
  inputPlaceholder: { type: String, default: '请输入商品标题或商品ID' },
  textInputPlaceholder: { type: String, default: '一行一个商品标题或商品ID' },
  textAreaWidth: { type: Number, default: 296 },
  textAreaRows: { type: Number, default: 10 },
  inputStyle: { type: String, default: 'width: 240px; padding: 4px 0 4px 11px' },
  loading: { type: Boolean, default: false },
})

const emit = defineEmits(['changeSearchStr'])
const box = ref(null)
const open = ref(false)
const searchStr = ref('')
const searchShowStr = ref('')
let timer = 0

function isChinese(text) {
  return /[\u4e00-\u9fff]/.test(text)
}

function normalize(raw) {
  const lines = String(raw || '').trim().split('\n').map((line) => line.trim()).filter(Boolean)
  const next = []
  lines.forEach((line) => {
    const word = isChinese(line) ? line : (line.match(/\d{1,50}/)?.[0] || line)
    if (word && !next.includes(word)) next.push(word)
  })
  return { searchStr: next.join('\n'), searchShowStr: next.join(',') }
}

function onText(value) {
  searchStr.value = value
}

function confirm() {
  const next = normalize(searchStr.value)
  searchStr.value = next.searchStr
  searchShowStr.value = next.searchShowStr
  open.value = false
}

function openMore() {
  open.value = !open.value
}

function getPopupContainer() {
  return box.value
}

function emitSearch(value) {
  clearTimeout(timer)
  timer = setTimeout(() => emit('changeSearchStr', value), 400)
}

watch(searchShowStr, emitSearch)

defineExpose({
  getEmpty() {
    searchShowStr.value = ''
    searchStr.value = ''
  },
})
</script>

<style scoped>
.zzbSearchMoreBox { width: 100%; }
</style>
