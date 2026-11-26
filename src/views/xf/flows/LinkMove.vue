<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { xfPublic } from '@/api/xf.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { loadTemplates, mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const links = ref('')
const templateId = ref()
const templates = ref([])
const agreed = ref(false)
const loading = ref(false)
const errorText = ref('')
const notice = ref('')

onMounted(async () => {
  try {
    await api.ensure()
    templates.value = await loadTemplates(api)
    const current = templates.value.find((item) => item.is_default) || templates.value[0]
    templateId.value = current?.id
  } catch (error) {
    errorText.value = error.message
  }
})

async function preview() {
  const list = links.value.split(/\s+/).map((item) => item.trim()).filter((item) => /^https?:\/\//.test(item))
  if (!list.length) {
    message.warning('请粘贴以 http 开头的商品链接，一行一个')
    return
  }
  if (!templateId.value) {
    message.warning('请选择铺货模板')
    return
  }
  if (!agreed.value) {
    message.warning('请先确认铺货承诺')
    return
  }
  if (!await ask(`将预览 ${list.length} 条链接。每次铺货需要消耗算力。确定开始？`, '开始铺货预览')) return
  loading.value = true
  errorText.value = ''
  notice.value = ''
  try {
    const data = await api.post('/productMoveV2/productPreview', {
      templateId: templateId.value,
      links: list,
      startMove: false,
    })
    const page = mustOk(data)
    const result = xfPublic(page.result)
    notice.value = page.msg || '预览请求已提交'
    if (result && typeof result === 'object') notice.value += result.id ? `，记录 ${result.id}` : ''
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="xf-card">
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <a-alert v-if="notice" type="success" show-icon :message="notice" />
    <label class="xf-label">商品链接</label>
    <a-textarea v-model:value="links" :rows="8" placeholder="一行一个商品链接" />
    <div class="xf-row">
      <label>铺货模板</label>
      <a-select v-model:value="templateId" style="width: 260px" placeholder="选择模板">
        <a-select-option v-for="item in templates" :key="item.id" :value="item.id">{{ item.name }}</a-select-option>
      </a-select>
      <a-checkbox v-model:checked="agreed">我已知晓每次铺货消耗 1 个算力</a-checkbox>
      <a-button type="primary" :loading="loading" @click="preview">开始铺货预览</a-button>
    </div>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-label { color: #1d2129; font-weight: 600; }
.xf-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
</style>
