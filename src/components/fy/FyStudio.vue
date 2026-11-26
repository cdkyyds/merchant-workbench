<script setup>
import ErrorSummary from '@/components/form/ErrorSummary.vue'
import FieldList from '@/components/form/FieldList.vue'
import ResultView from '@/components/result/ResultView.vue'
import { useFeatureRun } from '@/composables/useFeatureRun.js'

const props = defineProps({
  feature: { type: Object, required: true },
})

const {
  form,
  busy,
  statusText,
  errorText,
  errorBox,
  invalidKeys,
  result,
  run,
  fillSellingPoints,
} = useFeatureRun(() => props.feature)
</script>

<template>
  <div class="fy-page">
    <form class="fy-panel" @submit.prevent="run">
      <h2 class="fy-title">{{ feature.title }}</h2>
      <ErrorSummary ref="errorBox" :message="errorText" />
      <FieldList :fields="feature.fields" :form="form" :invalid-keys="invalidKeys" />
      <p v-if="statusText" class="status" role="status">{{ statusText }}</p>
      <div class="fy-footer">
        <button v-if="feature.helpWrite" type="button" class="ghost" :disabled="busy" @click="fillSellingPoints">
          帮写卖点
        </button>
        <button type="submit" class="submit" :disabled="busy">
          {{ busy ? '生成中' : '开始生成' }}
        </button>
      </div>
    </form>
    <section class="fy-stage" aria-live="polite">
      <ResultView :result="result" empty="生成结果会显示在这里" />
    </section>
  </div>
</template>
