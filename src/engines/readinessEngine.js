/**
 * MISSION READINESS ENGINE
 * ========================
 * Deterministic multi-factor readiness evaluation for polar expeditions.
 *
 * FACTOR WEIGHTS:
 *   - Personnel: 25% (Casualties, emergency status, duty readiness)
 *   - Cargo:     20% (Critical resupply arrival, delayed manifests)
 *   - Inventory: 20% (Fuel & medical days of cover, stockout deficits)
 *   - Weather:   20% (Open-Meteo operational window at base/field)
 *   - Assets:    15% (Generator power stability, vehicle service hours)
 *
 * CLASSIFICATION:
 *   - 90–100 : READY     (Green)  - Safe to deploy / operate
 *   - 75–89  : CAUTION   (Amber)  - Operable with active monitoring
 *   - 50–74  : AT RISK   (Orange) - Significant operational impediments
 *   - < 50   : NOT READY (Red)    - Mission blocked; safety risk
 */

import { calculateItemStockout } from './stockoutEngine.js'
import { evaluateStationAssets } from './maintenanceEngine.js'

export const READINESS_LEVEL = {
  READY: {
    key: 'READY',
    label: 'Mission Ready',
    tone: 'ok',
    badgeClass: 'badge--ok',
  },
  CAUTION: {
    key: 'CAUTION',
    label: 'Caution / Monitoring',
    tone: 'warn',
    badgeClass: 'badge--warn',
  },
  AT_RISK: {
    key: 'AT_RISK',
    label: 'Operationally At Risk',
    tone: 'alert',
    badgeClass: 'badge--alert',
  },
  NOT_READY: {
    key: 'NOT_READY',
    label: 'Not Ready / Blocked',
    tone: 'critical',
    badgeClass: 'badge--critical',
  },
}

/**
 * Calculates comprehensive readiness for an expedition.
 */
