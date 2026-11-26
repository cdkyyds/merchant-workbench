<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { xfPage } from '@/api/xf.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { loadTemplates, mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const code = ref('')
const source = ref(null)
const rows = ref([])
const selected = ref([])
const shopIds = ref([])
const templateId = ref()
const templates = ref([])
const tasks = ref([])
const loading = ref(false)
const errorText = ref('')
const notice = ref('')
const mine = computed(() => api.current.value?.authorize_code || '')

async function lookup() {
  if (!code.value.trim()) return
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    const data = await api.get('/authInfoByAuthorizeCode', { authorizeCode: code.value.trim() })
    if (data?.success === false) throw new Error(data.msg || '没有找到这个授权码')
    source.value = data.result || {}
    templates.value = await loadTemplates(api)
    templateId.value = templates.value[0]?.id
    await loadGoods()
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function loadGoods() {
  const data = await api.get('/marketProduct/copyProductList', { page: 1, size: 20, authorizeCode: code.value.trim() })
  const page = xfPage(data)
  if (data?.success === false) throw new Error(data.msg || '商品列表没有返回')
  rows.value = page.rows
}

async function loadTasks() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    tasks.value = mustOk(await api.get('/copyTask/v2/list', { page: 1, size: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function copyNow() {
  if (!selected.value.length || !shopIds.value.length || !templateId.value) {
    message.warning('请勾选商品、目标店铺和模板')
    return
  }
  if (!await ask(`确定把 ${selected.value.length} 个商品复制到 ${shopIds.value.length} 家店铺？`, '立即复制')) return
  const shopTemp = {}
  shopIds.value.forEach((id) => { shopTemp[id] = templateId.value })
  loading.value = true
  try {
    const data = await api.post('/copyTask/v2/addMultiShopTask', {
      productIds: selected.value.join(','),
      copyType: 1,
      templateId: templateId.value,
      authorizeCode: code.value.trim(),
      shopIds: shopIds.value.join(','),
      shopTemp: JSON.stringify(shopTemp),
    })
    notice.value = mustOk(data).msg || '复制任务已提交'
    await loadTasks()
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
      <span>本店授权码 {{ mine || '—' }}</span>
      <a-input v-model:value="code" placeholder="输入其他店铺授权码" style="width: 240px" />
      <a-button type="primary" :loading="loading" @click="lookup">确认授权</a-button>
      <a-button @click="loadTasks">任务列表</a-button>
    </div>
    <div v-if="source" class="xf-row">
      <span>来源：{{ source.shop_name || source.ShopName || '已授权店铺' }}</span>
      <a-select v-model:value="shopIds" mode="multiple" style="min-width: 240px" placeholder="复制到这些店铺">
        <a-select-option v-for="item in api.shops.value" :key="item.shop_id || item.id" :value="String(item.shop_id || item.id)">{{ item.shop_name }}</a-select-option>
      </a-select>
      <a-select v-model:value="templateId" style="width: 200px" placeholder="模板">
        <a-select-option v-for="item in templates" :key="item.id" :value="item.id">{{ item.name }}</a-select-option>
      </a-select>
      <a-button type="primary" :loading="loading" @click="copyNow">立即复制</a-button>
    </div>
    <a-table
      v-if="rows.length"
      :data-source="rows"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.ItemId || row.id"
      :row-selection="{ selectedRowKeys: selected, onChange: (keys) => selected = keys }"
      :columns="[{ title: '商品', dataIndex: 'Title' }, { title: '商品ID', dataIndex: 'ItemId', width: 160 }]"
    />
    <a-table
      v-if="tasks.length"
      :data-source="tasks"
      :pagination="false"
      size="middle"
      row-key="TaskNo"
      :columns="[
        { title: '任务', dataIndex: 'TaskName' },
        { title: '成功', dataIndex: 'SuccessNum', width: 80 },
        { title: '失败', dataIndex: 'FailNum', width: 80 },
        { title: '状态', dataIndex: 'Status', width: 80 },
      ]"
    />
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
</style>
