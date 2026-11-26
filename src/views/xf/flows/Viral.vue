<script setup>
import { ref } from 'vue'
import { message } from 'ant-design-vue'
import { xfPublic } from '@/api/xf.js'
import { useXfShop } from '@/composables/useXfShop.js'
import { mustOk, queryProducts } from '../catalog.js'
import { ask } from '../confirm.js'

const props = defineProps({
  feature: { type: Object, required: true },
})
const api = useXfShop()
const keyword = ref('')
const goods = ref([])
const picked = ref('')
const cards = ref([])
const loading = ref(false)
const errorText = ref('')

async function search() {
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    goods.value = (await queryProducts(api, { title: keyword.value, status: '1' }, 1, 20)).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function queryRank() {
  if (!picked.value) {
    message.warning('请先选择商品')
    return
  }
  loading.value = true
  errorText.value = ''
  try {
    const data = await api.post('/productRecommendation/query', {
      productIds: picked.value,
      contentType: props.feature.contentType,
      sortBy: 'gmv_desc',
    })
    const result = xfPublic(mustOk(data).result) || {}
    const products = result.Products || result.products || []
    cards.value = products.flatMap((item) => item.Recommendations || item.recommendations || [])
    if (!cards.value.length && Array.isArray(result)) cards.value = result
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function analyze(card) {
  const cost = props.feature.contentType === 'video' ? '10' : '5'
  const name = props.feature.contentType === 'video' ? '视频' : '图文'
  if (!await ask(`创建${name}分析任务会按次消耗 ${cost} 算力。确定继续？`, '确认消耗')) return
  const path = props.feature.contentType === 'video'
    ? '/productRecommendation/task/createAnalysis'
    : '/productRecommendation/task/createImageAnalysis'
  try {
    const data = await api.post(path, {
      productId: picked.value,
      itemId: card.ItemId || card.itemId || '',
      originItemId: card.ItemId || card.itemId || '',
      originVideoId: card.VideoId || card.videoId || '',
    })
    if (data?.success === false) throw new Error(data.msg || '创建失败')
    message.success(data?.msg || '分析任务已创建，可在作品列表查看')
  } catch (error) {
    message.error(error.message)
  }
}
</script>

<template>
  <div class="xf-card">
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <div class="xf-row">
      <a-input v-model:value="keyword" placeholder="商品名称" style="width: 220px" @press-enter="search" />
      <a-button type="primary" :loading="loading" @click="search">选择商品</a-button>
      <a-select v-model:value="picked" style="width: 320px" placeholder="选一个本店商品">
        <a-select-option v-for="item in goods" :key="item.ItemId" :value="item.ItemId">{{ item.Title }}</a-select-option>
      </a-select>
      <a-button :loading="loading" @click="queryRank">查看竞品</a-button>
    </div>
    <div v-if="!cards.length" class="empty">先搜索并选择商品，再查看竞品{{ feature.contentType === 'video' ? '视频' : '图文' }}。</div>
    <div v-else class="cards">
      <article v-for="(card, index) in cards" :key="card.ItemId || index">
        <img v-if="card.CoverUrl || card.MainImage" :src="card.CoverUrl || card.MainImage" alt="" />
        <h4>{{ card.ProductName || card.Title || '竞品' }}</h4>
        <p>成交额 {{ card.GmvRange || '—' }} · 订单 {{ card.OrderCountRange || '—' }}</p>
        <a-button size="small" type="primary" @click="analyze(card)">分析</a-button>
      </article>
    </div>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.xf-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.empty { color: #86909c; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
article { border: 1px solid #f0f0f0; border-radius: 8px; padding: 10px; }
img { width: 100%; height: 120px; object-fit: cover; border-radius: 4px; background: #f2f3f5; }
h4 { margin: 8px 0 4px; font-size: 13px; color: #1d2129; }
p { margin: 0 0 8px; color: #86909c; font-size: 12px; }
</style>
