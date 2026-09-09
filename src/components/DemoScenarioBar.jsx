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
      className="mb-4 rounded border px-3 py-2.5 transition-all"
      style={{
        borderColor: 'var(--line)',
        background: 'linear-gradient(180deg, var(--navy-900) 0%, var(--navy-850) 100%)',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
      }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Zap size={14} className="text-[var(--ice)]" />
          <span className="font-display text-[12.5px] font-semibold tracking-wide text-hi uppercase">
            Hackathon Evaluator Scenarios (Deterministic Closed-Loop Demonstrations)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="btn btn--sm text-[11px] flex items-center gap-1 py-0.5 px-2 text-low hover:text-hi"
            title="Reset telemetry to baseline"
          >
            <RotateCcw size={11} /> Reset Baseline
          </button>
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="text-low hover:text-hi"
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
                className={`flex flex-col items-start rounded border p-2 text-left transition-all hover:border-[var(--ice)] ${
                  isSelected ? 'ring-1' : ''
                }`}
                style={{
                  borderColor: isSelected ? sc.tone : 'var(--line)',
                  background: isSelected ? 'var(--navy-800)' : 'var(--navy-900)',
                  ringColor: sc.tone,
                }}
              >
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-hi">
                  <Icon size={13} style={{ color: sc.tone }} />
                  <span>{sc.label}</span>
                  {isSelected && (
                    <span className="ml-auto text-[10px] mono uppercase text-[var(--ice)]">
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[10.5px] leading-tight text-low">{sc.desc}</p>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
