import fyScene from './fy/scene/config.js'
import fySuite from './fy/suite/config.js'
import fyDetail from './fy/detail/config.js'
import fyFree from './fy/freedom/config.js'
import fyViral from './fy/viral/config.js'
import dyShops from './zzb/dy/shops/config.js'
import dyBackend from './zzb/dy/backend/config.js'
import dyAddShop from './zzb/dy/add-shop/config.js'
import dyJoinGroup from './zzb/dy/join-group/config.js'
import dyOrders from './zzb/dy/orders/config.js'
import dyViolations from './zzb/dy/violations/config.js'
import dyFund from './zzb/dy/fund/config.js'
import qcAccount from './zzb/qc/account/config.js'
import qcPlans from './zzb/qc/plans/config.js'
import qcData from './zzb/qc/data/config.js'
import qcOverallPlans from './zzb/qc/overall-plans/config.js'
import qcOverallData from './zzb/qc/overall-data/config.js'
import memberInfo from './zzb/member/info/config.js'
import memberPower from './zzb/member/power/config.js'
import memberCreditLogs from './zzb/member/credit-logs/config.js'
import memberPowerLogs from './zzb/member/power-logs/config.js'
import memberCardKey from './zzb/member/card-key/config.js'
import { pddFeatures } from './zzb/pdd/pages.js'

export const features = [
  fyScene,
  fySuite,
  fyDetail,
  fyFree,
  fyViral,
  dyShops,
  dyBackend,
  dyAddShop,
  dyJoinGroup,
  dyOrders,
  dyViolations,
  dyFund,
  qcAccount,
  qcPlans,
  qcData,
  qcOverallPlans,
  qcOverallData,
  memberInfo,
  memberPower,
  memberCreditLogs,
  memberPowerLogs,
  memberCardKey,
  ...pddFeatures,
]

export const groups = [...new Set(features.map((item) => item.group))]

export function findFeature(id) {
  return features.find((item) => item.id === id) || features[0]
}