export function calculateExpeditionReadiness({
  expedition,
  personnel = [],
  cargo = [],
  inventory = [],
  emergencies = [],
  weatherAssessment = null, // { opsWindow: 'NORMAL'|'WATCH'|'HAZARDOUS'|'GROUNDED' }
  assets = [],
}) {
  const blockingIssues = []
  const recommendedActions = []

  // ------------------------------------------------------------
  // 1. PERSONNEL SCORE (Weight: 25%)
  // ------------------------------------------------------------
  const assignedPeople = personnel.filter((p) => p.expedition_id === expedition.id)
  let personnelScore = 100

  const activeEmergenciesForExp = emergencies.filter(
    (e) => e.status !== 'RESOLVED' && e.expedition_id === expedition.id
  )

  const emergencyPeople = assignedPeople.filter((p) => p.status === 'EMERGENCY')

  if (emergencyPeople.length > 0) {
    personnelScore -= emergencyPeople.length * 65
    blockingIssues.push(
      `${emergencyPeople.length} personnel currently in EMERGENCY status (${emergencyPeople.map((p) => p.name).join(', ')}).`
    )
    recommendedActions.push('Authorize emergency medical triage or medevac extraction.')
  }

  if (activeEmergenciesForExp.length > 0 && emergencyPeople.length === 0) {
    personnelScore -= activeEmergenciesForExp.length * 30
    blockingIssues.push(`${activeEmergenciesForExp.length} active emergency incident(s) tied to mission.`)
  }

  personnelScore = Math.max(0, Math.min(100, personnelScore))

  // ------------------------------------------------------------
  // 2. CARGO SCORE (Weight: 20%)
  // ------------------------------------------------------------
  const assignedCargo = cargo.filter((c) => c.expedition_id === expedition.id)
  let cargoScore = 100

  const criticalDelayed = assignedCargo.filter(
    (c) => c.status === 'DELAYED' && (c.priority === 'CRITICAL' || c.priority === 'HIGH')
  )
  const generalDelayed = assignedCargo.filter((c) => c.status === 'DELAYED')

  if (criticalDelayed.length > 0) {
    cargoScore -= criticalDelayed.length * 35
    blockingIssues.push(
      `${criticalDelayed.length} critical consignment(s) DELAYED (${criticalDelayed.map((c) => c.item_name).join(', ')}).`
    )
    recommendedActions.push('Expedite delayed critical resupply corridor via secondary rotary link.')
  } else if (generalDelayed.length > 0) {
    cargoScore -= generalDelayed.length * 15
    blockingIssues.push(`${generalDelayed.length} consignment(s) delayed in transit.`)
  }

  cargoScore = Math.max(0, Math.min(100, cargoScore))

  // ------------------------------------------------------------
  // 3. INVENTORY & RESOURCE SCORE (Weight: 20%)
  // ------------------------------------------------------------
  // Scope inventory to the expedition destination/station
  const stationInventory = inventory.filter(
    (i) => (i.location || '').toLowerCase() === (expedition.destination || '').toLowerCase()
  )

  let inventoryScore = 100
  const stockoutEvaluations = (stationInventory.length > 0 ? stationInventory : inventory).map((i) => ({
    item: i,
    forecast: calculateItemStockout(i),
  }))

  const criticalDeficits = stockoutEvaluations.filter((s) => s.forecast.isDeficit)
  const lowBuffers = stockoutEvaluations.filter((s) => s.forecast.risk.key === 'WARNING')

  if (criticalDeficits.length > 0) {
    inventoryScore -= criticalDeficits.length * 30
    criticalDeficits.forEach((cd) => {
      blockingIssues.push(
        `${cd.item.item_name} has critical deficit at ${cd.item.location} (${cd.forecast.daysUntilStockout}d cover vs ${cd.forecast.leadTime}d lead time).`
      )
      recommendedActions.push(`Prioritize emergency fuel/ration drop for ${cd.item.item_name}.`)
    })
  } else if (lowBuffers.length > 0) {
    inventoryScore -= lowBuffers.length * 10
  }

  inventoryScore = Math.max(0, Math.min(100, inventoryScore))

  // ------------------------------------------------------------
  // 4. WEATHER SCORE (Weight: 20%)
  // ------------------------------------------------------------
  let weatherScore = 100
  const opsWindow = weatherAssessment?.opsWindow || 'NORMAL'

  if (opsWindow === 'GROUNDED') {
    weatherScore = 15
    blockingIssues.push('Destination weather GROUNDED (severe blizzard / high wind gusts). Movement unsafe.')
    recommendedActions.push('Enforce immediate shelter-in-place; halt traverse sorties.')
  } else if (opsWindow === 'HAZARDOUS') {
    weatherScore = 50
    blockingIssues.push('Destination weather HAZARDOUS. Flight & long-range traverse suspended.')
    recommendedActions.push('Delay non-essential field movement until next satellite weather pass.')
  } else if (opsWindow === 'WATCH') {
    weatherScore = 80
  }

  // ------------------------------------------------------------
  // 5. ASSETS & MACHINERY SCORE (Weight: 15%)
  // ------------------------------------------------------------
  const locationAssets = evaluateStationAssets(assets, expedition.location_id)
  const assetScore = locationAssets.readinessScore

  if (locationAssets.overdueCount > 0) {
    blockingIssues.push(
      `${locationAssets.overdueCount} critical station asset(s) with OVERDUE maintenance at base.`
    )
    recommendedActions.push('Direct station engineering team to complete mandatory maintenance overhaul.')
  }

  // ------------------------------------------------------------
  // WEIGHTED OVERALL SCORE WITH SAFETY CONSTRAINTS
  // ------------------------------------------------------------
  let overallScore = Math.round(
    personnelScore * 0.25 +
    cargoScore * 0.2 +
    inventoryScore * 0.2 +
    weatherScore * 0.2 +
    assetScore * 0.15
  )

  // Safety override: active casualty limits maximum readiness to 65% (At Risk / Caution)
  if (emergencyPeople.length > 0) {
    overallScore = Math.min(overallScore, 65)
  }
  // Safety override: grounded weather caps readiness at 45% (Not Ready)
  if (opsWindow === 'GROUNDED') {
    overallScore = Math.min(overallScore, 45)
  }

  let classification = READINESS_LEVEL.READY
  if (overallScore < 50) {
    classification = READINESS_LEVEL.NOT_READY
  } else if (overallScore < 75) {
    classification = READINESS_LEVEL.AT_RISK
  } else if (overallScore < 90) {
    classification = READINESS_LEVEL.CAUTION
  }

  return {
    overallScore,
    classification,
    factors: {
      personnel: { score: personnelScore, weight: 25 },
      cargo: { score: cargoScore, weight: 20 },
      inventory: { score: inventoryScore, weight: 20 },
      weather: { score: weatherScore, weight: 20 },
      assets: { score: assetScore, weight: 15 },
    },
    blockingIssues,
    recommendedActions: Array.from(new Set(recommendedActions)),
  }
}
