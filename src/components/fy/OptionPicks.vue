<script setup>
const props = defineProps({
  label: { type: String, default: '' },
  required: { type: Boolean, default: false },
  options: { type: Array, required: true },
  columns: { type: Number, default: 0 },
})
const model = defineModel()

function cols() {
  if (props.columns > 0) return props.columns
  return props.options.length <= 2 ? 2 : 3
}
</script>

<template>
  <div class="zzb_form_radio_btns">
    <div v-if="label" class="zzb_form_radio_btns_label_row">
      <span v-if="required" class="zzb_form_radio_btns_required">*</span>
      <span class="zzb_form_radio_btns_label">{{ label }}</span>
    </div>
    <div class="zzb_form_radio_btns_grid" :style="{ gridTemplateColumns: `repeat(${cols()}, minmax(0, 1fr))` }">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        class="zzb_form_radio_btns_item"
        :class="{ zzb_form_radio_btns_item_active: model === option.value }"
        :disabled="option.disabled"
        @click="model = option.value"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>
