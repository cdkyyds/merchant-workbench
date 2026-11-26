<script setup>
import { ref } from 'vue'
import { message } from 'ant-design-vue'
import { useXfShop } from '@/composables/useXfShop.js'
import { loadTemplates, mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const templateId = ref()
const templates = ref([])
const files = ref([])
const loading = ref(false)
const errorText = ref('')
const notice = ref('')

async function onFiles(event) {
  const picked = [...(event.target.files || [])]
  event.target.value = ''
  const next = []
  for (const file of picked.slice(0, 10)) {
    const text = file.size < 2 * 1024 * 1024 && /\.(txt|csv|json|xls|xlsx)$/i.test(file.name)
      ? await file.text().catch(() => '')
      : ''
    next.push({
      name: file.name,
      size: file.size,
      time: new Date().toLocaleString(),
      links: text.match(/https?:\/\/[^\s"'<>]+/g) || [],
    })
  }
  files.value = [...files.value, ...next]
  try {
    await api.ensure()
    if (!templates.value.length) {
      templates.value = await loadTemplates(api)
      templateId.value = templates.value[0]?.id
    }
  } catch (error) {
    errorText.value = error.message
  }
}

async function preview() {
  const links = files.value.flatMap((file) => file.links)
  if (!links.length) {
    message.warning('这些文件里没有读到链接。zip 数据包要在晓风客户端解析。')
    return
  }
  if (!templateId.value) {
    message.warning('请选择铺货模板')
    return
  }
  if (!await ask(`从文件中读到 ${links.length} 条链接，确定开始预览？`, '批量铺货预览')) return
  loading.value = true
  errorText.value = ''
  try {
    const data = await api.post('/productMoveV2/productPreview', { templateId: templateId.value, links, startMove: false })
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
    <div class="xf-row">
      <input type="file" multiple accept=".txt,.csv,.json,.xls,.xlsx,.zip" @change="onFiles" />
      <a-select v-model:value="templateId" style="width: 240px" placeholder="铺货模板">
        <a-select-option v-for="item in templates" :key="item.id" :value="item.id">{{ item.name }}</a-select-option>
      </a-select>
      <a-button type="primary" :loading="loading" @click="preview">批量铺货预览</a-button>
      <a-button danger :disabled="!files.length" @click="files = []">清空</a-button>
    </div>
    <a-table
      :data-source="files"
      :pagination="false"
      row-key="name"
      size="middle"
      :columns="[
        { title: '文件', dataIndex: 'name' },
        { title: '大小', dataIndex: 'size', width: 120 },
        { title: '读到的链接', key: 'links', width: 120 },
        { title: '时间', dataIndex: 'time', width: 180 },
      ]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'links'">{{ record.links.length }}</span>
      </template>
    </a-table>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
</style>
