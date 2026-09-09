/**
 * ASSET & MAINTENANCE ENGINE
 * ==========================
 * Pure rule-based calculation for polar station assets (power generators,
 * snowmobiles, Hagglunds traverse vehicles, VHF/HF repeaters, scientific drills).
 *
 * MAINTENANCE RULE:
 *   - Overdue: operating_hours >= maintenance_threshold
 *   - Due Soon: (maintenance_threshold - operating_hours) <= 25 hours
 *   - Nominal: operating_hours < maintenance_threshold - 25
 */

export const ASSET_STATUS = {
  OPERATIONAL: { label: 'Operational', tone: 'ok' },
  STANDBY: { label: 'Standby', tone: 'info' },
  MAINTENANCE_DUE: { label: 'Maintenance Due', tone: 'warn' },
  MAINTENANCE_OVERDUE: { label: 'Maintenance Overdue', tone: 'critical' },
  OUT_OF_SERVICE: { label: 'Out of Service', tone: 'critical' },
}

export const ASSET_TYPE = {
  POWER: { label: 'Power Generation' },
  VEHICLE: { label: 'Traverse Vehicle' },
  COMMS: { label: 'Communications Mast' },
  SCIENCE: { label: 'Scientific Instrument' },
  UTILITY: { label: 'Station Utility' },
}

/**
 * Calculates maintenance diagnosis for a single asset.
 */
export function evaluateAssetMaintenance(asset) {
  const hours = Math.max(0, Number(asset.operating_hours) || 0)
  const threshold = Math.max(1, Number(asset.maintenance_threshold) || 500)
  const remainingHours = Number((threshold - hours).toFixed(1))

  let statusKey = 'OPERATIONAL'
  let tone = 'ok'
  let message = `${remainingHours} hrs remaining until scheduled service.`

  if (asset.condition === 'NEEDS_REPAIR' || asset.operational_status === 'OUT_OF_SERVICE') {
    statusKey = 'OUT_OF_SERVICE'
    tone = 'critical'
    message = 'Critical mechanical failure. Unit locked out of operations.'
  } else if (remainingHours <= 0) {
    statusKey = 'MAINTENANCE_OVERDUE'
    tone = 'critical'
    message = `Overdue by ${Math.abs(remainingHours)} hrs! High risk of in-field breakdown.`
  } else if (remainingHours <= 25) {
    statusKey = 'MAINTENANCE_DUE'
    tone = 'warn'
    message = `Service due in ${remainingHours} hrs. Pre-emptive overhaul required.`
  } else if (asset.operational_status === 'STANDBY') {
    statusKey = 'STANDBY'
    tone = 'info'
    message = 'Unit on cold standby; ready for immediate deployment.'
  }

  const wearPercentage = Math.min(100, Math.round((hours / threshold) * 100))

  return {
    hours,
    threshold,
    remainingHours,
    wearPercentage,
    statusKey,
    label: ASSET_STATUS[statusKey]?.label || statusKey,
    tone,
    message,
    isOverdue: remainingHours <= 0,
    isDueSoon: remainingHours > 0 && remainingHours <= 25,
  }
}

/**
 * Summarizes assets for a specific location or expedition.
 */
export function evaluateStationAssets(assets = [], locationId = null) {
  const filtered = locationId
    ? assets.filter((a) => a.location_id === locationId)
    : assets

  const evaluated = filtered.map((a) => ({
    ...a,
    maintenance: evaluateAssetMaintenance(a),
  }))

  const overdue = evaluated.filter((a) => a.maintenance.isOverdue)
  const dueSoon = evaluated.filter((a) => a.maintenance.isDueSoon)
  const outOfService = evaluated.filter((a) => a.maintenance.statusKey === 'OUT_OF_SERVICE')

  let readinessScore = 100
  if (outOfService.length > 0) readinessScore -= outOfService.length * 25
  if (overdue.length > 0) readinessScore -= overdue.length * 15
  if (dueSoon.length > 0) readinessScore -= dueSoon.length * 5
  readinessScore = Math.max(0, Math.min(100, readinessScore))

  return {
    assets: evaluated,
    total: evaluated.length,
    overdueCount: overdue.length,
    dueSoonCount: dueSoon.length,
    outOfServiceCount: outOfService.length,
    readinessScore,
    criticalIssues: [...outOfService, ...overdue].map(
      (a) => `${a.name}: ${a.maintenance.message}`
    ),
  }
}
