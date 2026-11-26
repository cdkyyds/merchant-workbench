import { createTask, readTaskView, uploadMedia } from '@/api/fy.js'
import { useConnectionStore } from '@/store/connection.js'

async function tokenOf() {
  const connection = useConnectionStore()
  const token = await connection.ensureFyToken()
  if (!token) throw new Error('请先登录飞影或配置 ApiKey')
  return token.trim()
}

async function uploadAttachments(images, token, limit = 5) {
  const urls = []
  for (const dataUrl of (images || []).slice(0, limit)) {
    const blob = await (await fetch(dataUrl)).blob()
    const file = new File([blob], 'ai-image.png', { type: blob.type || 'image/png' })
    urls.push(await uploadMedia(file, token, 'image'))
  }
  return urls
}

async function inputUrls(args, images, token, limit = 5) {
  if (args.imgUrl) {
    return String(args.imgUrl).split(',').map((item) => item.trim()).filter(Boolean)
  }
  const urls = await uploadAttachments(images, token, limit)
  if (!urls.length) throw new Error('请先上传或粘贴商品图片')
  return urls
}

async function submitTask(path, body, title) {
  const token = await tokenOf()
  const created = await createTask(path, body, token)
  if (!created.ok) throw new Error(created.message || '提交生成任务失败')
  return { taskNo: created.taskNo, state: 'running', title: title || 'AI 生成' }
}

const taskTool = {
  name: 'fy_get_task_result',
  description: '查询飞影生成任务结果。状态 0 未开始、1 生成中、3 完成、5 失败；完成后返回图片或视频链接。',
  inputSchema: {
    type: 'object',
    properties: { taskNo: { type: 'string', description: '生成任务返回的任务号' } },
    required: ['taskNo'],
  },
}

const taskExecutor = async (args) => {
  const token = await tokenOf()
  const res = await fetch(`/fy/task/result?taskNo=${encodeURIComponent(args.taskNo)}&needParams=true`, {
    headers: { Token: token },
  })
  const data = await res.json().catch(() => ({}))
  const view = readTaskView(data)
  return { status: view.status, images: view.images, video: view.video, message: view.message }
}

