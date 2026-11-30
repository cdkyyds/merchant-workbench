import { features } from '@/views/catalog.js'
import { xfSections } from '@/views/xf/catalog.js'
import { zzbMenus } from '@/views/zzb/platforms.js'

/** 接入页和侧栏共用的技能名。小尊宝在界面上称为至尊宝。 */
export const SKILLS = [
  { id: 'zzb', title: '至尊宝 skill', provider: 'zzb' },
  { id: 'xf', title: '晓风 skill', provider: 'xf' },
  { id: 'fy', title: '飞影 skill', provider: 'fy' },
]

const DEFAULT_FEATURE = {
  pdd: 'pdd-shops',
  dy: 'dy-shops',
  qc: 'qc-account',
  member: 'member-info',
}

const xfHome = xfSections[0]?.items[0]?.id || 'link'
const fyItems = features.filter((item) => item.source === 'fy')

function menusFor(platform) {
  if (platform === 'pdd') return zzbMenus.filter((menu) => menu.platform === 'pdd')
  const id = platform === 'qc' ? 'qc' : platform === 'member' ? 'member' : 'dy'
  const menu = zzbMenus.find((item) => item.id === id)
  return menu ? [menu] : []
}

/** 父级标题和子级标题是同一层意思时，只保留一处。 */
export function labelRepeats(parent, child) {
  const a = String(parent || '').replace(/\s+/g, '')
  const b = String(child || '').replace(/\s+/g, '')
  if (a.length < 2 || b.length < 2) return false
  return a === b || a.endsWith(b) || b.endsWith(a)
}

/**
 * 源菜单是「模块 / 分组 / 页面」三层。
 * 模块名和下面的分组同义时并成一层；模块名只是包着不同分组时，分组上升为一级，模块名不再写一遍。
 */
export function groupsFromMenus(menus) {
  const groups = []
  for (const menu of menus) {
    const sections = menu.sections || []
    if (!sections.length) continue
    const parentRepeats = sections.every((section) => labelRepeats(menu.title, section.title))
    if (parentRepeats || sections.length <= 1) {
      const items = sections.flatMap((section) => section.items || [])
      if (!items.length) continue
      groups.push({ id: String(menu.id || menu.title), title: menu.title, items })
      continue
    }
    for (const section of sections) {
      if (!section.items?.length) continue
      groups.push({
        id: `${menu.id || menu.title}-${section.title}`,
        title: section.title,
        items: section.items,
      })
    }
  }
  return groups
}

function currentFeature(route, platform) {
  const query = typeof route.query.feature === 'string' ? route.query.feature : ''
  return query || DEFAULT_FEATURE[platform] || ''
}

function itemOn(item, route, platform) {
  if (platform === 'fy') return route.name === item.id
  if (platform === 'xf') return route.params.feature === item.id
  if (platform === 'connect') {
    const provider = route.query.provider === 'fy' || route.query.provider === 'xf' ? route.query.provider : 'zzb'
    return item.id === provider
  }
  if (route.params.platform !== platform) return false
  const current = currentFeature(route, platform)
  return (item.feature || item.id) === current
}

function zzbTitle(id) {
  if (!id) return ''
  for (const menu of zzbMenus) {
    for (const section of menu.sections || []) {
      const hit = (section.items || []).find((item) => item.feature === id || item.id === id)
      if (hit) return hit.title
    }
  }
  return ''
}

function xfTitle(id) {
  for (const section of xfSections) {
    const hit = section.items.find((item) => item.id === id)
    if (hit) return hit.title
  }
  return ''
}

