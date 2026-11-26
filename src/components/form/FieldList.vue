<script setup>
defineProps({
  fields: { type: Array, required: true },
  form: { type: Object, required: true },
  invalidKeys: { type: Array, default: () => [] },
  variant: { type: String, default: 'studio' },
})

function optionValue(option) {
  return option && typeof option === 'object' ? option.value : option
}

function optionLabel(option) {
  return option && typeof option === 'object' ? option.label : option
}
</script>

<template>
  <component
    :is="variant === 'filter' ? 'label' : 'div'"
    v-for="field in fields"
    :key="field.key"
    class="field"
    :class="{ invalid: invalidKeys.includes(field.key) }"
  >
    <span class="field-label" :id="`label-${field.key}`">
      <i v-if="field.required" aria-hidden="true">*</i>
      {{ field.label }}
    </span>
    <textarea
      v-if="field.type === 'textarea'"
      :id="`field-${field.key}`"
      v-model="form[field.key]"
      rows="4"
      :aria-labelledby="`label-${field.key}`"
      :aria-invalid="invalidKeys.includes(field.key)"
      :aria-required="field.required || undefined"
    />
    <div v-else-if="field.type === 'select'" class="choices" role="group" :aria-labelledby="`label-${field.key}`">
      <button
        v-for="option in field.options"
        :key="optionValue(option)"
        type="button"
        class="choice"
        :class="{ active: form[field.key] === optionValue(option) }"
        :aria-pressed="form[field.key] === optionValue(option)"
        @click="form[field.key] = optionValue(option)"
      >
        {{ optionLabel(option) }}
      </button>
    </div>
    <input
      v-else
      :id="`field-${field.key}`"
      v-model="form[field.key]"
      type="text"
      :placeholder="field.placeholder || ''"
      :aria-labelledby="`label-${field.key}`"
      :aria-invalid="invalidKeys.includes(field.key)"
      :aria-required="field.required || undefined"
    />
  </component>
</template>
