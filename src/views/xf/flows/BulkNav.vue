<script setup>
import { useRouter } from 'vue-router'

const router = useRouter()
const edits = [
  ['批量上/下架', '1'],
  ['改SKU价格', '3'],
  ['删除商品', '4'],
  ['修改三包', '6'],
  ['修改运费模板', '7'],
  ['修改标题', '8'],
  ['修改库存', '9'],
  ['修改品牌', '10'],
  ['修改短标题', '11'],
  ['修改主图', '12'],
  ['修改属性', '19'],
  ['修改资质', '20'],
  ['修改面料材质', '21'],
]
const checks = [
  ['多店重复铺货检测', 'duplicate'],
  ['多店类目错放检测', 'cate'],
]
const maintain = [
  ['多店素材库清理', 'material'],
  ['多店违规监控', 'violation'],
]

function openEdit(type) {
  router.push({ name: 'xf-feature', params: { feature: 'bulk-edit' }, query: { type } })
}
function openFeature(id) {
  router.push({ name: 'xf-feature', params: { feature: id } })
}
</script>

<template>
  <div class="xf-nav">
    <h3>修改基础信息</h3>
    <div class="xf-grid">
      <button v-for="item in edits" :key="item[1]" type="button" @click="openEdit(item[1])">{{ item[0] }}</button>
    </div>
    <h3>商品检测</h3>
    <div class="xf-grid">
      <button v-for="item in checks" :key="item[1]" type="button" @click="openFeature(item[1])">{{ item[0] }}</button>
    </div>
    <h3>店铺维护</h3>
    <div class="xf-grid">
      <button v-for="item in maintain" :key="item[1]" type="button" @click="openFeature(item[1])">{{ item[0] }}</button>
    </div>
    <p>源页面还有违禁词、低价引流、质量分和回收站。这次只接你圈出的菜单。</p>
  </div>
</template>

<style scoped>
.xf-nav { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 16px 20px 20px; }
h3 { margin: 16px 0 10px; color: #1d2129; font-size: 16px; }
h3::before { content: ''; display: inline-block; width: 4px; height: 14px; margin-right: 8px; border-radius: 2px; background: #0068ff; vertical-align: -1px; }
.xf-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
button { height: 72px; border: 1px solid #f0f0f0; border-radius: 12px; background: #fff; color: #1d2129; font-size: 15px; cursor: pointer; text-align: left; padding: 0 16px; }
button:hover { box-shadow: 0 4px 14px rgba(117, 180, 222, 0.15); }
p { margin: 16px 0 0; color: #86909c; font-size: 12px; }
@media (max-width: 900px) { .xf-grid { grid-template-columns: 1fr 1fr; } }
</style>