export function pageTitleFromHash(hash) {
  const raw = String(hash || '').replace(/^#/, '') || '/'
  const [path, search] = raw.split('?')
  const query = Object.fromEntries(new URLSearchParams(search || ''))
  const bits = path.split('/').filter(Boolean)
  const head = bits[0] || ''
  return pageTitle({
    name: head,
    path: path.startsWith('/') ? path : `/${path}`,
    params: { platform: bits[1] || '', feature: bits[1] || '' },
    query,
    meta: { source: head === 'xf' ? 'xf' : head.startsWith('fy-') ? 'fy' : '' },
  })
}

/** 当前要打开的功能名，用来在接入页说明是哪一项用不了。 */
export function pageTitle(route) {
  if (!route) return ''
  const name = String(route.name || '')
  if (route.meta?.source === 'fy' || name.startsWith('fy-')) {
    return features.find((item) => item.id === name)?.title || ''
  }
  if (route.meta?.source === 'xf' || String(route.path || '').startsWith('/xf/')) {
    return xfTitle(route.params?.feature)
  }
  const platform = route.params?.platform
  if (platform) {
    const feature = typeof route.query?.feature === 'string' && route.query.feature
      ? route.query.feature
      : DEFAULT_FEATURE[platform] || ''
    return zzbTitle(feature)
  }
  return ''
}

export function skillPrompt(provider, pageName, why) {
  const skill = SKILLS.find((item) => item.id === provider)?.title || '对应 skill'
  const reason = String(why || '').trim().replace(/。$/, '') || {
    zzb: '至尊宝还没连上',
    xf: '晓风还没授权',
    fy: '飞影还没有可用的 ApiKey',
  }[provider] || '还没接入'
  const lead = pageName ? `「${pageName}」用不了。` : '这个功能用不了。'
  return `${lead}${reason}。请配置${skill}，完成后点返回。`
}

export function connectLocation(provider, route, extra = {}) {
  const query = { provider: provider || 'zzb' }
  const fromQuery = typeof route?.query?.redirect === 'string' ? route.query.redirect : ''
  const fromHere = route?.fullPath && route.fullPath.startsWith('/') && !String(route.fullPath).startsWith('/connect')
    ? route.fullPath
    : ''
  const redirect = route?.path === '/connect' ? fromQuery : fromHere
  if (redirect.startsWith('/') && !redirect.startsWith('/connect')) query.redirect = redirect
  if (extra.need) {
    query.need = '1'
    const from = extra.from || pageTitle(route)
    if (from) query.from = from
    if (extra.why) query.why = extra.why
  }
  return { path: '/connect', query }
}

function zzbTo(platform, item) {
  return {
    name: 'zzb-platform',
    params: { platform },
    query: { feature: item.feature || item.id },
  }
}

function itemTo(platform, item, route) {
  if (platform === 'fy') return { name: item.id }
  if (platform === 'xf') return { name: 'xf-feature', params: { feature: item.id } }
  if (platform === 'connect') return connectLocation(item.id, route)
  return zzbTo(platform, item)
}

function tabOf(platform, item, route) {
  return {
    id: item.feature || item.id,
    title: item.title,
    badge: item.badge || '',
    to: itemTo(platform, item, route),
  }
}

function landingItem(group) {
  return group.items.find((item) => labelRepeats(group.title, item.title)) || group.items[0]
}

function secondaryItems(group) {
  const rest = group.items.filter((item) => !labelRepeats(group.title, item.title))
  if (rest.length === group.items.length) return group.items.length > 1 ? group.items : []
  return rest
}

function pack(platform, groups, route) {
  const skill = platform === 'xf' || platform === 'fy' ? platform : 'zzb'
  const empty = { skill, platform, level1: [], level2: [], active1: '', active2: '' }
  if (!groups.length) return empty
  if (groups.length === 1) {
    const items = groups[0].items
    return {
      skill,
      platform,
      level1: items.length > 1 ? items.map((item) => tabOf(platform, item, route)) : [],
      level2: [],
      active1: flatActive(items, route, platform),
      active2: '',
    }
  }
  const activeGroup = groups.find((group) => group.items.some((item) => itemOn(item, route, platform))) || groups[0]
  const level2Items = secondaryItems(activeGroup)
  const current = activeGroup.items.find((item) => itemOn(item, route, platform))
  const currentId = current ? (current.feature || current.id) : ''
  const active2 = level2Items.some((item) => (item.feature || item.id) === currentId) ? currentId : ''
  return {
    skill,
    platform,
    level1: groups.map((group) => ({
      id: group.id,
      title: group.title,
      badge: '',
      to: itemTo(platform, landingItem(group), route),
    })),
    level2: level2Items.map((item) => tabOf(platform, item, route)),
    active1: activeGroup.id,
    active2,
  }
}

function flatActive(items, route, platform) {
  const found = items.find((item) => itemOn(item, route, platform))
  return found ? (found.feature || found.id) : ''
}

export function resolveChrome(route) {
  if (route.name === 'connect' || route.path === '/connect') {
    const level1 = SKILLS.map((skill) => ({
      id: skill.id,
      title: skill.title,
      badge: '',
      to: connectLocation(skill.id, route),
    }))
    const provider = route.query.provider === 'fy' || route.query.provider === 'xf' ? route.query.provider : 'zzb'
    return { skill: 'connect', platform: 'connect', level1, level2: [], active1: provider, active2: '' }
  }
  if (route.name === 'model') return { skill: 'model', platform: '', level1: [], level2: [], active1: '', active2: '' }
  if (route.name === 'logs') return { skill: 'logs', platform: '', level1: [], level2: [], active1: '', active2: '' }
  if (route.meta?.source === 'fy' || String(route.name || '').startsWith('fy-')) {
    return {
      skill: 'fy',
      platform: 'fy',
      level1: fyItems.map((item) => tabOf('fy', item, route)),
      level2: [],
      active1: flatActive(fyItems, route, 'fy'),
      active2: '',
    }
  }
  if (route.meta?.source === 'xf' || String(route.path || '').startsWith('/xf/')) {
    const groups = xfSections.map((section) => ({
      id: section.title,
      title: section.title,
      items: section.items,
    }))
    return pack('xf', groups, route)
  }
  const platform = typeof route.params.platform === 'string' ? route.params.platform : ''
  if (platform) return pack(platform, groupsFromMenus(menusFor(platform)), route)
  return { skill: '', platform: '', level1: [], level2: [], active1: '', active2: '' }
}

function attachPlatform(menus) {
  return menus.filter(Boolean).flatMap((menu) => {
    const platform = menu.platform || menu.id
    return groupsFromMenus([menu]).map((group) => ({
      id: group.id,
      title: group.title,
      items: group.items.map((item) => ({ ...item, platform })),
    }))
  })
}

function leaf(item, route, lock = '') {
  const platform = item.platform
  return {
    id: item.feature || item.id,
    title: item.title,
    badge: item.badge || '',
    lock,
    to: itemTo(platform, item, route),
    active: itemOn(item, route, platform),
    children: [],
  }
}

function shapeGroup(group, route, lock = '') {
  const same = group.items.filter((item) => labelRepeats(group.title, item.title))
  const rest = group.items.filter((item) => !labelRepeats(group.title, item.title))
  const landing = same[0]
  if (!landing && group.items.length <= 1) {
    const item = group.items[0]
    return item ? leaf(item, route, lock) : null
  }
  if (!landing) {
    return {
      id: group.id,
      title: group.title,
      lock,
      to: null,
      active: false,
      children: group.items.map((item) => leaf(item, route, lock)),
    }
  }
  const link = leaf(landing, route, lock)
  return {
    id: group.id,
    title: group.title,
    lock,
    to: link.to,
    active: link.active,
    children: rest.map((item) => leaf(item, route, lock)),
  }
}

function rowsFrom(groups, route, lock = '') {
  const rows = groups.map((group) => shapeGroup(group, route, lock)).filter(Boolean)
  if (rows.length === 1 && rows[0].children.length && rows[0].title === '会员') {
    return rows[0].children
  }
  return rows
}

const pddMenuList = zzbMenus.filter((menu) => menu.platform === 'pdd')
const dyShopMenus = zzbMenus.filter((menu) => menu.id === 'dy')
const qcMenus = zzbMenus.filter((menu) => menu.id === 'qc')
const memberMenuList = zzbMenus.filter((menu) => menu.id === 'member')
const xfGroups = xfSections.map((section) => ({
  id: section.title,
  title: section.title,
  items: section.items.map((item) => ({
    id: item.id,
    title: item.title,
    badge: item.badge || '',
    platform: 'xf',
  })),
}))

function branch(id, title, rows, lock = '') {
  return { id, title, lock, to: null, active: false, children: rows }
}

function flatItems(menus, route, lock) {
  return attachPlatform(menus).flatMap((group) => group.items.map((item) => leaf(item, route, lock)))
}

/** 左侧按平台分。抖店里同时有店铺订单、千川和晓风上货，不按产品名再分一栏。 */
export function featureTree(route, railId = '') {
  const rail = railId || railKey(route)
  if (rail === 'dy') {
    return [
      branch('dy-shop', '店铺与订单', flatItems(dyShopMenus, route, 'zzb'), 'zzb'),
      branch('dy-qc', '千川', flatItems(qcMenus, route, 'zzb'), 'zzb'),
      ...rowsFrom(xfGroups, route, 'xf'),
    ]
  }
  if (rail === 'pdd') return rowsFrom(attachPlatform(pddMenuList), route, 'zzb')
  if (rail === 'draw') return fyItems.map((item) => leaf({ ...item, platform: 'fy' }, route, 'fy'))
  if (rail === 'member') return rowsFrom(attachPlatform(memberMenuList), route, 'zzb')
  return []
}

export function railKey(route) {
  const key = sidebarKey(route)
  if (key === 'dy' || key === 'qc' || key === 'xf') return 'dy'
  if (key === 'fy') return 'draw'
  return key
}

export function sidebarKey(route) {
  if (route.name === 'connect' || route.path === '/connect') return 'connect'
  if (route.name === 'model') return 'model'
  if (route.name === 'logs') return 'logs'
  if (route.params.platform === 'member') return 'member'
  if (route.params.platform === 'pdd' || route.params.platform === 'dy' || route.params.platform === 'qc') return route.params.platform
  if (route.meta?.source === 'xf' || String(route.path || '').startsWith('/xf/')) return 'xf'
  if (route.meta?.source === 'fy' || String(route.name || '').startsWith('fy-')) return 'fy'
  return ''
}

export const xfEntry = { name: 'xf-feature', params: { feature: xfHome } }
export const fyEntry = { name: 'fy-scene' }
