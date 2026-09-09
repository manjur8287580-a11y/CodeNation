/**
 * STOCKOUT ENGINE
 * ===============
 * Pure deterministic rule-based calculation for polar inventory logistics.
 *
 * FORMULA:
 *   daysUntilStockout = currentStock / averageDailyConsumption
 *
 * RISK EVALUATION:
 *   - CRITICAL SHORTAGE: daysUntilStockout <= resupplyLeadTime
 *     (The item will run out BEFORE a resupply can physically arrive!)
 *   - LOW BUFFER: daysUntilStockout <= resupplyLeadTime * 1.5
 *     (Margin of safety is tight; vulnerable to weather delays)
 *   - ADEQUATE: daysUntilStockout > resupplyLeadTime * 1.5
 *   - SURPLUS: daysUntilStockout > 90 days
 *
 * NOTE: This is a transparent rule-based calculation engine. No black-box AI.
 */

export const STOCKOUT_RISK = {
  CRITICAL: {
    key: 'CRITICAL',
    label: 'Critical Shortage Risk',
    tone: 'critical',
    description: 'Will stockout before scheduled resupply can arrive.',
  },
  WARNING: {
    key: 'WARNING',
    label: 'Low Buffer Warning',
    tone: 'warn',
    description: 'Operating on thin reserve buffer; vulnerable to weather delays.',
  },
  ADEQUATE: {
    key: 'ADEQUATE',
    label: 'Adequate Reserve',
    tone: 'ok',
    description: 'Stock comfortably covers operational window past resupply lead time.',
  },
  SURPLUS: {
    key: 'SURPLUS',
    label: 'Surplus Stock',
    tone: 'info',
    description: 'Cover exceeds 90 days of normal operations.',
  },
}

/**
 * Calculates stockout metrics for a single inventory item.
 *
 * @param {Object} item - Inventory item
 * @param {number} item.quantity - Current on-hand quantity
 * @param {number} item.minimum_quantity - Safety buffer threshold
 * @param {number} [item.average_daily_consumption] - Daily burn rate (units/day)
 * @param {number} [item.lead_time_days] - Delivery transit lead time (days)
 * @param {number} [item.incoming_quantity] - Units currently in transit
 * @returns {Object} Forecast details
 */
export function calculateItemStockout(item) {
  const stock = Math.max(0, Number(item.quantity) || 0)
  const minimum = Math.max(0, Number(item.minimum_quantity) || 0)
  const dailyBurn = Number(item.average_daily_consumption) || 0
  const leadTime = Number(item.lead_time_days) || 7 // Default 7 days polar transit window
  const incoming = Number(item.incoming_quantity) || 0

  if (stock === 0) {
    return {
      daysUntilStockout: 0,
      stockoutDate: new Date().toISOString(),
      risk: STOCKOUT_RISK.CRITICAL,
      leadTime,
      leadTimeDeficitDays: leadTime,
      isDeficit: true,
      burnRatePerDay: dailyBurn,
      projectedWithIncoming: incoming > 0 && dailyBurn > 0 ? Number((incoming / dailyBurn).toFixed(1)) : 0,
      summary: `Stock exhausted! Resupply lead time is ${leadTime} days. Immediate airlift required.`,
    }
  }

  // If daily burn rate is not defined, estimate based on minimum quantity / 14 days
  const effectiveBurn = dailyBurn > 0 ? dailyBurn : Number((minimum / 14).toFixed(2)) || 1
  const daysUntilStockout = Number((stock / effectiveBurn).toFixed(1))
  const deficitDays = Number((leadTime - daysUntilStockout).toFixed(1))

  const stockoutDate = new Date(Date.now() + daysUntilStockout * 86_400_000).toISOString()

  let risk = STOCKOUT_RISK.ADEQUATE
  if (daysUntilStockout <= leadTime) {
    risk = STOCKOUT_RISK.CRITICAL
  } else if (daysUntilStockout <= leadTime * 1.5) {
    risk = STOCKOUT_RISK.WARNING
  } else if (daysUntilStockout > 90) {
    risk = STOCKOUT_RISK.SURPLUS
  }

  const isDeficit = daysUntilStockout <= leadTime

  let summary = `${daysUntilStockout} days of cover remaining at ${effectiveBurn} ${item.unit || 'units'}/day.`
  if (isDeficit) {
    summary = `CRITICAL DEFICIT: Run-out projected in ${daysUntilStockout}d, but resupply takes ${leadTime}d (deficit of ${deficitDays}d)!`
  }

  return {
    daysUntilStockout,
    stockoutDate,
    risk,
    leadTime,
    leadTimeDeficitDays: isDeficit ? deficitDays : 0,
    isDeficit,
    burnRatePerDay: effectiveBurn,
    incomingQuantity: incoming,
    daysCoverWithIncoming:
      incoming > 0
        ? Number(((stock + incoming) / effectiveBurn).toFixed(1))
        : daysUntilStockout,
    summary,
  }
}

/**
 * Calculates station-wide or category-wide inventory risk summaries.
 *
 * @param {Array} inventoryItems
 * @param {Array} cargoInTransit - Active consignments to factor in incoming stock
 * @returns {Object} Aggregated stockout diagnostics
 */
export function calculateInventoryStockoutOverview(inventoryItems = [], cargoInTransit = []) {
  // Map inbound cargo to matching inventory items by destination & item name
  const incomingMap = {}
  cargoInTransit.forEach((c) => {
    if (c.status !== 'ARRIVED' && c.status !== 'DELIVERED') {
      const key = `${c.destination}::${c.item_name}`.toLowerCase()
      incomingMap[key] = (incomingMap[key] || 0) + (Number(c.quantity) || 0)
    }
  })

  const evaluated = inventoryItems.map((item) => {
    const key = `${item.location}::${item.item_name}`.toLowerCase()
    const incoming = incomingMap[key] || 0
    return {
      ...item,
      forecast: calculateItemStockout({ ...item, incoming_quantity: incoming }),
    }
  })

  const criticalDeficits = evaluated.filter((i) => i.forecast.isDeficit)
  const lowBuffers = evaluated.filter(
    (i) => i.forecast.risk.key === 'WARNING'
  )

  const minimumCoverDays = evaluated.reduce((min, i) => {
    return Math.min(min, i.forecast.daysUntilStockout)
  }, Infinity)

  return {
    items: evaluated,
    criticalCount: criticalDeficits.length,
    warningCount: lowBuffers.length,
    criticalDeficits,
    minimumCoverDays: Number.isFinite(minimumCoverDays) ? minimumCoverDays : 0,
  }
}
