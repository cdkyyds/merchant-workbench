import { legacyZzbPaths, platformOfFeature } from '@/views/zzb/platforms.js'

export const featureRoutes = [
  { path: 'connect', name: 'connect', meta: { source: 'zzb' }, component: () => import('@/views/connect/index.vue') },
  {
    path: 'xf/:feature',
    name: 'xf-feature',
    meta: { source: 'xf', requires: 'xf' },
    component: () => import('@/views/xf/workspace/index.vue'),
  },
  { path: 'logs', name: 'logs', meta: { source: 'zzb' }, component: () => import('@/views/logs/index.vue') },
  { path: 'ai', name: 'ai', meta: { source: 'zzb' }, component: () => import('@/views/ai/index.vue') },
  { path: 'model', name: 'model', meta: { source: 'zzb' }, component: () => import('@/views/model/index.vue') },
  { path: 'fy-scene', name: 'fy-scene', meta: { source: 'fy', requires: 'fy' }, component: () => import('@/views/fy/scene/index.vue') },
  { path: 'fy-suite', name: 'fy-suite', meta: { source: 'fy', requires: 'fy' }, component: () => import('@/views/fy/suite/index.vue') },
  { path: 'fy-detail', name: 'fy-detail', meta: { source: 'fy', requires: 'fy' }, component: () => import('@/views/fy/detail/index.vue') },
  { path: 'fy-free', name: 'fy-free', meta: { source: 'fy', requires: 'fy' }, component: () => import('@/views/fy/freedom/index.vue') },
  { path: 'fy-viral', name: 'fy-viral', meta: { source: 'fy', requires: 'fy' }, component: () => import('@/views/fy/viral/index.vue') },
  {
    path: 'zzb/:platform',
    name: 'zzb-platform',
    meta: { source: 'zzb', requires: 'zzb' },
    component: () => import('@/views/zzb/workspace/index.vue'),
    beforeEnter: (to) => (['dy', 'qc', 'member', 'pdd'].includes(to.params.platform) ? true : '/zzb/dy'),
  },
  ...legacyZzbPaths.map((id) => {
    const platform = platformOfFeature(id)
    return {
      path: id,
      redirect: platform === 'pdd' ? { path: '/zzb/pdd', query: { feature: id } } : `/zzb/${platform}`,
    }
  }),
  ...[
    ['dy-biz', 'dy'],
    ['dy-limit', 'dy'],
    ['dy-clue', 'dy'],
    ['dy-replenish', 'dy'],
    ['dy-flow', 'dy'],
    ['dy-cloud', 'dy'],
    ['dy-ai', 'dy'],
    ['dy-collect', 'dy'],
    ['qc-monitor', 'qc'],
    ['qc-overall-monitor', 'qc'],
    ['qc-uncut', 'qc'],
    ['video-upload', 'pdd'],
    ['car-profit', 'pdd'],
    ['car-flow', 'pdd'],
    ['car-stats', 'pdd'],
  ].map(([id, platform]) => ({ path: id, redirect: `/zzb/${platform}` })),
]
