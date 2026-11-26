<script setup>
import ErrorSummary from '@/components/form/ErrorSummary.vue'
import FieldList from '@/components/form/FieldList.vue'
import ResultView from '@/components/result/ResultView.vue'
import { useFeatureRun } from '@/composables/useFeatureRun.js'
import { useConnectionStore } from '@/store/connection.js'

const props = defineProps({
  feature: { type: Object, required: true },
})

const connection = useConnectionStore()
const {
  form,
  confirmed,
  busy,
  statusText,
  errorText,
  errorBox,
  invalidKeys,
  result,
  run,
} = useFeatureRun(() => props.feature)
</script>

<template>
  <section class="zzb-page">
    <header class="zzb-head">
      <div>
        <h2>{{ feature.title }}</h2>
        <p>{{ feature.note || (feature.ready ? '查询当前登录的小尊宝客户端' : '菜单已放入工作台，页面逻辑还未接入') }}</p>
      </div>
      <p v-if="!connection.zzbOnline" class="warn">请先打开并登录小尊宝</p>
    </header>
    <form class="zzb-bar" @submit.prevent="run">
      <ErrorSummary ref="errorBox" :message="errorText" />
      <div class="filters">
        <FieldList :fields="feature.fields" :form="form" :invalid-keys="invalidKeys" variant="filter" />
        <label v-if="feature.write" class="check" :class="{ invalid: invalidKeys.includes('confirmed') }">
          <input v-model="confirmed" type="checkbox" />
          <span>确认执行，这一步会改动店铺或素材</span>
        </label>
        <button type="submit" class="submit" :disabled="busy">
          {{ busy ? '查询中' : (feature.write ? '确认执行' : '查询') }}
        </button>
      </div>
    </form>
    <p v-if="statusText" class="status" role="status">{{ statusText }}</p>
    <ResultView :result="result" empty="查询结果会显示在这里" />
  </section>
</template>
