<script setup>
import { computed, onMounted, ref } from 'vue'
import McpSheet from '@/components/zzb/McpSheet.vue'
import AiSummary from '@/components/zzb/AiSummary.vue'
import { useZzbCall } from '@/composables/useZzbCall.js'
import { useAiSummary } from '@/composables/useAiSummary.js'

const fundColumns = [
  { title: '店铺', dataIndex: 'shopName', key: 'shopName' },
  { title: '开户名', dataIndex: '开户名', key: '开户名' },
  { title: '开户银行', dataIndex: '开户银行', key: '开户银行' },
  { title: '手机号', dataIndex: '手机号', key: '手机号' },
  { title: '可提现金额', dataIndex: '可提现金额', key: '可提现金额' },
  { title: '货款总金额', dataIndex: '货款总金额', key: '货款总金额' },
  { title: '应冻结金额', dataIndex: '应冻结金额', key: '应冻结金额' },
  { title: '待结算金额', dataIndex: '待结算金额', key: '待结算金额' },
  { title: '体验保证金余额', dataIndex: '体验保证金余额', key: '体验保证金余额' },
  { title: '应缴体验保证金', dataIndex: '应缴体验保证金', key: '应缴体验保证金' },
  { title: '基础保证金余额', dataIndex: '基础保证金余额', key: '基础保证金余额' },
]
const withdrawColumns = [
  { title: '店铺名称', dataIndex: '店铺名称', key: '店铺名称' },
  { title: '是否可提现', dataIndex: '是否可提现', key: '是否可提现' },
  { title: '余额', dataIndex: '余额', key: '余额' },
  { title: '手机号', dataIndex: '手机号', key: '手机号' },
  { title: '操作', dataIndex: '操作', key: '操作' },
]

const { loading, errorText, call } = useZzbCall()
const { text: aiText, loading: aiLoading, error: aiError, summarize } = useAiSummary()
const shopName = ref('')
const rows = ref([])
const withdrawRows = ref([])
const showWithdraw = ref(false)
const codeShopId = ref('')
const smsCode = ref('')
const amount = ref('')
const sent = ref('')

const notice = computed(() => (showWithdraw.value ? '货款提现。点「提现」后把手机收到的验证码填上再提交。不填金额就是全额。' : ''))

async function search() {
  showWithdraw.value = false
  const args = {}
  if (shopName.value.trim()) args.shopName = shopName.value.trim()
  const result = await call('get_dy_shop_fund_data', args)
  rows.value = result?.data?.list || []
  if (result) {
    summarize({ feature: '抖店资金数据', tool: 'get_dy_shop_fund_data', args, data: result.data })
  }
}

async function openWithdraw() {
  showWithdraw.value = true
  sent.value = ''
  const args = { action: 'list' }
  if (shopName.value.trim()) args.shopName = shopName.value.trim()
  const result = await call('withdraw_dy_shop_fund', args)
  withdrawRows.value = result?.data?.list || []
}

async function sendCode(row) {
  codeShopId.value = row.shopId
  smsCode.value = ''
  amount.value = ''
  const result = await call('withdraw_dy_shop_fund', { action: 'send_code', shopId: row.shopId })
  sent.value = result?.data?.message || ''
}

async function submit() {
  const args = { action: 'submit', shopId: codeShopId.value, smsCode: smsCode.value.trim() }
  if (amount.value !== '') args.amount = Number(amount.value)
  const result = await call('withdraw_dy_shop_fund', args)
  if (result) {
    sent.value = result.data?.message || result.message || '已提交'
    codeShopId.value = ''
  }
}
onMounted(() => search())
</script>

<template>
  <McpSheet :columns="showWithdraw ? withdrawColumns : fundColumns" :rows="showWithdraw ? withdrawRows : rows" :loading="loading" :error-text="errorText" :notice="notice">
    <template #ai>
      <AiSummary :loading="aiLoading" :text="aiText" :error="aiError" />
    </template>
    <div class="pageHead">
      <span class="pageTitle">资金数据</span>
    </div>
    <a-form layout="inline" :colon="false">
      <a-form-item class="formItem" label="店铺名称">
        <a-input v-model:value="shopName" placeholder="请输入店铺名" style="width: 234px" allow-clear />
      </a-form-item>
      <a-form-item>
        <a-space>
          <a-button type="primary" :disabled="loading" @click="search">查询</a-button>
          <a-button :disabled="loading" @click="openWithdraw">货款提现</a-button>
        </a-space>
      </a-form-item>
    </a-form>
    <template #cell="{ column, record }">
      <a-button v-if="column.dataIndex === '操作' && record.canWithdraw" type="link" :disabled="loading" @click="sendCode(record)">提现</a-button>
      <span v-else>{{ record[column.dataIndex] == null || record[column.dataIndex] === '' ? '—' : record[column.dataIndex] }}</span>
    </template>
    <template #extra>
      <div v-if="showWithdraw && codeShopId" class="codeBox">
        <p>{{ sent || '验证码已发送' }}</p>
        <a-space>
          <a-input v-model:value="amount" placeholder="金额，空着为全额" style="width: 160px" />
          <a-input v-model:value="smsCode" placeholder="验证码" style="width: 140px" />
          <a-button type="primary" :disabled="loading || !smsCode.trim()" @click="submit">提交提现</a-button>
        </a-space>
      </div>
    </template>
  </McpSheet>
</template>

<style scoped>
.pageHead { margin-bottom: 12px; }
.pageTitle { font-size: 16px; font-weight: 600; }
.formItem { margin-bottom: 10px; }
.codeBox { margin-top: 12px; }
</style>
