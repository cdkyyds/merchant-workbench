import { callZzbTool } from '@/api/zzb.js'
import { useConnectionStore } from '@/store/connection.js'

export async function executeZzb(feature, values) {
  const connection = useConnectionStore()
  if (!connection.zzbOnline) {
    return { error: '小尊宝没有开。请先打开并登录小尊宝，再回到这里重试。' }
  }
  if (!(await connection.ensureZzbToken())) {
    return { error: '请先打开并登录小尊宝，工作台会自动读取会员 Token。' }
  }
  const args = { ...values }
  Object.keys(args).forEach((key) => {
    if (args[key] === '' || args[key] == null) delete args[key]
  })
  if (feature.write) args.confirmed = true
  const data = await callZzbTool(feature.tool, args, connection.zzbToken.trim())
  if (data.code === 'ZZB_OFFLINE' || data.code === 'NOT_LOGGED_IN' || data.code === 'RENDERER_NOT_READY') {
    connection.zzbOnline = false
    return { error: '小尊宝没有开，或主窗口还没就绪。请打开并登录小尊宝。', result: data }
  }
  if (data.code === 'NOT_READY') {
    return { error: '这个功能已放进工作台，客户端页面逻辑还没接上。更新小尊宝后再用。', result: data }
  }
  if (data.ok === false) return { error: data.message || '调用失败', result: data }
  return { result: data }
}
