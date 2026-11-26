<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useXfShop } from '@/composables/useXfShop.js'
import { loadTemplates, mustOk } from '../catalog.js'
import { ask } from '../confirm.js'

const api = useXfShop()
const links = ref('')
const templateId = ref()
const templates = ref([])
const shopIds = ref([])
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

async function submit() {
  const list = links.value.split(/\s+/).map((item) => item.trim()).filter((item) => /^https?:\/\//.test(item))
  if (!list.length || !shopIds.value.length || !templateId.value) {
    message.warning('请填写链接、模板，并至少选择一个店铺')
    return
  }
  const shops = api.shops.value.filter((item) => shopIds.value.includes(String(item.shop_id || item.id)))
  if (!await ask(`确认铺货：${list.length} 条链接，${shops.length} 家店铺。`, '确认铺货')) return
  const shopTemp = {}
  shops.forEach((item) => { shopTemp[item.shop_id || item.id] = templateId.value })
  loading.value = true
  errorText.value = ''
  try {
    const data = await api.post('/copyTask/v2/addMultiShopTaskByGroup', {
      copyType: 0,
      distributeType: 1,
      sourceType: 1,
      links: list.join('\n'),
      shopIds: shops.map((item) => item.shop_id || item.id).join(','),
      templateId: templateId.value,
      shopTemp: JSON.stringify(shopTemp),
    }, shops[0]?.token)
    notice.value = mustOk(data).msg || '任务已提交'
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
    <a-textarea v-model:value="links" :rows="6" placeholder="一行一个 1688 或商品链接" />
    <div class="xf-row">
      <a-select v-model:value="templateId" style="width: 240px" placeholder="搬家配置模板">
        <a-select-option v-for="item in templates" :key="item.id" :value="item.id">{{ item.name }}</a-select-option>
      </a-select>
      <a-select v-model:value="shopIds" mode="multiple" style="min-width: 280px" placeholder="选择店铺">
        <a-select-option v-for="item in api.shops.value" :key="item.shop_id || item.id" :value="String(item.shop_id || item.id)">
          {{ item.shop_name }}
        </a-select-option>
      </a-select>
      <a-button type="primary" :loading="loading" @click="submit">确认铺货</a-button>
    </div>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
</style>
