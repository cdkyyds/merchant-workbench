<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import DyShopManage from '@/views/zzb/dy/shops/panel.vue'
import DyOrders from '@/views/zzb/dy/orders/panel.vue'
import DyViolations from '@/views/zzb/dy/violations/panel.vue'
import DyFund from '@/views/zzb/dy/fund/panel.vue'
import QcAccount from '@/views/zzb/qc/account/panel.vue'
import QcPlans from '@/views/zzb/qc/plans/panel.vue'
import QcData from '@/views/zzb/qc/data/panel.vue'
import MemberInfo from '@/views/zzb/member/info/panel.vue'
import MemberPower from '@/views/zzb/member/power/panel.vue'
import MemberLogs from '@/views/zzb/member/logs/panel.vue'
import MemberCardKey from '@/views/zzb/member/card-key/panel.vue'
import PddPage from '@/views/zzb/pdd/panel.vue'
import PddShopManage from '@/views/zzb/pdd/shops/panel.vue'
import PddAssets from '@/views/zzb/pdd/assets/panel.vue'
import PddStats from '@/views/zzb/pdd/stats/panel.vue'
import PddSale from '@/views/zzb/pdd/sale/panel.vue'
import PddDelete from '@/views/zzb/pdd/delete/panel.vue'
import PddTitle from '@/views/zzb/pdd/title/panel.vue'
import PddPrice from '@/views/zzb/pdd/price/panel.vue'
import PddLimit from '@/views/zzb/pdd/limit/panel.vue'
import PddImage from '@/views/zzb/pdd/image/panel.vue'
import PddLabel from '@/views/zzb/pdd/label/panel.vue'
import PddClear from '@/views/zzb/pdd/clear/panel.vue'
import PddCarReport from '@/views/zzb/pdd/car/report/panel.vue'
import PddCarFlow from '@/views/zzb/pdd/car/flow/panel.vue'
import PddCarProfit from '@/views/zzb/pdd/car/profit/panel.vue'
import { pddPages } from '@/views/zzb/pdd/pages.js'

const pages = new Set([
  'dy-shops', 'dy-orders', 'dy-violations', 'dy-fund',
  'qc-account', 'qc-plans', 'qc-data', 'qc-overall-plans', 'qc-overall-data',
  'member-info', 'member-power', 'member-credit-logs', 'member-power-logs', 'member-card-key',
  ...pddPages.map((item) => item.id),
])

const route = useRoute()
const feature = computed(() => (typeof route.query.feature === 'string' ? route.query.feature : ''))
const page = computed(() => {
  if (pages.has(feature.value)) return feature.value
  if (route.params.platform === 'qc') return 'qc-account'
  if (route.params.platform === 'member') return 'member-info'
  if (route.params.platform === 'pdd') return 'pdd-shops'
  return 'dy-shops'
})
</script>

<template>
  <section class="zzb-page">
    <DyShopManage v-if="page === 'dy-shops'" />
    <DyOrders v-else-if="page === 'dy-orders'" />
    <DyViolations v-else-if="page === 'dy-violations'" />
    <DyFund v-else-if="page === 'dy-fund'" />
    <QcAccount v-else-if="page === 'qc-account'" />
    <QcPlans v-else-if="page === 'qc-plans'" mode="promotion" />
    <QcData v-else-if="page === 'qc-data'" mode="promotion" />
    <QcPlans v-else-if="page === 'qc-overall-plans'" mode="overall" />
    <QcData v-else-if="page === 'qc-overall-data'" mode="overall" />
    <MemberInfo v-else-if="page === 'member-info'" />
    <MemberPower v-else-if="page === 'member-power'" />
    <MemberLogs v-else-if="page === 'member-credit-logs'" kind="credit" />
    <MemberLogs v-else-if="page === 'member-power-logs'" kind="power" />
    <MemberCardKey v-else-if="page === 'member-card-key'" />
    <PddShopManage v-else-if="page === 'pdd-shops'" />
    <PddAssets v-else-if="page === 'pdd-assets'" />
    <PddStats v-else-if="page === 'pdd-stats'" />
    <PddSale v-else-if="page === 'pdd-sale'" />
    <PddDelete v-else-if="page === 'pdd-delete'" />
    <PddTitle v-else-if="page === 'pdd-title'" />
    <PddPrice v-else-if="page === 'pdd-price'" />
    <PddLimit v-else-if="page === 'pdd-limit'" />
    <PddImage v-else-if="page === 'pdd-image'" />
    <PddLabel v-else-if="page === 'pdd-label'" />
    <PddClear v-else-if="page === 'pdd-clear'" />
    <PddCarReport v-else-if="page === 'car-report'" />
    <PddCarFlow v-else-if="page === 'car-flow'" />
    <PddCarProfit v-else-if="page === 'car-profit'" />
    <PddPage v-else-if="page.startsWith('pdd-') || page.startsWith('video-') || page.startsWith('car-')" :page-id="page" />
  </section>
</template>
