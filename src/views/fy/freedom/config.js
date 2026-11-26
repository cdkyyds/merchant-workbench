export default {
  "id": "fy-free",
  "group": "飞影",
  "title": "自由创作",
  "source": "fy",
  "ready": true,
  "path": "/productAi/commonImgGen",
  "fields": [
    {
      "key": "imgUrl",
      "label": "参考图链接",
      "required": true,
      "placeholder": "https://..."
    },
    {
      "key": "prompt",
      "label": "提示词",
      "required": true
    },
    {
      "key": "ratio",
      "label": "比例",
      "type": "select",
      "options": [
        "1:1",
        "3:4",
        "9:16"
      ],
      "default": "1:1"
    },
    {
      "key": "num",
      "label": "张数",
      "type": "select",
      "options": [
        "1",
        "2",
        "3",
        "4",
        "5"
      ],
      "default": "1"
    }
  ]
}
