<script setup>
import { onMounted } from 'vue'
import { useXfShop } from '@/composables/useXfShop.js'

defineProps({
  title: { type: String, default: '' },
  badge: { type: String, default: '' },
  hint: { type: String, default: '' },
})

const { shops, currentId, tokenState, tokenMessage, ensure, select } = useXfShop()

onMounted(() => {
  ensure().catch(() => {})
})

function shopValue(item) {
  return String(item?.id || item?.shop_id || '')
}
</script>

<template>
  <section class="xf-page">
    <header class="xf-head">
      <div>
        <h2>
          {{ title }}
          <em v-if="badge" class="xf-badge" :class="badge === 'NEW' ? 'is-new' : 'is-hot'">{{ badge }}</em>
        </h2>
        <p v-if="hint">{{ hint }}</p>
      </div>
      <div class="xf-shopbar">
        <span>当前店铺</span>
        <a-select
          v-model:value="currentId"
          style="width: 220px"
          placeholder="选择店铺"
          :disabled="!shops.length"
          @change="select"
        >
          <a-select-option v-for="item in shops" :key="shopValue(item)" :value="shopValue(item)">
            {{ item.shop_name || item.shop_id || item.id }}
          </a-select-option>
        </a-select>
        <a-button @click="ensure(true)">刷新</a-button>
        <span class="xf-token" :class="tokenState">{{ tokenMessage || '正在核对 token' }}</span>
      </div>
    </header>
    <slot />
  </section>
</template>

<style scoped>
.xf-page { min-height: 100%; padding: 16px 20px 28px; background: #f5f7fb; box-sizing: border-box; }
.xf-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-bottom: 14px; }
.xf-head h2 { margin: 0; color: #1d2129; font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.xf-head p { margin: 6px 0 0; color: #86909c; font-size: 12px; line-height: 1.6; max-width: 640px; }
.xf-badge { font-style: normal; font-size: 11px; line-height: 16px; padding: 0 6px; border-radius: 8px; color: #fff; }
.xf-badge.is-hot { background: #f53f3f; }
.xf-badge.is-new { background: #00b42a; }
.xf-shopbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; color: #4e5969; font-size: 12px; }
.xf-token { padding: 2px 8px; border-radius: 10px; background: #f2f3f5; color: #86909c; }
.xf-token.ok { background: #e8ffea; color: #00b42a; }
.xf-token.bad, .xf-token.none { background: #fff7e8; color: #ff7d00; }
</style>
