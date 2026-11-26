<script setup>
import { ref } from 'vue'
import { useXfShop } from '@/composables/useXfShop.js'
import { mustOk } from '../catalog.js'

const api = useXfShop()
const tab = ref('goods')
const keyword = ref('')
const rows = ref([])
const loading = ref(false)
const errorText = ref('')

async function loadGoods() {
  tab.value = 'goods'
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    rows.value = mustOk(await api.get('/shortVideo/getListRelatableProduct', {
      page: 1,
      pageSize: 20,
      productName: keyword.value,
    })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}

async function loadVideos() {
  tab.value = 'video'
  loading.value = true
  errorText.value = ''
  try {
    await api.ensure()
    rows.value = mustOk(await api.get('/shortVideo/getContributedVideoList', { page: 1, size: 20 })).rows
  } catch (error) {
    errorText.value = error.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="xf-card">
    <div class="tabs">
      <button type="button" :class="{ on: tab === 'goods' }" @click="loadGoods">可关联商品</button>
      <button type="button" :class="{ on: tab === 'video' }" @click="loadVideos">短视频列表</button>
    </div>
    <a-alert v-if="errorText" type="error" show-icon :message="errorText" />
    <div v-if="tab === 'goods'" class="row">
      <a-input v-model:value="keyword" placeholder="商品标题" style="width: 220px" @press-enter="loadGoods" />
      <a-button type="primary" :loading="loading" @click="loadGoods">搜索</a-button>
    </div>
    <p class="tip">发布短视频和一键生成主图视频在源页面还要走抖店插件上传。这里先列出可关联商品和已发布视频。</p>
    <a-table
      :data-source="rows"
      :loading="loading"
      :pagination="false"
      size="middle"
      :row-key="(row) => row.ItemId || row.ProductId || row.id"
      :columns="tab === 'goods'
        ? [{ title: '商品', dataIndex: 'Name' }, { title: '商品ID', dataIndex: 'ProductId', width: 180 }, { title: '价格', key: 'price', width: 100 }, { title: '库存', dataIndex: 'StockNum', width: 90 }]
        : [{ title: '视频', dataIndex: 'ItemId' }, { title: '播放', dataIndex: 'PlayCount', width: 90 }, { title: '状态', dataIndex: 'Status', width: 90 }]"
    >
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'price'">{{ Number.isFinite(Number(record.MarketPrice)) ? (Number(record.MarketPrice) / 100).toFixed(2) : '' }}</span>
      </template>
    </a-table>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 8px 16px 16px; display: flex; flex-direction: column; gap: 12px; }
.tabs { display: flex; gap: 16px; border-bottom: 1px solid #f0f0f0; }
.tabs button { border: 0; background: transparent; height: 40px; cursor: pointer; }
.tabs button.on { color: #0068ff; box-shadow: inset 0 -2px 0 #0068ff; }
.row { display: flex; gap: 8px; }
.tip { margin: 0; color: #86909c; font-size: 12px; }
</style>
