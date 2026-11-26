<template>
  <a-tooltip :placement="placement" :title="`数据更新于${updateTime}`">
    <a-button class="refresh_btn" :class="{ ground_glass: groundGlass }" size="small" :disabled="disabled" @click="emit('click')">
      <template #icon>
        <i class="icon-a-xiaozunbao20shuaxin icon" />
      </template>
      刷新
    </a-button>
  </a-tooltip>
</template>

<script setup>
defineProps({
  placement: { type: String, default: 'top' },
  updateTime: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  groundGlass: { type: Boolean, default: false },
})
const emit = defineEmits(['click'])
</script>

<style scoped>
.refresh_btn {
  width: 56px;
  padding: 0 !important;
  font-size: 12px;
  border-radius: 4px;
}
.refresh_btn .icon {
  font-size: 12px;
  margin-right: 4px;
}
.ground_glass {
  width: auto;
  min-width: 56px;
  height: 28px;
  padding: 0 10px !important;
  background: #fff !important;
  border: 1px solid #dcdcdc !important;
  border-radius: 4px;
  color: #595959 !important;
  box-shadow: none !important;
}
</style>
