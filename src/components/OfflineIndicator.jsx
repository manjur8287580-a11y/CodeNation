/**
 * OFFLINE & DATA PROVENANCE INDICATOR
 * ====================================
 * Renders connectivity status (ONLINE / OFFLINE / SYNCING),
 * last sync timestamp, and transparent data provenance badges.
 */

import { Cloud, CloudOff, Database, Radio, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { useData, DATA_SOURCE } from '../store/DataContext'
import { timeAgo } from '../lib/format'

export default function OfflineIndicator() {
  const { isOnline, lastSyncTime, pendingSyncCount, source } = useData()

  const onDatabase = source === DATA_SOURCE.SUPABASE

  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] mono">
      {/* Network Connectivity */}
      <div
        className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 border ${
          isOnline
            ? 'border-[var(--green)]/30 bg-[var(--green)]/10 text-[var(--green)]'
            : 'border-[var(--amber)]/40 bg-[var(--amber)]/15 text-[var(--amber)]'
        }`}
        title={isOnline ? 'Active Internet link available' : 'Local terminal mode — changes persisted locally'}
      >
        {isOnline ? <Wifi size={11} strokeWidth={2.5} /> : <WifiOff size={11} strokeWidth={2.5} />}
        <span className="font-semibold uppercase">{isOnline ? 'Online' : 'Offline Mode'}</span>
      </div>

      {/* Data Source Provenance */}
      <div
        className="flex items-center gap-1.5 rounded-full px-2 py-0.5 border border-[var(--line)] bg-[var(--navy-800)] text-mid"
        title={onDatabase ? 'Persisting to remote Supabase cluster' : 'High-fidelity simulated polar operational seed'}
      >
        <Database size={10} className={onDatabase ? 'text-[var(--ice)]' : 'text-low'} />
        <span>{onDatabase ? 'DB Connected' : 'Simulated Data'}</span>
      </div>

      {/* Sync Status */}
      <span className="hidden sm:inline text-low">
        Synced {timeAgo(lastSyncTime)}
      </span>
    </div>
  )
}
