<script setup>
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<template>
  <div class="xf-card">
    <h3>爆款视频复刻</h3>
    <p>晓风菜单里的「爆款视频复刻」打开的是飞影。工作台已经接了飞影的爆款复刻接口，生成、查询都在那个页面里，由当前页的 AI 助手提交。</p>
    <a-button type="primary" @click="router.push({ name: 'fy-viral' })">打开飞影爆款复刻</a-button>
  </div>
</template>

<style scoped>
.xf-card { background: #fff; border: 1px solid #f0f0f0; border-radius: 8px; padding: 24px; }
h3 { margin: 0 0 8px; color: #1d2129; }
p { margin: 0 0 16px; color: #4e5969; line-height: 1.7; max-width: 560px; }
</style>
