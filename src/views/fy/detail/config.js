export default {
  "id": "fy-detail",
  "group": "飞影",
  "title": "电商详情图",
  "source": "fy",
  "ready": true,
  "path": "/productAi/productDetailDescriptionGenerate",
  "helpWrite": true,
  "fields": [
    {
      "key": "imgUrl",
      "label": "商品图链接",
      "required": true,
      "placeholder": "https://..."
    },
    {
      "key": "productName",
      "label": "商品名称",
      "required": true
    },
    {
      "key": "vocInfo",
      "label": "卖点说明",
      "type": "textarea",
      "required": true
    },
    {
      "key": "imageCount",
      "label": "张数",
      "type": "select",
      "options": [
        "1",
        "6",
        "7",
        "8",
        "9",
        "10"
      ],
      "default": "6"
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
      "default": "3:4"
    }
  ],
  "fixed": {
    "language": "简体中文"
  }
}
