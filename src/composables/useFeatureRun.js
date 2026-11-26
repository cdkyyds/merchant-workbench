import { computed, nextTick, reactive, ref, unref, watch } from 'vue'
import { createAndPoll, helpWrite } from '@/api/fy.js'
import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

export function useFeatureRun(getFeature) {
  const connection = useConnectionStore()
  const feature = computed(() => {
    const value = typeof getFeature === 'function' ? getFeature() : unref(getFeature)
    return value
  })
  const form = reactive({})
  const confirmed = ref(false)
  const busy = ref(false)
  const statusText = ref('')
  const errorText = ref('')
  const errorBox = ref(null)
  const invalidKeys = ref([])
  const result = ref(null)

  function reset(item) {
    Object.keys(form).forEach((key) => delete form[key])
    item.fields.forEach((field) => {
      form[field.key] = field.default || ''
    })
    confirmed.value = false
    errorText.value = ''
    invalidKeys.value = []
    result.value = null
    statusText.value = ''
  }

  function reportError(message, keys = []) {
    errorText.value = message
    invalidKeys.value = keys
    nextTick(() => errorBox.value?.focus())
  }

  watch(feature, (item) => reset(item), { immediate: true })

  function payload() {
    const body = {}
    feature.value.fields.forEach((field) => {
      const value = String(form[field.key] ?? '').trim()
      if (value) body[field.key] = value
    })
    return body
  }

  function missingRequired() {
    return feature.value.fields.filter((field) => field.required && !String(form[field.key] ?? '').trim())
  }

  async function run() {
    errorText.value = ''
    invalidKeys.value = []
    result.value = null
    const missing = missingRequired()
    if (missing.length) {
      reportError(`请填写${missing.map((field) => field.label).join('、')}`, missing.map((field) => field.key))
      return
    }
    if (feature.value.write && !confirmed.value) {
      reportError('这是写操作。请先勾选确认，再执行。', ['confirmed'])
      return
    }
    busy.value = true
    try {
      if (feature.value.source === 'fy') {
        if (!(await connection.ensureFyToken())) {
          reportError('请先打开并登录飞影，工作台会自动读取 ApiKey。')
          return
        }
        statusText.value = '正在创建任务'
        const created = await createAndPoll(feature.value, payload(), connection.fyToken.trim(), (text) => {
          statusText.value = text
        })
        if (!created.ok) reportError(created.message || '生成失败')
        result.value = created
        statusText.value = created.ok ? '完成' : ''
        return
      }
      if (!connection.zzbOnline) {
        reportError('小尊宝没有开。请先打开并登录小尊宝，再回到这里重试。')
        return
      }
      if (!(await connection.ensureZzbToken())) {
        reportError('请先打开并登录小尊宝，工作台会自动读取会员 Token。')
        return
      }
      const args = payload()
      if (feature.value.write) args.confirmed = true
      statusText.value = '正在调用小尊宝'
      const data = await callZzbTool(feature.value.tool, args, connection.zzbToken.trim())
      if (data.code === 'ZZB_OFFLINE' || data.code === 'NOT_LOGGED_IN' || data.code === 'RENDERER_NOT_READY') {
        connection.zzbOnline = false
        reportError('小尊宝没有开，或主窗口还没就绪。请打开并登录小尊宝。')
      } else if (data.code === 'NOT_READY') {
        reportError('这个功能已放进工作台，客户端页面逻辑还没接上。更新小尊宝后再用。')
      } else if (data.ok === false) {
        reportError(data.message || '调用失败')
      }
      result.value = data
      statusText.value = data.ok ? '完成' : ''
    } catch (error) {
      reportError(error instanceof Error ? error.message : '请求失败')
    } finally {
      busy.value = false
    }
  }

  async function fillSellingPoints() {
    const image = String(form.imgUrl || '').trim()
    if (!image) {
      reportError('请先填写商品图链接', ['imgUrl'])
      return
    }
    if (!(await connection.ensureFyToken())) {
      reportError('请先打开并登录飞影，工作台会自动读取 ApiKey。')
      return
    }
    busy.value = true
    errorText.value = ''
    try {
      const data = await helpWrite(connection.fyToken.trim(), image)
      const point = data.result || data.Result || {}
      if (point.ProductName && !form.productName) form.productName = point.ProductName
      const lines = []
      ;(point.SellingPoints || []).forEach((item, index) => lines.push(`${index + 1}. ${item}`))
      if (feature.value.id === 'fy-suite') form.userInputRequirement = lines.join('\n')
      if (feature.value.id === 'fy-detail') form.vocInfo = `${lines.join('\n')}\n生成要求： 图片内要有文案出现`
      if (!(data.code === 0 || data.success === true)) reportError(data.msg || '帮写失败')
    } catch (error) {
      reportError(error instanceof Error ? error.message : '帮写失败')
    } finally {
      busy.value = false
    }
  }

  return {
    feature,
    form,
    confirmed,
    busy,
    statusText,
    errorText,
    errorBox,
    invalidKeys,
    result,
    run,
    fillSellingPoints,
  }
}
