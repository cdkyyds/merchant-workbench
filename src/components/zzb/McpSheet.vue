<script setup>
import zhCN from 'ant-design-vue/es/locale/zh_CN'

defineProps({
  columns: { type: Array, default: () => [] },
  rows: { type: Array, default: () => [] },
  loading: Boolean,
  errorText: { type: String, default: '' },
  notice: { type: String, default: '' },
})

function isImg(value) {
  return typeof value === 'string' && /^https?:\/\//.test(value)
}

function text(value) {
  if (value == null || value === '') return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}
</script>

<template>
  <a-config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#3244df', borderRadius: 4 } }">
    <div class="dyShopConcent">
      <div class="zzbSearFormBox searchLineForm">
        <slot />
      </div>
      <div class="centerConcent">
        <slot name="ai" />
        <p v-if="errorText" class="warn" role="alert">{{ errorText }}</p>
        <p v-if="notice" class="ok-line">{{ notice }}</p>
        <a-table
          class="shopTable"
          :columns="columns"
          :data-source="rows"
          :loading="loading"
          :pagination="false"
          :row-key="(_, index) => index"
          size="middle"
          :scroll="{ x: 'max-content' }"
        >
          <template #bodyCell="{ column, record }">
            <slot name="cell" :column="column" :record="record">
            <template v-if="Array.isArray(record[column.dataIndex])">
              <img v-for="url in record[column.dataIndex].filter(isImg)" :key="url" :src="url" class="thumb" alt="" />
              <span v-if="!record[column.dataIndex].some(isImg)">{{ record[column.dataIndex].join('；') || '—' }}</span>
            </template>
            <img v-else-if="isImg(record[column.dataIndex])" :src="record[column.dataIndex]" class="thumb" alt="" />
            <span v-else>{{ text(record[column.dataIndex]) }}</span>
            </slot>
          </template>
        </a-table>
        <slot name="extra" />
      </div>
    </div>
  </a-config-provider>
</template>

<style scoped>
.dyShopConcent { width: 100%; }
.searchLineForm { border-radius: 4px; padding: 16px 16px 6px; background: rgba(244, 244, 244, 0.5); }
.centerConcent { background: #fff; border-radius: 4px; padding: 16px; }
.shopTable { margin-top: 8px; }
.thumb { width: 52px; height: 52px; object-fit: cover; margin-right: 8px; border-radius: 4px; }
.warn { color: #ff2a00; }
.ok-line { color: #86909c; }
.dyShopConcent :deep(.ant-input),
.dyShopConcent :deep(.ant-input-number-input),
.dyShopConcent :deep(textarea.ant-input) {
  width: 100%;
  border: none;
  background: transparent;
  padding: 4px 11px;
}
</style>
