export default {
  "id": "dy-shops",
  "group": "抖店",
  "title": "店铺管理",
  "source": "zzb",
  "ready": true,
  "tool": "list_dy_shops",
  "write": false,
  "fields": [
    {
      "key": "shopId",
      "label": "店铺 ID",
      "placeholder": "与店铺名至少填一个"
    },
    {
      "key": "shopName",
      "label": "店铺名称",
      "placeholder": "精确或包含匹配"
    }
  ],
  "note": "版式跟店铺管理页。页面只调用已有工具。打开应用和优惠券订购没有调用，不放在这一页。"
}
