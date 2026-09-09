/**
 * ALERT ENGINE
 * ============
 * Centralized rule-based operational alert generator.
 *
 * Scans all domain models (emergencies, inventory, cargo, weather, assets, expeditions)
 * and generates actionable priority-ranked operational alerts.
 */

export const ALERT_SEVERITY = {
  CRITICAL: { label: 'Critical', tone: 'critical', rank: 0 },
  WARNING: { label: 'Warning', tone: 'warn', rank: 1 },
  INFO: { label: 'Info', tone: 'info', rank: 2 },
}

export function generateSystemAlerts({
  emergencies = [],
  inventory = [],
  cargo = [],
  expeditions = [],
  assets = [],
  weatherByStation = {},
  readinessByExpedition = {},
}) {
  const alerts = []

  // 1. ACTIVE EMERGENCIES (Critical)
  emergencies
    .filter((e) => e.status !== 'RESOLVED')
    .forEach((e) => {
      alerts.push({
        id: `alert-emg-${e.id}`,
        severity: e.severity === 'LOW' ? 'WARNING' : 'CRITICAL',
        title: `${e.type.replace(/_/g, ' ')} declared at ${e.location}`,
        description: e.description,
        source: 'EMERGENCY',
        entityId: e.id,
        location: e.location,
        timestamp: e.reported_at,
        action:
          e.status === 'ACTIVE'
            ? 'Acknowledge incident and deploy station response team immediately.'
            : 'Coordinate with response team to evacuate casualty or resolve.',
      })
    })

  // 2. INVENTORY DEFICITS (Critical & Warning)
  inventory.forEach((item) => {
    const qty = Number(item.quantity) || 0
    const burn = Number(item.average_daily_consumption) || 0
    const leadTime = Number(item.lead_time_days) || 7

    if (qty === 0) {
      alerts.push({
        id: `alert-inv-zero-${item.id}`,
        severity: 'CRITICAL',
        title: `Out of Stock: ${item.item_name}`,
        description: `Zero quantity remaining at ${item.location}. Resupply lead time is ${leadTime} days.`,
        source: 'INVENTORY',
        entityId: item.id,
        location: item.location,
        timestamp: item.updated_at || new Date().toISOString(),
        action: `Initiate priority emergency resupply corridor for ${item.item_name}.`,
      })
    } else if (burn > 0) {
      const days = qty / burn
      if (days <= leadTime) {
        alerts.push({
          id: `alert-inv-deficit-${item.id}`,
          severity: 'CRITICAL',
          title: `Imminent Stockout: ${item.item_name}`,
          description: `${days.toFixed(1)} days of cover remaining at ${item.location}, but resupply takes ${leadTime} days!`,
          source: 'INVENTORY',
          entityId: item.id,
          location: item.location,
          timestamp: item.updated_at || new Date().toISOString(),
          action: `Expedite fuel/cargo delivery to prevent complete depot exhaustion.`,
        })
      } else if (days <= leadTime * 1.5) {
        alerts.push({
          id: `alert-inv-warn-${item.id}`,
          severity: 'WARNING',
          title: `Low Reserve Buffer: ${item.item_name}`,
          description: `${days.toFixed(1)} days of cover at ${item.location}. Operating on tight margins.`,
          source: 'INVENTORY',
          entityId: item.id,
          location: item.location,
          timestamp: item.updated_at || new Date().toISOString(),
          action: `Review station consumption rate and stage replenishment.`,
        })
      }
    }
  })

  // 3. CARGO DELAYS (Warning & Critical)
  cargo
    .filter((c) => c.status === 'DELAYED')
    .forEach((c) => {
      alerts.push({
        id: `alert-crg-${c.id}`,
        severity: c.priority === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
        title: `Cargo Consignment Delayed: ${c.item_name}`,
        description: `${c.delay_reason || 'Delayed en route to destination.'} (Dest: ${c.destination})`,
        source: 'CARGO',
        entityId: c.id,
        location: c.destination,
        timestamp: c.created_at || new Date().toISOString(),
        action: 'Review transport manifest and evaluate alternative rotary or traverse route.',
      })
    })

  // 4. EXPEDITION READINESS IMPAIRMENTS (Critical & Warning)
  expeditions
    .filter((exp) => exp.status === 'ACTIVE')
    .forEach((exp) => {
      const readiness = readinessByExpedition[exp.id]
      if (readiness) {
        if (readiness.classification.key === 'NOT_READY') {
          alerts.push({
            id: `alert-exp-blocked-${exp.id}`,
            severity: 'CRITICAL',
            title: `Expedition Blocked: ${exp.name}`,
            description: `Readiness score dropped to ${readiness.overallScore}%: ${readiness.blockingIssues[0] || 'Multiple critical dependencies failed.'}`,
            source: 'EXPEDITION',
            entityId: exp.id,
            location: exp.destination,
            timestamp: new Date().toISOString(),
            action: readiness.recommendedActions[0] || 'Hold mission sorties pending risk remediation.',
          })
        } else if (readiness.classification.key === 'AT_RISK') {
          alerts.push({
            id: `alert-exp-risk-${exp.id}`,
            severity: 'WARNING',
            title: `Expedition At Risk: ${exp.name}`,
            description: `Readiness at ${readiness.overallScore}%. ${readiness.blockingIssues[0] || 'Impending supply or weather bottleneck.'}`,
            source: 'EXPEDITION',
            entityId: exp.id,
            location: exp.destination,
            timestamp: new Date().toISOString(),
            action: readiness.recommendedActions[0] || 'Monitor field telemetry closely.',
          })
        }
      }
    })

  // 5. ASSET MAINTENANCE OVERDUE (Critical & Warning)
  assets.forEach((asset) => {
    const hours = Number(asset.operating_hours) || 0
    const threshold = Number(asset.maintenance_threshold) || 500
    if (asset.operational_status === 'OUT_OF_SERVICE') {
      alerts.push({
        id: `alert-asset-down-${asset.id}`,
        severity: 'CRITICAL',
        title: `Asset Locked Out: ${asset.name}`,
        description: `Equipment out of service at ${asset.location_id}. Condition: ${asset.condition}.`,
        source: 'ASSETS',
        entityId: asset.id,
        location: asset.location_id,
        timestamp: new Date().toISOString(),
        action: 'Deploy station mechanic to conduct emergency repair.',
      })
    } else if (hours >= threshold) {
      alerts.push({
        id: `alert-asset-overdue-${asset.id}`,
        severity: 'CRITICAL',
        title: `Maintenance Overdue: ${asset.name}`,
        description: `Exceeded service limit by ${(hours - threshold).toFixed(1)} operating hours at ${asset.location_id}.`,
        source: 'ASSETS',
        entityId: asset.id,
        location: asset.location_id,
        timestamp: new Date().toISOString(),
        action: 'Schedule immediate maintenance overhaul before next run cycle.',
      })
    }
  })

  // Sort alerts: CRITICAL first, then WARNING, then INFO; newest first
  return alerts.sort((a, b) => {
    const rankA = ALERT_SEVERITY[a.severity]?.rank ?? 3
    const rankB = ALERT_SEVERITY[b.severity]?.rank ?? 3
    if (rankA !== rankB) return rankA - rankB
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  })
}
