<script setup>
import { ref } from 'vue'
import McpSheet from '@/components/zzb/McpSheet.vue'
import ZzbSearchMore from '@/components/zzb/ZzbSearchMore.vue'
import { useZzbCall } from '@/composables/useZzbCall.js'

const columns = [
  { title: '千川账号', dataIndex: 'qcShopName', key: 'qcShopName' },
  { title: '所属店铺', dataIndex: 'shopName', key: 'shopName' },
  { title: '店铺ID', dataIndex: 'shopId', key: 'shopId' },
  { title: '千川ID', dataIndex: 'aavid', key: 'aavid' },
  { title: '登录状态', dataIndex: 'statusTitle', key: 'statusTitle' },
  { title: '功能包', dataIndex: 'featurePackStatus', key: 'featurePackStatus' },
  { title: '到期时间', dataIndex: 'expiresTime', key: 'expiresTime' },
]
const statusOptions = [
  { label: '已登录', value: 1 },
  { label: '未登录', value: -1 },
]

const { loading, errorText, call } = useZzbCall()
const keyword = ref('')
const status = ref()
const rows = ref([])
const notice = ref('')

async function search() {
  const args = {}
  if (keyword.value.trim()) args.keyword = keyword.value.trim()
  if (status.value === 1 || status.value === -1) args.status = status.value
  const result = await call('list_qc_shop_login_status', args)
  rows.value = result?.data?.list || []
  notice.value = result ? `共 ${result.data?.total ?? 0} 个，已登录 ${result.data?.loggedInCount ?? 0}，未登录 ${result.data?.loggedOutCount ?? 0}` : ''
}

function reset() {
  keyword.value = ''
  status.value = undefined
}
</script>

<template>
  <McpSheet :columns="columns" :rows="rows" :loading="loading" :error-text="errorText" :notice="notice">
    <div class="pageHead"><span class="pageTitle">账号管理</span></div>
    <a-form layout="inline" :colon="false">
      <a-form-item class="formItem" label="千川信息">
        <ZzbSearchMore input-placeholder="请输入千川帐号名/千川ID" text-input-placeholder="一行一个千川帐号名/千川ID" @change-search-str="keyword = $event" />
      </a-form-item>
      <a-form-item class="formItem" label="登录状态">
        <a-select v-model:value="status" placeholder="请选择登录状态" style="width: 180px" allow-clear :options="statusOptions" />
      </a-form-item>
      <a-form-item>
        <a-space>
          <a-button type="primary" :disabled="loading" @click="search">搜索</a-button>
          <a-button :disabled="loading" @click="reset">重置</a-button>
        </a-space>
      </a-form-item>
    </a-form>
  </McpSheet>
</template>

<style scoped>
.pageHead { margin-bottom: 12px; }
.pageTitle { font-size: 16px; font-weight: 600; }
.formItem { margin-bottom: 10px; }
</style>