const SCOPES = {
  'fy-scene': {
    tools: [
      {
        name: 'fy_generate_scene_image',
        description: '爆款首图：用商品图生成电商首图，可指定提示词、尺寸和数量。返回任务号，随后调用 fy_get_task_result 查询。',
        inputSchema: {
          type: 'object',
          properties: {
            imgUrl: { type: 'string', description: '商品图公网地址，多张用逗号分隔；不填则使用用户本次上传的图片' },
            prompt: { type: 'string', description: '画面描述和卖点，默认按电商爆款首图生成' },
            ratio: { type: 'string', enum: ['1:1', '3:4'], description: '图片尺寸，默认 1:1' },
            num: { type: 'integer', minimum: 1, maximum: 5, description: '生成张数，默认 1' },
          },
        },
      },
      taskTool,
    ],
    executors: {
      fy_generate_scene_image: async (args, { images } = {}) => {
        const token = await tokenOf()
        const urls = await inputUrls(args, images, token, 3)
        return submitTask('/productAi/sceneImgGen', {
          imgUrl: urls.join(','),
          prompt: args.prompt || '我是卖这个商品的电商商家，帮我生成一张爆款首图，文字要求简体中文',
          ratio: args.ratio || '1:1',
          num: args.num || 1,
        }, '爆款首图')
      },
      fy_get_task_result: taskExecutor,
    },
  },
  'fy-suite': {
    tools: [
      {
        name: 'fy_generate_product_suite',
        description: '商品套图：用商品图生成白底图、主图、细节图等套图。返回任务号，随后调用 fy_get_task_result。',
        inputSchema: {
          type: 'object',
          properties: {
            imgUrl: { type: 'string', description: '商品图公网地址，多张用逗号分隔；不填则使用用户本次上传的图片' },
            prompt: { type: 'string', description: '商品卖点或补充要求' },
            productName: { type: 'string', description: '商品名称' },
            ratio: { type: 'string', enum: ['1:1', '3:4'], description: '尺寸，默认 1:1' },
          },
        },
      },
      taskTool,
    ],
    executors: {
      fy_generate_product_suite: async (args, { images } = {}) => {
        const token = await tokenOf()
        const urls = await inputUrls(args, images, token, 3)
        return submitTask('/productAi/productSuiteGenerate', {
          imgUrl: urls.slice(0, 3).join(','),
          productName: args.productName || '',
          ratio: args.ratio || '1:1',
          mode: 1,
          suiteTypes: '',
          imageCount: 1,
          userInputRequirement: args.prompt || '',
        }, '商品套图')
      },
      fy_get_task_result: taskExecutor,
    },
  },
  'fy-detail': {
    tools: [
      {
        name: 'fy_generate_detail_page',
        description: '电商详情图：用商品图生成详情页图片。返回任务号，随后调用 fy_get_task_result。',
        inputSchema: {
          type: 'object',
          properties: {
            imgUrl: { type: 'string', description: '商品图公网地址，多张用逗号分隔；不填则使用用户本次上传的图片' },
            prompt: { type: 'string', description: '卖点或详情要求' },
            productName: { type: 'string', description: '商品名称' },
            ratio: { type: 'string', enum: ['1:1', '3:4'], description: '尺寸，默认 1:1' },
            imageCount: { type: 'integer', enum: [1, 6, 7, 8, 9, 10], description: '单次张数，默认 9' },
          },
        },
      },
      taskTool,
    ],
    executors: {
      fy_generate_detail_page: async (args, { images } = {}) => {
        const token = await tokenOf()
        const urls = await inputUrls(args, images, token, 5)
        return submitTask('/productAi/productDetailDescriptionGenerate', {
          imgUrl: urls.slice(0, 5).join(','),
          productName: args.productName || '',
          vocInfo: args.prompt || '',
          language: '简体中文',
          style: '',
          imageCount: args.imageCount || 9,
          ratio: args.ratio || '1:1',
        }, '电商详情图')
      },
      fy_get_task_result: taskExecutor,
    },
  },
  'fy-free': {
    tools: [
      {
        name: 'fy_generate_freedom_image',
        description: '自由创作：按文字描述和参考图生成图片。返回任务号，随后调用 fy_get_task_result。',
        inputSchema: {
          type: 'object',
          properties: {
            imgUrl: { type: 'string', description: '参考图公网地址，多张用逗号分隔；不填则使用用户本次上传的图片' },
            prompt: { type: 'string', description: '画面描述或改图要求' },
            ratio: { type: 'string', enum: ['1:1', '3:4'], description: '尺寸，默认 1:1' },
            num: { type: 'integer', minimum: 1, maximum: 5, description: '生成张数，默认 1' },
          },
          required: ['prompt'],
        },
      },
      taskTool,
    ],
    executors: {
      fy_generate_freedom_image: async (args, { images } = {}) => {
        const token = await tokenOf()
        const urls = await inputUrls(args, images, token, 3)
        return submitTask('/productAi/commonImgGen', {
          imgUrl: urls.join(','),
          prompt: args.prompt,
          ratio: args.ratio || '1:1',
          num: args.num || 1,
        }, '自由创作')
      },
      fy_get_task_result: taskExecutor,
    },
  },
  'fy-viral': {
    tools: [
      {
        name: 'fy_generate_viral_video',
        description: '爆款复刻：按参考视频和商品图复刻短视频。返回任务号，随后调用 fy_get_task_result。',
        inputSchema: {
          type: 'object',
          properties: {
            videoUrl: { type: 'string', description: '参考视频公网地址' },
            imgUrl: { type: 'string', description: '商品图公网地址，多张用逗号分隔；不填则使用用户本次上传的图片' },
            prompt: { type: 'string', description: '复刻要求或商品卖点' },
            originDuration: { type: 'number', description: '参考视频时长，秒' },
          },
          required: ['videoUrl'],
        },
      },
      taskTool,
    ],
    executors: {
      fy_generate_viral_video: async (args, { images } = {}) => {
        const token = await tokenOf()
        const urls = await inputUrls(args, images, token, 5)
        return submitTask('/videoRecreate/createTask', {
          videoUrl: args.videoUrl,
          imgUrls: urls.slice(0, 5).join(','),
          prompt: args.prompt || '',
          resolution: '720P',
          originDuration: args.originDuration || 4,
        }, '爆款复刻')
      },
      fy_get_task_result: taskExecutor,
    },
  },
}

export function fyToolsForRoute(routeName) {
  return SCOPES[routeName] || { tools: [], executors: {} }
}
