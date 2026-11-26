export default {
  "id": "fy-viral",
  "group": "飞影",
  "title": "爆款复刻",
  "source": "fy",
  "ready": true,
  "path": "/videoRecreate/createTask",
  "fields": [
    {
      "key": "videoUrl",
      "label": "参考视频链接",
      "required": true,
      "placeholder": "https://..."
    },
    {
      "key": "imgUrls",
      "label": "商品图链接",
      "required": true,
      "placeholder": "多张用逗号分隔"
    },
    {
      "key": "prompt",
      "label": "生成要求",
      "required": true,
      "type": "textarea"
    },
    {
      "key": "originDuration",
      "label": "源视频秒数",
      "required": true,
      "placeholder": "3 到 60 的整数"
    }
  ],
  "fixed": {
    "resolution": "720P"
  }
}
