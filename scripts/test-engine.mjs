/**
 * AUTOMATED LOGIC TEST SUITE
 * ==========================
 * Tests all deterministic algorithms and business rules:
 * 1. Stockout velocity & lead-time deficit analysis
 * 2. Cargo state machine transitions
 * 3. Cargo delivery -> Inventory auto-reconciliation
 * 4. Multi-factor Mission Readiness scoring
 * 5. Asset operating hours vs maintenance threshold
 * 6. System alert engine generation
 */

import { calculateItemStockout, calculateInventoryStockoutOverview } from '../src/engines/stockoutEngine.js'
import { canTransitionCargo, reconcileCargoDelivery, getCargoProgressPercent } from '../src/engines/cargoLifecycle.js'
import { evaluateAssetMaintenance, evaluateStationAssets } from '../src/engines/maintenanceEngine.js'
import { calculateExpeditionReadiness } from '../src/engines/readinessEngine.js'
import { generateSystemAlerts } from '../src/engines/alertEngine.js'

let passed = 0
let failed = 0

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`)
    passed++
  } else {
    console.error(`  ✗ FAIL: ${message}`)
    failed++
  }
}

console.log('=== POLAR COMMAND CENTER: DETERMINISTIC ENGINE TESTS ===\n')

// ------------------------------------------------------------
// TEST 1: Stockout Calculation
// ------------------------------------------------------------
console.log('[TEST 1] Stockout Calculation & Lead-Time Analysis')
{
  // 1200L stock, 250L/day burn, 7 days lead time -> 4.8 days cover -> Deficit of 2.2 days -> Critical Shortage Risk
  const item = {
    item_name: 'Diesel Fuel',
    quantity: 1200,
    minimum_quantity: 2000,
    average_daily_consumption: 250,
    lead_time_days: 7,
    unit: 'litres',
    location: 'Maitri Station',
  }
  const result = calculateItemStockout(item)
  assert(result.daysUntilStockout === 4.8, `Expected 4.8 days of cover, got ${result.daysUntilStockout}`)
  assert(result.isDeficit === true, 'Expected lead time deficit to be true (4.8d < 7d)')
  assert(result.leadTimeDeficitDays === 2.2, `Expected 2.2 days deficit, got ${result.leadTimeDeficitDays}`)
  assert(result.risk.key === 'CRITICAL', `Expected CRITICAL risk, got ${result.risk.key}`)
}

// ------------------------------------------------------------
// TEST 2: Cargo State Machine
// ------------------------------------------------------------
console.log('\n[TEST 2] Cargo Lifecycle State Machine')
{
  assert(canTransitionCargo('PLANNED', 'PACKED') === true, 'PLANNED -> PACKED should be allowed')
  assert(canTransitionCargo('PACKED', 'DISPATCHED') === true, 'PACKED -> DISPATCHED should be allowed')
  assert(canTransitionCargo('DISPATCHED', 'IN_TRANSIT') === true, 'DISPATCHED -> IN_TRANSIT should be allowed')
  assert(canTransitionCargo('IN_TRANSIT', 'AT_STATION') === true, 'IN_TRANSIT -> AT_STATION should be allowed')
  assert(canTransitionCargo('AT_STATION', 'DELIVERED') === true, 'AT_STATION -> DELIVERED should be allowed')
  assert(canTransitionCargo('PLANNED', 'DELIVERED') === false, 'PLANNED -> DELIVERED directly should be BLOCKED')
  assert(canTransitionCargo('IN_TRANSIT', 'DELAYED') === true, 'IN_TRANSIT -> DELAYED should be allowed')
}

// ------------------------------------------------------------
// TEST 3: Cargo Delivery -> Inventory Reconciliation
// ------------------------------------------------------------
console.log('\n[TEST 3] Cargo Delivery -> Inventory Reconciliation')
{
  const initialInventory = [
    { id: 'I-001', item_name: 'Medical Kits', location: 'Maitri Station', quantity: 18 },
    { id: 'I-002', item_name: 'Diesel Fuel', location: 'Maitri Station', quantity: 1000 },
  ]
  const consignment = {
    id: 'C-101',
    item_name: 'Diesel Fuel',
    destination: 'Maitri Station',
    quantity: 5000,
    status: 'DELIVERED',
  }

  const { updatedInventory, affectedItem, reconciled } = reconcileCargoDelivery(consignment, initialInventory)
  assert(reconciled === true, 'Expected reconciliation to succeed')
  assert(affectedItem.quantity === 6000, `Expected inventory to increase from 1000 to 6000, got ${affectedItem.quantity}`)

  // Verify idempotency (should not double count if already marked reconciled)
  const secondPass = reconcileCargoDelivery({ ...consignment, reconciled_with_inventory: true }, updatedInventory)
  assert(secondPass.reconciled === false, 'Expected second pass to be ignored (idempotent)')
  assert(secondPass.updatedInventory.find(i => i.id === 'I-002').quantity === 6000, 'Quantity remains 6000')
}

// ------------------------------------------------------------
// TEST 4: Asset Maintenance Threshold
// ------------------------------------------------------------
console.log('\n[TEST 4] Asset Maintenance Evaluation')
{
  const assetDue = {
    id: 'AST-101',
    name: 'Generator G-1',
    operating_hours: 742,
    maintenance_threshold: 750,
    operational_status: 'OPERATIONAL',
  }
  const evalDue = evaluateAssetMaintenance(assetDue)
  assert(evalDue.isDueSoon === true, 'Expected 8 hrs remaining to trigger isDueSoon')
  assert(evalDue.statusKey === 'MAINTENANCE_DUE', `Expected MAINTENANCE_DUE, got ${evalDue.statusKey}`)

  const assetOverdue = {
    id: 'AST-201',
    name: 'Power Module 1',
    operating_hours: 765,
    maintenance_threshold: 750,
  }
  const evalOverdue = evaluateAssetMaintenance(assetOverdue)
  assert(evalOverdue.isOverdue === true, 'Expected 765 > 750 to trigger isOverdue')
  assert(evalOverdue.statusKey === 'MAINTENANCE_OVERDUE', `Expected MAINTENANCE_OVERDUE, got ${evalOverdue.statusKey}`)
}

// ------------------------------------------------------------
// TEST 5: Expedition Mission Readiness Calculation
// ------------------------------------------------------------
console.log('\n[TEST 5] Expedition Mission Readiness Engine')
{
  const nominalExp = { id: 'EXP-001', name: 'Alpha', destination: 'Maitri Station', location_id: 'LOC-MAITRI' }
  const personnel = [{ id: 'P-001', expedition_id: 'EXP-001', status: 'ACTIVE' }]
  const cargo = [{ id: 'C-001', expedition_id: 'EXP-001', status: 'ARRIVED' }]
  const inventory = [{ item_name: 'Fuel', location: 'Maitri Station', quantity: 10000, average_daily_consumption: 100, lead_time_days: 7 }]
  const assets = [{ location_id: 'LOC-MAITRI', operating_hours: 100, maintenance_threshold: 500, operational_status: 'OPERATIONAL' }]

  const nominalResult = calculateExpeditionReadiness({
    expedition: nominalExp,
    personnel,
    cargo,
    inventory,
    emergencies: [],
    weatherAssessment: { opsWindow: 'NORMAL' },
    assets,
  })
  assert(nominalResult.overallScore >= 90, `Nominal expedition should be >= 90%, got ${nominalResult.overallScore}%`)
  assert(nominalResult.classification.key === 'READY', `Expected READY classification, got ${nominalResult.classification.key}`)

  // Introduce an emergency casualty into the expedition
  const emergencyPersonnel = [{ id: 'P-001', expedition_id: 'EXP-001', status: 'EMERGENCY', name: 'Dr. Arjun' }]
  const impairedResult = calculateExpeditionReadiness({
    expedition: nominalExp,
    personnel: emergencyPersonnel,
    cargo,
    inventory,
    emergencies: [{ id: 'INC-1', expedition_id: 'EXP-001', status: 'ACTIVE' }],
    weatherAssessment: { opsWindow: 'HAZARDOUS' },
    assets,
  })
  assert(impairedResult.overallScore < 75, `Impaired expedition should degrade below 75%, got ${impairedResult.overallScore}%`)
  assert(impairedResult.blockingIssues.length > 0, 'Expected blocking issues to be populated')
  assert(impairedResult.recommendedActions.length > 0, 'Expected recommended actions to be populated')
}

// ------------------------------------------------------------
// TEST 6: Central Alert Engine
// ------------------------------------------------------------
console.log('\n[TEST 6] Central System Alert Engine')
{
  const emergencies = [{ id: 'INC-001', type: 'MEDICAL', severity: 'CRITICAL', location: 'Maitri Sector B', status: 'ACTIVE', reported_at: new Date().toISOString(), description: 'Fracture' }]
  const alerts = generateSystemAlerts({
    emergencies,
    inventory: [],
    cargo: [],
    expeditions: [],
    assets: [],
    weatherByStation: {},
    readinessByExpedition: {},
  })
  assert(alerts.length >= 1, `Expected alerts, got ${alerts.length}`)
  assert(alerts[0].severity === 'CRITICAL', `Top alert should be CRITICAL, got ${alerts[0].severity}`)
  assert(alerts[0].source === 'EMERGENCY', `Source should be EMERGENCY, got ${alerts[0].source}`)
  assert(typeof alerts[0].action === 'string' && alerts[0].action.length > 0, 'Alert should include recommended action')
}

console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===\n`)
process.exit(failed > 0 ? 1 : 0)
