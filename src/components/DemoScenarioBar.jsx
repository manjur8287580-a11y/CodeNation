/**
 * DEMO SCENARIO BAR
 * =================
 * Interactive hackathon evaluator controller allowing instant, deterministic
 * execution of multi-module operational cascade scenarios.
 */

import { useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudSnow,
  Fuel,
  Play,
  RotateCcw,
  Siren,
  Truck,
  Zap,
} from 'lucide-react'
import { useData } from '../store/DataContext'

export default function DemoScenarioBar() {
  const { runDemoScenario } = useData()
  const [activeScenario, setActiveScenario] = useState(null)
  const [expanded, setExpanded] = useState(true)

  const scenarios = [
    {
      key: 'MEDICAL_EMERGENCY',
      label: 'Medical Casualty',
      desc: 'Declare fracture on traverse route (P-007) -> Cascade to Map, Readiness & Alert',
      icon: Siren,
      tone: 'var(--red)',
    },
    {
      key: 'FUEL_SHORTAGE',
      label: 'Fuel Shortage',
      desc: 'Drop Maitri Diesel to 850L -> 2.6d cover vs 14d lead time -> Critical Deficit Alert',
      icon: Fuel,
      tone: 'var(--orange)',
    },
    {
      key: 'EXTREME_WEATHER',
      label: 'Bharati Blizzard',
      desc: 'Severe 112 km/h blizzard -> Station GROUNDED -> Field sorties halted',
      icon: CloudSnow,
      tone: 'var(--ice)',
    },
    {
      key: 'CARGO_DELAY',
      label: 'Cargo Delay',
      desc: 'Novo whiteout grounds Generator Spares -> Expedition power risk raised',
      icon: Truck,
      tone: 'var(--amber)',
    },
  ]

  const handleTrigger = (key) => {
    setActiveScenario(key)
    runDemoScenario(key)
  }

  const handleReset = () => {
    setActiveScenario(null)
    runDemoScenario('NOMINAL_RESET')
  }

  return (
    <div
      className="mb-4 rounded border px-3.5 py-2.5 transition-all bg-[var(--navy-900)] shadow-[0_2px_12px_rgba(0,0,0,0.4)]"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-5 w-5 items-center justify-center rounded bg-[var(--ice-dim)]/20 text-[var(--ice)]">
            <Zap size={13} />
          </div>
          <span className="font-display text-[12px] font-bold tracking-wider text-hi uppercase">
            Interactive Operational Scenarios · SIH 2026 Live Evaluation
          </span>
          <span className="hidden sm:inline-block rounded bg-[var(--navy-800)] px-1.5 py-0.5 font-mono text-[9px] text-low border border-[var(--line)]">
            DETERMINISTIC CASCADE
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--navy-850)] px-2 py-1 font-mono text-[10.5px] font-semibold text-mid hover:border-[var(--ice)] hover:text-hi transition-colors"
            title="Reset telemetry to nominal baseline"
          >
            <RotateCcw size={11} /> Reset Baseline
          </button>
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="rounded p-1 text-low hover:bg-[var(--navy-800)] hover:text-hi transition-colors"
            aria-label="Toggle demo bar"
          >
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {scenarios.map((sc) => {
            const Icon = sc.icon
            const isSelected = activeScenario === sc.key
            return (
              <button
                key={sc.key}
                type="button"
                onClick={() => handleTrigger(sc.key)}
                className={`group flex flex-col items-start rounded border p-2.5 text-left transition-all hover:border-[var(--ice)] ${
                  isSelected ? 'shadow-[0_0_12px_rgba(14,165,233,0.15)]' : ''
                }`}
                style={{
                  borderColor: isSelected ? sc.tone : 'var(--line)',
                  background: isSelected ? 'var(--navy-800)' : 'var(--navy-850)',
                }}
              >
                <div className="flex items-center justify-between w-full text-[12px] font-semibold text-hi">
                  <div className="flex items-center gap-1.5">
                    <Icon size={13} style={{ color: sc.tone }} />
                    <span className="group-hover:text-[var(--ice)] transition-colors">{sc.label}</span>
                  </div>
                  {isSelected && (
                    <span className="rounded bg-[var(--ice)]/20 px-1.5 py-0.2 font-mono text-[9px] font-bold uppercase text-[var(--ice)]">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[10.5px] leading-snug text-low group-hover:text-mid transition-colors">{sc.desc}</p>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
