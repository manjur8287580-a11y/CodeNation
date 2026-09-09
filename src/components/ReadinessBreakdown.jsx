/**
 * READINESS BREAKDOWN COMPONENT
 * =============================
 * Renders multi-factor deterministic readiness breakdown:
 * - Overall percentage and classification badge
 * - 5 Factor bars: Personnel (25%), Cargo (20%), Inventory (20%), Weather (20%), Assets (15%)
 * - Explicit blocking issues (why it is at risk)
 * - Concrete recommended actions (what commander should do next)
 */

import { AlertCircle, AlertTriangle, CheckCircle2, ChevronRight, Compass, ShieldCheck } from 'lucide-react'
import Badge from './Badge'

export default function ReadinessBreakdown({ readiness, expeditionName, showActions = true }) {
  if (!readiness) return null

  const { overallScore, classification, factors, blockingIssues, recommendedActions } = readiness

  const factorConfig = [
    { key: 'personnel', label: 'Personnel & Safety', weight: '25%' },
    { key: 'cargo', label: 'Cargo & Resupply', weight: '20%' },
    { key: 'inventory', label: 'Fuel & Stockout', weight: '20%' },
    { key: 'weather', label: 'Weather Window', weight: '20%' },
    { key: 'assets', label: 'Machinery & Power', weight: '15%' },
  ]

  const getBarColor = (score) => {
    if (score >= 90) return 'var(--green)'
    if (score >= 75) return 'var(--amber)'
    if (score >= 50) return 'var(--orange)'
    return 'var(--red)'
  }

  return (
    <div className="rounded border p-4" style={{ borderColor: 'var(--line)', background: 'var(--navy-900)' }}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--line)' }}>
        <div>
          <div className="eyebrow">Mission Readiness Engine</div>
          <h4 className="font-display text-[16px] font-semibold text-hi">
            {expeditionName ? `${expeditionName} Readiness` : 'Operational Readiness'}
          </h4>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <span
              className="font-display text-[26px] font-bold leading-none"
              style={{ color: getBarColor(overallScore) }}
            >
              {overallScore}%
            </span>
          </div>
          <Badge label={classification.label} tone={classification.tone} />
        </div>
      </div>

      {/* 5 Factors Breakdown */}
      <div className="mt-3 space-y-2">
        {factorConfig.map(({ key, label, weight }) => {
          const factor = factors[key] || { score: 100 }
          const barColor = getBarColor(factor.score)
          return (
            <div key={key}>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-mid">
                  {label} <span className="text-low">({weight})</span>
                </span>
                <span className="mono font-semibold" style={{ color: barColor }}>
                  {factor.score}%
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-[var(--navy-750)]">
                <div
                  className="h-full transition-all duration-300"
                  style={{ width: `${factor.score}%`, backgroundColor: barColor }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Blocking Issues */}
      {blockingIssues && blockingIssues.length > 0 && (
        <div className="mt-4 rounded border border-[var(--red)]/30 bg-[var(--red)]/10 p-2.5 text-[11.5px]">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--red)]">
            <AlertTriangle size={13} />
            <span>Blocking Impediments Detected ({blockingIssues.length})</span>
          </div>
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-hi">
            {blockingIssues.map((issue, idx) => (
              <li key={idx} className="leading-snug">{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Recommended Commander Actions */}
      {showActions && recommendedActions && recommendedActions.length > 0 && (
        <div className="mt-3 rounded border border-[var(--ice)]/30 bg-[var(--ice)]/10 p-2.5 text-[11.5px]">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--ice)]">
            <ShieldCheck size={13} />
            <span>Recommended Commander Actions</span>
          </div>
          <ul className="mt-1.5 space-y-1 text-hi">
            {recommendedActions.map((action, idx) => (
              <li key={idx} className="flex items-start gap-1.5 leading-snug">
                <span className="text-[var(--ice)] font-bold">›</span>
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
