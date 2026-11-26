import crypto from 'node:crypto'

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('文件超过大小限制'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function hmac(key, message) {
  return crypto.createHmac('sha256', key).update(message).digest()
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

function send(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

/**
 * 飞影素材上传：先向飞影后端换火山 TOS 临时凭证，再做 SigV4 签名 PUT 到桶。
 * 浏览器侧不暴露 sk，所以这段必须留在 Node（Vite 中间件 / Electron 主进程）里。
 * 同时被 vite.config.js 的插件和 electron/server.mjs 复用。
 */
export async function handleFyUpload(req, res) {
  if (req.method !== 'POST') {
    send(res, 405, { message: '只接受上传' })
    return
  }
  try {
    const token = req.headers.token || ''
    if (!token) {
      send(res, 401, { message: '请先在设置里填写飞影 ApiKey' })
      return
    }
    const url = new URL(req.url, 'http://localhost')
    const kind = url.searchParams.get('kind') === 'file' ? 'file' : 'image'
    const name = (url.searchParams.get('name') || 'file').replace(/[^\w.\-]+/g, '_')
    const bytes = await readBody(req, 100 * 1024 * 1024)
    const credRes = await fetch('https://safe2.zzbtool.com/fyApi/util/bosSessionTokenV2?type=static_file', {
      headers: { Token: token },
    })
    const cred = await credRes.json()
    const session = cred.result || cred.Result
    if (!session?.ak || Number(session.serverType) !== 2) {
      send(res, 502, { message: cred.msg || '获取上传凭证失败' })
      return
    }
    const payloadHash = sha256(bytes)
    const now = new Date()
    const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
    const ymd = amzDate.slice(0, 8)
    const day = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`
    const prefix = crypto.randomBytes(2).toString('hex')
    const dir = session.dir.endsWith('/') ? session.dir : `${session.dir}/`
    const folder = kind === 'file' ? 'upload_file' : 'upload_img'
    const key = `${dir}fy_upload/${folder}/${day}/${prefix}_${name}`
    const endpointHost = new URL(session.endpoint).host
    const host = `${session.bucket}.${endpointHost}`
    const canonical = [
      'PUT',
      `/${key}`,
      '',
      `host:${host}`,
      `x-tos-content-sha256:${payloadHash}`,
      `x-tos-date:${amzDate}`,
      `x-tos-security-token:${session.token}`,
      '',
      'host;x-tos-content-sha256;x-tos-date;x-tos-security-token',
      payloadHash,
    ].join('\n')
    const scope = `${ymd}/${session.region}/tos/request`
    const stringToSign = `TOS4-HMAC-SHA256\n${amzDate}\n${scope}\n${sha256(canonical)}`
    const signing = hmac(hmac(hmac(hmac(session.sk, ymd), session.region), 'tos'), 'request')
    const signature = hmac(signing, stringToSign).toString('hex')
    const authorization = `TOS4-HMAC-SHA256 Credential=${session.ak}/${scope}, SignedHeaders=host;x-tos-content-sha256;x-tos-date;x-tos-security-token, Signature=${signature}`
    const put = await fetch(`https://${host}/${key}`, {
      method: 'PUT',
      headers: {
        'x-tos-content-sha256': payloadHash,
        'x-tos-date': amzDate,
        'x-tos-security-token': session.token,
        Authorization: authorization,
        'Content-Type': req.headers['content-type'] || 'application/octet-stream',
      },
      body: bytes,
    })
    if (!put.ok) {
      send(res, 502, { message: `上传失败（${put.status}）` })
      return
    }
    const publicKey = key.split('/').map(encodeURIComponent).join('/')
    send(res, 200, { url: `https://${session.cdn}/${publicKey}` })
  } catch (error) {
    send(res, 500, { message: error instanceof Error ? error.message : '上传失败' })
  }
}

/** Vite 插件壳：开发 / 预览时挂到 /fy-upload */
export function fyUpload() {
  return {
    name: 'fy-upload',
    configureServer(server) {
      server.middlewares.use('/fy-upload', (req, res) => {
        void handleFyUpload(req, res)
      })
    },
  }
}
