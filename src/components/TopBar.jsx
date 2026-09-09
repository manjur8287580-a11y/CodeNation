/**
 * TOPBAR — the strip across the top of every page.
 *
 * Holds the page title, a live UTC clock (polar operations run on UTC,
 * not local time), and a red pill showing how many things currently need
 * attention. That pill is counted from the shared data, so it changes by
 * itself the moment anything anywhere changes.
 */

import { useEffect, useState } from 'react'
import { AlertTriangle, Menu } from 'lucide-react'
import { formatUtcClock } from '../lib/format'
import { useData } from '../store/DataContext'
import OfflineIndicator from './OfflineIndicator'

export default function TopBar({ title, blurb, onMenuClick, onAlertClick }) {
  const { stats } = useData()

  /* A clock that actually ticks. setInterval updates it once a second and
     the cleanup function stops it when the component goes away — leaving
     that out is one of the classic React memory leaks. */
  const [clock, setClock] = useState(() => formatUtcClock())
  useEffect(() => {
    const timer = setInterval(() => setClock(formatUtcClock()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <header
      className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b bg-[var(--navy-900)]/90 px-4 py-2.5 backdrop-blur-md sm:px-6"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* Hamburger — only shown on small screens. */}
        <button
          type="button"
          onClick={onMenuClick}
          className="shrink-0 rounded p-1.5 text-mid hover:bg-[var(--navy-800)] hover:text-hi lg:hidden transition-colors"
          aria-label="Open navigation"
        >
          <Menu size={19} />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="page-title truncate text-[17px] sm:text-[19px]">{title}</h1>
            <span className="hidden md:inline-flex items-center gap-1 rounded border border-[var(--ice-dim)]/40 bg-[var(--ice-dim)]/10 px-1.5 py-0.5 text-[9px] font-mono font-bold tracking-wider text-[var(--ice)]">
              PS 26062
            </span>
          </div>
          {blurb && <p className="page-blurb hidden truncate md:block text-[11.5px]">{blurb}</p>}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* Offline and data provenance indicator */}
        <div className="hidden xl:block">
          <OfflineIndicator />
        </div>

        {/* Alert pill. Only appears when there is genuinely something open. */}
        {stats.criticalAlerts > 0 && (
          <button
            type="button"
            onClick={onAlertClick}
            className="flex items-center gap-1.5 rounded border border-[var(--red)]/50 bg-[var(--red)]/15 px-2.5 py-1 text-[11px] font-mono font-bold text-[var(--red)] hover:bg-[var(--red)]/25 transition-all shadow-[0_0_12px_rgba(239,68,68,0.2)]"
            title="Go to Emergency Response"
          >
            <AlertTriangle size={13} strokeWidth={2.5} className="pulse" />
            <span className="hidden sm:inline uppercase tracking-wider">
              {stats.criticalAlerts} Critical Alert{stats.criticalAlerts === 1 ? '' : 's'}
            </span>
            <span className="sm:hidden">{stats.criticalAlerts}</span>
          </button>
        )}

        {/* UTC Live Mission clock. */}
        <div className="flex items-center gap-2 rounded border border-[var(--line)] bg-[var(--navy-950)] px-2.5 py-1 text-right">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--green)] shadow-[0_0_6px_var(--green)] animate-pulse" />
          <div>
            <div className="text-[8.5px] uppercase font-bold tracking-[0.14em] text-low leading-none">
              UTC Mission Time
            </div>
            <div className="mono text-[12px] font-semibold text-hi leading-tight tracking-wide mt-0.5">
              {clock}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
