export default {
  "id": "fy-scene",
  "group": "飞影",
  "title": "爆款首图",
  "source": "fy",
  "ready": true,
  "path": "/productAi/sceneImgGen",
  "fields": [
    {
      "key": "imgUrl",
      "label": "商品图链接",
      "required": true,
      "placeholder": "https://..."
    },
    {
      "key": "prompt",
      "label": "提示词",
      "default": "我是卖这个商品的电商商家，帮我生成一张爆款首图"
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
