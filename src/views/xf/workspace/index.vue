<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { findXf } from '../catalog.js'
import XfDesk from '@/components/xf/XfDesk.vue'
import Board from '../Board.vue'
import LinkMove from '../flows/LinkMove.vue'
import UploadMove from '../flows/UploadMove.vue'
import MultiStore from '../flows/MultiStore.vue'
import Combo from '../flows/Combo.vue'
import GoodsCopy from '../flows/GoodsCopy.vue'
import Entire from '../flows/Entire.vue'
import BulkNav from '../flows/BulkNav.vue'
import BulkEdit from '../flows/BulkEdit.vue'
import Excel from '../flows/Excel.vue'
import Viral from '../flows/Viral.vue'
import Roi from '../flows/Roi.vue'
import Violation from '../flows/Violation.vue'
import Material from '../flows/Material.vue'
import Duplicate from '../flows/Duplicate.vue'
import Schedule from '../flows/Schedule.vue'
import ShortVideo from '../flows/ShortVideo.vue'
import Low from '../flows/Low.vue'
import Feiying from '../flows/Feiying.vue'

const route = useRoute()
const feature = computed(() => findXf(route.params.feature))
const views = {
  board: Board,
  link: LinkMove,
  upload: UploadMove,
  multi: MultiStore,
  combo: Combo,
  copy: GoodsCopy,
  entire: Entire,
  'bulk-nav': BulkNav,
  'bulk-edit': BulkEdit,
  excel: Excel,
  viral: Viral,
  roi: Roi,
  violation: Violation,
  material: Material,
  duplicate: Duplicate,
  schedule: Schedule,
  short: ShortVideo,
  low: Low,
  feiying: Feiying,
}
const view = computed(() => views[feature.value.view] || Board)
</script>

<template>
  <a-config-provider :theme="{ token: { colorPrimary: '#0068ff', borderRadius: 4 } }">
    <XfDesk :title="feature.title" :badge="feature.badge" :hint="feature.hint">
      <component :is="view" :feature="feature" />
    </XfDesk>
  </a-config-provider>
</template>
