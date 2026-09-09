/**
 * CARGO LIFECYCLE ENGINE
 * ======================
 * Deterministic state machine governing polar cargo consignments, chain of custody,
 * and automated reconciliation with station inventory.
 *
 * LIFECYCLE PIPELINE:
 *   PLANNED -> PACKED -> DISPATCHED -> IN_TRANSIT -> AT_HUB -> AT_STATION -> DELIVERED
 *
 * EXCEPTION STATE:
 *   DELAYED (can branch from any active stage with delay_reason, and resume back).
 *
 * INTEGRATION RULE:
 *   When a consignment is marked DELIVERED at a destination station, the engine
 *   reconciles incoming stock into available station inventory exactly once.
 */

export const CARGO_STAGES = [
  'PLANNED',
  'PACKED',
  'DISPATCHED',
  'IN_TRANSIT',
  'AT_HUB',
  'AT_STATION',
  'DELIVERED',
]

export const ALLOWED_TRANSITIONS = {
  PLANNED: ['PACKED', 'DELAYED'],
  PACKED: ['DISPATCHED', 'DELAYED'],
  DISPATCHED: ['IN_TRANSIT', 'DELAYED'],
  IN_TRANSIT: ['AT_HUB', 'AT_STATION', 'DELAYED'],
  AT_HUB: ['IN_TRANSIT', 'AT_STATION', 'DELAYED'],
  AT_STATION: ['DELIVERED', 'DELAYED'],
  DELAYED: ['PACKED', 'DISPATCHED', 'IN_TRANSIT', 'AT_HUB', 'AT_STATION', 'DELIVERED'],
  DELIVERED: [], // Terminal state
}

/**
 * Checks if a proposed status transition is permitted.
 */
export function canTransitionCargo(currentStatus, nextStatus) {
  if (currentStatus === nextStatus) return true
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || []
  return allowed.includes(nextStatus)
}

/**
 * Returns the numerical progress index (0 to 100) of a cargo status.
 */
export function getCargoProgressPercent(status) {
  switch (status) {
    case 'PLANNED':
      return 10
    case 'PACKED':
      return 25
    case 'DISPATCHED':
      return 40
    case 'IN_TRANSIT':
      return 60
    case 'AT_HUB':
      return 75
    case 'AT_STATION':
      return 90
    case 'DELIVERED':
      return 100
    case 'DELAYED':
      return 50
    default:
      return 0
  }
}

/**
 * Evaluates the next recommended operational action for a consignment.
 */
export function getNextCargoAction(cargo) {
  switch (cargo.status) {
    case 'PLANNED':
      return { nextStatus: 'PACKED', label: 'Pack & Weigh Manifest' }
    case 'PACKED':
      return { nextStatus: 'DISPATCHED', label: 'Dispatch from Origin' }
    case 'DISPATCHED':
      return { nextStatus: 'IN_TRANSIT', label: 'Confirm In Transit' }
    case 'IN_TRANSIT':
      return { nextStatus: 'AT_STATION', label: 'Log Arrival at Station' }
    case 'AT_HUB':
      return { nextStatus: 'AT_STATION', label: 'Transfer to Station' }
    case 'AT_STATION':
      return { nextStatus: 'DELIVERED', label: 'Accept & Stock In' }
    case 'DELAYED':
      return { nextStatus: 'IN_TRANSIT', label: 'Resume Transit' }
    default:
      return null
  }
}

/**
 * Reconciles cargo delivery into station inventory.
 *
 * @param {Object} cargoItem - Consignment being delivered
 * @param {Array} inventoryList - Current inventory array
 * @returns {Object} { updatedInventory, affectedItem, reconciled: boolean }
 */
export function reconcileCargoDelivery(cargoItem, inventoryList = []) {
  if (cargoItem.reconciled_with_inventory) {
    return { updatedInventory: inventoryList, affectedItem: null, reconciled: false }
  }

  const destination = (cargoItem.destination || '').trim().toLowerCase()
  const cargoName = (cargoItem.item_name || '').trim().toLowerCase()
  const cargoCategory = (cargoItem.category || '').trim().toLowerCase()
  const quantityToAdd = Number(cargoItem.quantity) || 0

  let matchedIndex = -1

  // 1. First attempt exact station + name match
  matchedIndex = inventoryList.findIndex((item) => {
    const locMatch = (item.location || '').trim().toLowerCase() === destination
    const nameMatch = (item.item_name || '').trim().toLowerCase() === cargoName
    return locMatch && nameMatch
  })

  // 2. Fallback to station + category match if exact name isn't identical
  if (matchedIndex === -1) {
    matchedIndex = inventoryList.findIndex((item) => {
      const locMatch = (item.location || '').trim().toLowerCase() === destination
      const catMatch = (item.category || '').trim().toLowerCase() === cargoCategory
      return locMatch && catMatch
    })
  }

  if (matchedIndex === -1) {
    // Create new inventory row if none existed at that station
    const newItem = {
      id: `I-${Date.now().toString().slice(-4)}`,
      item_name: cargoItem.item_name,
      category: cargoItem.category || 'General',
      quantity: quantityToAdd,
      minimum_quantity: Math.max(1, Math.round(quantityToAdd * 0.25)),
      unit: cargoItem.unit || 'units',
      location: cargoItem.destination,
      condition: 'GOOD',
      average_daily_consumption: Number((quantityToAdd / 30).toFixed(1)) || 1,
      lead_time_days: 14,
      updated_at: new Date().toISOString(),
    }
    return {
      updatedInventory: [...inventoryList, newItem],
      affectedItem: newItem,
      reconciled: true,
    }
  }

  const existing = inventoryList[matchedIndex]
  const updatedItem = {
    ...existing,
    quantity: Number(existing.quantity || 0) + quantityToAdd,
    updated_at: new Date().toISOString(),
  }

  const updatedInventory = [...inventoryList]
  updatedInventory[matchedIndex] = updatedItem

  return {
    updatedInventory,
    affectedItem: updatedItem,
    reconciled: true,
  }
}
