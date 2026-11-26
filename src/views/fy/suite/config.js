export default {
  "id": "fy-suite",
  "group": "飞影",
  "title": "商品套图",
  "source": "fy",
  "ready": true,
  "path": "/productAi/productSuiteGenerate",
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
      "key": "userInputRequirement",
      "label": "卖点",
      "type": "textarea"
    },
    {
      "key": "ratio",
      "label": "比例",
      "type": "select",
      "options": [
        "1:1",
        "3:4"
      ],
      "default": "1:1"
    },
    {
      "key": "suiteTypes",
      "label": "套图类型",
      "placeholder": "留空为智能匹配，或填 1,2,4"
    }
  ],
  "fixed": {
    "mode": 1,
    "imageCount": 1
  }
}
