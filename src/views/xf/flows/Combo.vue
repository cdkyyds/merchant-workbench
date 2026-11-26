<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { xfPublic } from '@/api/xf.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { loadTemplates, mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const links = ref('')
const count = ref(2)
const templateId = ref()
const templates = ref([])
const items = ref([])
const loading = ref(false)
const errorText = ref('')
const notice = ref('')

onMounted(async () => {
  try {
    await api.ensure()
    templates.value = await loadTemplates(api)
    templateId.value = templates.value[0]?.id
  } catch (error) {
    errorText.value = error.message
  }
})

async function fetchItems() {
  const list = links.value.split(/\s+/).map((item) => item.trim()).filter(Boolean)
  if (list.length < 2) {
    message.warning('组合铺货至少两条链接')
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const data = await api.post('/productMoveV2/getCommonItemsByLinks', { links: list })
    const page = mustOk(data)
    const result = xfPublic(page.result) || {}
    items.value = result.CommonItems || page.rows || []
    notice.value = page.msg || `已获取 ${items.value.length} 个商品`
    if (result.FailLinks?.length) notice.value += `，失败 ${result.FailLinks.length} 条`
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function preview() {
  if (!items.value.length || !templateId.value) {
    message.warning('请先获取商品并选择模板')
    return
  }
  if (!await ask('确定用当前组合开始铺货预览？', '开始铺货预览')) return
  loading.value = true
  try {
    const data = await api.post('/productMoveV2/productPreviewByItem', {
      templateId: templateId.value,
      contents: JSON.stringify(items.value.slice(0, Number(count.value) || 2)),
      startMove: false,
    })
    notice.value = mustOk(data).msg || '预览请求已提交'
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
    <a-textarea v-model:value="links" :rows="5" placeholder="一行一个 1688 链接或商品 ID" />
    <div class="xf-row">
      <span>组合数量</span>
      <a-input-number v-model:value="count" :min="2" :max="10" />
      <a-button type="primary" :loading="loading" @click="fetchItems">获取商品</a-button>
      <a-select v-model:value="templateId" style="width: 220px" placeholder="铺货模板">
        <a-select-option v-for="item in templates" :key="item.id" :value="item.id">{{ item.name }}</a-select-option>
      </a-select>
      <a-button :loading="loading" @click="preview">开始铺货预览</a-button>
    </div>
    <a-table
      :data-source="items"
      :pagination="false"
      size="middle"
      row-key="ItemId"
      :columns="[
        { title: '商品', dataIndex: 'Title' },
        { title: '商品ID', dataIndex: 'ItemId', width: 160 },
      ]"
    />
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
</style>
