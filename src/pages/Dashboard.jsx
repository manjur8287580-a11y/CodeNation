/**
 * DASHBOARD — POLAR COMMAND CENTER
 * ================================
 * Unified Polar Expedition Operations & Decision Support System.
 *
 * Core Paradigm:
 * Observe -> Understand -> Calculate -> Detect Risk -> Recommend -> Act -> Record.
 *
 * All metrics, scores, alerts, and forecasts are calculated live from the
 * single shared DataContext via deterministic calculation engines.
 */

import { useState, useMemo } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Package,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Users,
  Wrench,
} from 'lucide-react'

import Badge from '../components/Badge'
import DataTable from '../components/DataTable'
import HorizontalBarChart from '../components/HorizontalBarChart'
import Panel from '../components/Panel'
import ReadinessBreakdown from '../components/ReadinessBreakdown'
import StatCard from '../components/StatCard'
import StateBlock from '../components/StateBlock'
import { useData } from '../store/DataContext'
import { clampPercent, formatDate, timeAgo } from '../lib/format'
import {
  CARGO_STATUS,
  EMERGENCY_STATUS,
  EMERGENCY_TYPE,
  EXPEDITION_STATUS,
  PRIORITY,
  SEVERITY,
  STOCK_STATUS,
  statusColour,
  statusLabel,
  stockStatus,
} from '../lib/statuses'

/* Which colour the activity-log dot gets, per kind of event. */
const ACTIVITY_TONE = {
  EMERGENCY: 'alert',
  CARGO: 'info',
  INVENTORY: 'warn',
  PERSONNEL: 'ok',
  EXPEDITION: 'info',
  ASSETS: 'warn',
  WEATHER: 'muted',
  SYSTEM: 'info',
}

export default function Dashboard({ goTo }) {
  const {
    stats,
    expeditions,
    cargo,
    inventory,
    emergencies,
    assets,
    activityLog,
    loading,
    error,
    stockoutOverview,
    assetOverview,
    readinessByExpedition,
    systemAlerts,
    criticalAlerts,
    warningAlerts,
  } = useData()

  const [alertFilter, setAlertFilter] = useState('CRITICAL') // 'ALL' | 'CRITICAL' | 'WARNING'
  const [selectedExpeditionId, setSelectedExpeditionId] = useState(null)
  const [auditFilter, setAuditFilter] = useState('ALL') // 'ALL' | 'EMERGENCY' | 'INVENTORY' | 'CARGO' | 'ASSETS'

  const activeExpeditions = useMemo(
    () => expeditions.filter((e) => e.status === 'ACTIVE'),
    [expeditions]
  )

  // Default selected expedition for the readiness breakdown
  const activeExpeditionToDisplay = useMemo(() => {
    if (selectedExpeditionId) {
      const found = expeditions.find((e) => e.id === selectedExpeditionId)
      if (found) return found
    }
    return activeExpeditions[0] || expeditions[0] || null
  }, [selectedExpeditionId, expeditions, activeExpeditions])

  const activeReadiness = useMemo(() => {
    if (!activeExpeditionToDisplay) return null
    return readinessByExpedition[activeExpeditionToDisplay.id] || null
  }, [activeExpeditionToDisplay, readinessByExpedition])

  // Average operational readiness across all active expeditions
  const averageReadinessScore = useMemo(() => {
    if (activeExpeditions.length === 0) return 100
    const scores = activeExpeditions.map((e) => {
      const r = readinessByExpedition[e.id]
      return r ? r.overallScore : 100
    })
    const sum = scores.reduce((a, b) => a + b, 0)
    return Math.round(sum / scores.length)
  }, [activeExpeditions, readinessByExpedition])

  // Consignments needing attention: delayed or critical not yet delivered
  const cargoNeedingAttention = useMemo(
    () =>
      cargo
        .filter(
          (c) =>
            c.status === 'DELAYED' ||
            (c.priority === 'CRITICAL' && c.status !== 'DELIVERED' && c.status !== 'ARRIVED')
        )
        .slice(0, 5),
    [cargo]
  )

  const openIncidents = useMemo(
    () => emergencies.filter((e) => e.status !== 'RESOLVED'),
    [emergencies]
  )

  // Filtered system alerts
  const filteredAlerts = useMemo(() => {
    if (alertFilter === 'CRITICAL') return criticalAlerts
    if (alertFilter === 'WARNING') return warningAlerts
    return systemAlerts
  }, [alertFilter, criticalAlerts, warningAlerts, systemAlerts])

  // Filtered audit activity
  const filteredActivity = useMemo(() => {
    if (auditFilter === 'ALL') return activityLog.slice(0, 10)
    return activityLog.filter((a) => a.kind === auditFilter).slice(0, 10)
  }, [auditFilter, activityLog])

  // Pipeline charts
  function countInto(map, rows, valueOf, noun) {
    return Object.keys(map).map((key) => {
      const n = rows.filter((row) => valueOf(row) === key).length
      return {
        label: statusLabel(map, key),
        value: n,
        colour: statusColour(map, key),
        note: n > 0 ? String(n) : '',
        tip: `${n} ${n === 1 ? noun : `${noun}s`}`,
      }
    })
  }

  const cargoPipeline = useMemo(
    () => countInto(CARGO_STATUS, cargo, (c) => c.status, 'consignment'),
    [cargo]
  )
  const stockHealth = useMemo(
    () => countInto(STOCK_STATUS, inventory, (i) => stockStatus(i), 'item'),
    [inventory]
  )

  // Map source to navigation page
  const navigateSource = (source) => {
    switch (source) {
      case 'EMERGENCY':
        goTo('emergency')
        break
      case 'INVENTORY':
        goTo('inventory')
        break
      case 'CARGO':
        goTo('cargo')
        break
      case 'EXPEDITION':
        goTo('expeditions')
        break
      case 'ASSETS':
        goTo('assets')
        break
      default:
        goTo('dashboard')
    }
  }

  return (
    <div className="space-y-6">
      {/* ============================================================
          1. ACTIVE EMERGENCY STRIP
          Only rendered when active incidents exist.
          ============================================================ */}
      {openIncidents.length > 0 && (
        <div className="alert-strip">
          <Siren size={20} strokeWidth={2.2} className="pulse mt-0.5 shrink-0 text-[var(--red)]" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-display text-[13.5px] font-bold uppercase tracking-[0.08em] text-[var(--red)]">
                {openIncidents.length} Critical Incident{openIncidents.length === 1 ? '' : 's'} Active
              </span>
              <span className="rounded bg-[var(--red)]/20 px-1.5 py-0.5 text-[10px] font-bold text-[var(--red)]">
                IMMEDIATE RESPONSE REQUIRED
              </span>
            </div>
            <div className="mt-1 text-[12.5px] text-mid">
              {openIncidents
                .slice(0, 2)
                .map(
                  (i) =>
                    `${i.id} · ${statusLabel(EMERGENCY_TYPE, i.type)} at ${i.location} (${statusLabel(SEVERITY, i.severity)})`
                )
                .join('  ·  ')}
              {openIncidents.length > 2 && `  ·  +${openIncidents.length - 2} more`}
            </div>
          </div>
          <button
            type="button"
            className="btn btn--alert btn--sm shrink-0"
            onClick={() => goTo('emergency')}
          >
            Deploy Response
          </button>
        </div>
      )}

      {/* ============================================================
          2. EXECUTIVE METRICS DECK (6 STAT CARDS)
          ============================================================ */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Readiness Index"
          value={`${averageReadinessScore}%`}
          hint={`Fleet average · ${activeExpeditions.length} active missions`}
          icon={ShieldCheck}
          tone={
            averageReadinessScore >= 90
              ? 'ok'
              : averageReadinessScore >= 75
              ? 'warn'
              : 'alert'
          }
          onClick={() => goTo('expeditions')}
        />
        <StatCard
          label="Active Expeditions"
          value={stats.expeditionsActive}
          hint={`${stats.expeditionsPlanning} planning · ${stats.expeditionsTotal} total`}
          icon={Compass}
          onClick={() => goTo('expeditions')}
        />
        <StatCard
          label="Personnel Deployed"
          value={stats.personnelDeployed}
          hint={`${stats.personnelInTransit} in transit · ${stats.personnelTotal} on roster`}
          icon={Users}
          onClick={() => goTo('personnel')}
        />
        <StatCard
          label="Cargo In Transit"
          value={stats.cargoInTransit}
          hint={`${stats.cargoDelayed} delayed · ${stats.cargoTotal} consignments`}
          icon={Package}
          tone={stats.cargoDelayed > 0 ? 'warn' : undefined}
          onClick={() => goTo('cargo')}
        />
        <StatCard
          label="Fuel Cover Runway"
          value={
            stockoutOverview.minimumCoverDays !== null
              ? `${Math.round(stockoutOverview.minimumCoverDays)}d`
              : '—'
          }
          hint={`${stats.lowStockCount} low stock · ${stockoutOverview.criticalDeficits.length} deficit`}
          icon={Flame}
          tone={
            stockoutOverview.criticalDeficits.length > 0
              ? 'alert'
              : stats.lowStockCount > 0
              ? 'warn'
              : 'ok'
          }
          onClick={() => goTo('inventory')}
        />
        <StatCard
          label="Priority Alerts"
          value={stats.criticalAlerts}
          hint={`${stats.warningAlerts} warnings · ${assets.filter((a) => a.operational_status === 'MAINTENANCE_OVERDUE').length} overdue machinery`}
          icon={AlertTriangle}
          tone={stats.criticalAlerts > 0 ? 'alert' : stats.warningAlerts > 0 ? 'warn' : 'ok'}
          pulse={stats.criticalAlerts > 0}
          onClick={() => goTo('emergency')}
        />
      </div>

      {/* ============================================================
          3. DECISION SUPPORT: CRITICAL ALERTS & RECOMMENDED ACTIONS
          Command Action Queue with direct module jump
          ============================================================ */}
      <Panel
        eyebrow="Decision Support System"
        title="Prioritized Operational Alerts"
        subtitle="Deterministic multi-vector risk detection (Safety, Supply Chain, Logistics, Machinery)"
        action={
          <div className="flex items-center gap-1 text-[11.5px]">
            <button
              type="button"
              className={`rounded px-2.5 py-1 font-mono transition-colors ${
                alertFilter === 'CRITICAL'
                  ? 'bg-[var(--red)] text-white'
                  : 'text-low hover:text-hi'
              }`}
              onClick={() => setAlertFilter('CRITICAL')}
            >
              Critical ({criticalAlerts.length})
            </button>
            <button
              type="button"
              className={`rounded px-2.5 py-1 font-mono transition-colors ${
                alertFilter === 'WARNING'
                  ? 'bg-[var(--amber)] text-[var(--navy-950)] font-bold'
                  : 'text-low hover:text-hi'
              }`}
              onClick={() => setAlertFilter('WARNING')}
            >
              Warnings ({warningAlerts.length})
            </button>
            <button
              type="button"
              className={`rounded px-2.5 py-1 font-mono transition-colors ${
                alertFilter === 'ALL'
                  ? 'bg-[var(--navy-700)] text-hi'
                  : 'text-low hover:text-hi'
              }`}
              onClick={() => setAlertFilter('ALL')}
            >
              All ({systemAlerts.length})
            </button>
          </div>
        }
      >
        {filteredAlerts.length === 0 ? (
          <StateBlock
            kind="empty"
            title="Nominal operations"
            message="No priority operational alerts detected across stations, expeditions, or supply pipelines."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredAlerts.slice(0, 6).map((alert) => {
              const isCritical = alert.severity === 'CRITICAL'
              return (
                <div
                  key={alert.id}
                  className={`flex flex-col justify-between rounded border p-3.5 transition-all ${
                    isCritical
                      ? 'border-[var(--red)]/40 bg-[var(--red)]/5 hover:border-[var(--red)]'
                      : 'border-[var(--amber)]/40 bg-[var(--amber)]/5 hover:border-[var(--amber)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                          isCritical
                            ? 'bg-[var(--red)] text-white'
                            : 'bg-[var(--amber)] text-[var(--navy-950)]'
                        }`}
                      >
                        {alert.severity}
                      </span>
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-low">
                        {alert.source} · {alert.location}
                      </span>
                    </div>

                    <h4 className="mt-2 font-display text-[14px] font-bold leading-tight text-hi">
                      {alert.title}
                    </h4>

                    <p className="mt-1 text-[12px] leading-relaxed text-mid">
                      {alert.description}
                    </p>
                  </div>

                  <div className="mt-3 border-t pt-2.5" style={{ borderColor: 'var(--line)' }}>
                    <div className="text-[11px] font-semibold text-[var(--ice)]">
                      Commander Recommendation:
                    </div>
                    <div className="mt-0.5 text-[11.5px] italic text-hi">
                      {alert.action}
                    </div>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => navigateSource(alert.source)}
                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--ice)] hover:underline"
                      >
                        Take Action <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Panel>

      {/* ============================================================
          4. MISSION READINESS RADAR & ACTIVE EXPEDITIONS
          ============================================================ */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Left 2 Cols: Active Expeditions Table */}
        <Panel
          className="xl:col-span-2"
          eyebrow="Operations"
          title="Active Expedition Sorties"
          subtitle="Currently deployed in the field with live multi-factor readiness"
          action={
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => goTo('expeditions')}
            >
              Expeditions Console
            </button>
          }
        >
          <DataTable
            loading={loading}
            error={error}
            rows={activeExpeditions}
            rowKey={(row) => row.id}
            onRowClick={(row) => setSelectedExpeditionId(row.id)}
            emptyTitle="No active expeditions"
            emptyMessage="Expeditions marked ACTIVE will appear here."
            columns={[
              { header: 'ID', cell: (r) => r.id, mono: true, width: '78px' },
              {
                header: 'Expedition',
                strong: true,
                cell: (r) => {
                  const isSelected = activeExpeditionToDisplay?.id === r.id
                  return (
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className={isSelected ? 'text-[var(--ice)] font-bold' : ''}>
                          {r.name}
                        </span>
                        {isSelected && (
                          <span className="rounded bg-[var(--ice)]/20 px-1 text-[9.5px] text-[var(--ice)]">
                            Selected
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-normal text-low">{r.destination}</div>
                    </div>
                  )
                },
              },
              {
                header: 'Readiness',
                width: '120px',
                cell: (r) => {
                  const evalResult = readinessByExpedition[r.id]
                  if (!evalResult) return '—'
                  return (
                    <div className="flex items-center gap-1.5">
                      <span
                        className="mono font-bold"
                        style={{
                          color:
                            evalResult.overallScore >= 90
                              ? 'var(--green)'
                              : evalResult.overallScore >= 75
                              ? 'var(--amber)'
                              : 'var(--red)',
                        }}
                      >
                        {evalResult.overallScore}%
                      </span>
                      <Badge
                        label={evalResult.classification.label}
                        tone={evalResult.classification.tone}
                      />
                    </div>
                  )
                },
              },
              {
                header: 'Team',
                align: 'right',
                width: '60px',
                mono: true,
                cell: (r) => r.team_size,
              },
              {
                header: 'Ends',
                width: '108px',
                mono: true,
                className: 'text-[11.5px]',
                cell: (r) => formatDate(r.end_date),
              },
              {
                header: 'Progress',
                width: '128px',
                cell: (r) => (
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-low">{statusLabel(EXPEDITION_STATUS, r.status)}</span>
                      <span className="mono text-mid">{clampPercent(r.progress)}%</span>
                    </div>
                    <div className={`progress ${r.progress < 30 ? 'progress--warn' : ''}`}>
                      <span style={{ width: `${clampPercent(r.progress)}%` }} />
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </Panel>

        {/* Right Col: Interactive Readiness Breakdown for Selected Expedition */}
        <div>
          {activeReadiness && activeExpeditionToDisplay ? (
            <ReadinessBreakdown
              readiness={activeReadiness}
              expeditionName={activeExpeditionToDisplay.name}
              showActions={true}
            />
          ) : (
            <Panel eyebrow="Intelligence" title="Mission Readiness Breakdown">
              <StateBlock
                kind="empty"
                title="Select an expedition"
                message="Click any expedition row on the left to inspect its multi-factor readiness breakdown."
              />
            </Panel>
          )}
        </div>
      </div>

      {/* ============================================================
          5. LOGISTICS PIPELINE & INVENTORY HEALTH
          Visual shape of the polar operation
          ============================================================ */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          eyebrow="Logistics"
          title="Cargo Lifecycle Pipeline"
          subtitle="Real-time status across maritime, air, and traverse supply chains"
          action={
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => goTo('cargo')}
            >
              Cargo Manifest
            </button>
          }
        >
          {loading ? (
            <StateBlock kind="loading" />
          ) : (
            <HorizontalBarChart
              data={cargoPipeline}
              labelWidth={96}
              noteWidth={38}
              rowHeight={30}
              emptyMessage="No consignments logged yet."
            />
          )}
        </Panel>

        <Panel
          eyebrow="Logistics"
          title="Depot Stock Health & Lead-Time Forecast"
          subtitle="Evaluated against daily burn velocity and resupply lead-time"
          action={
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => goTo('inventory')}
            >
              Inventory Management
            </button>
          }
        >
          {loading ? (
            <StateBlock kind="loading" />
          ) : (
            <HorizontalBarChart
              data={stockHealth}
              labelWidth={96}
              noteWidth={38}
              rowHeight={30}
              emptyMessage="No stock items logged yet."
            />
          )}
        </Panel>
      </div>

      {/* ============================================================
          6. MACHINERY HEALTH, CARGO ATTENTION & AUDIT ACTIVITY
          ============================================================ */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Machinery Status Overview */}
        <Panel
          eyebrow="Asset Readiness"
          title="Station Machinery Health"
          subtitle="Operating hours against service interval thresholds"
          action={
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => goTo('assets')}
            >
              Assets ({assets.length})
            </button>
          }
        >
          {loading ? (
            <StateBlock kind="loading" />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded border border-[var(--line)] bg-[var(--navy-900)] p-2">
                  <div className="mono text-[16px] font-bold text-[var(--green)]">
                    {assets.filter((a) => a.operational_status === 'OPERATIONAL').length}
                  </div>
                  <div className="text-[10.5px] uppercase tracking-wider text-low">Nominal</div>
                </div>
                <div className="rounded border border-[var(--line)] bg-[var(--navy-900)] p-2">
                  <div className="mono text-[16px] font-bold text-[var(--amber)]">
                    {assets.filter((a) => a.operational_status === 'MAINTENANCE_DUE').length}
                  </div>
                  <div className="text-[10.5px] uppercase tracking-wider text-low">Service Due</div>
                </div>
                <div className="rounded border border-[var(--line)] bg-[var(--navy-900)] p-2">
                  <div className="mono text-[16px] font-bold text-[var(--red)]">
                    {
                      assets.filter(
                        (a) =>
                          a.operational_status === 'MAINTENANCE_OVERDUE' ||
                          a.operational_status === 'OUT_OF_SERVICE'
                      ).length
                    }
                  </div>
                  <div className="text-[10.5px] uppercase tracking-wider text-low">Overdue / Down</div>
                </div>
              </div>

              <ul className="space-y-2 pt-1">
                {assets
                  .filter(
                    (a) =>
                      a.operational_status === 'MAINTENANCE_OVERDUE' ||
                      a.operational_status === 'MAINTENANCE_DUE'
                  )
                  .slice(0, 4)
                  .map((asset) => {
                    const isOverdue = asset.operational_status === 'MAINTENANCE_OVERDUE'
                    return (
                      <li
                        key={asset.id}
                        className="card-tight flex items-center justify-between gap-2 cursor-pointer hover:border-[var(--ice)]"
                        onClick={() => goTo('assets')}
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-hi truncate">
                            {asset.name}
                          </div>
                          <div className="mono text-[10.5px] text-low">
                            {asset.location_id} · {asset.type}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`mono text-[11.5px] font-bold ${
                              isOverdue ? 'text-[var(--red)]' : 'text-[var(--amber)]'
                            }`}
                          >
                            {asset.operating_hours} / {asset.maintenance_threshold} hrs
                          </span>
                          <span className="block text-[9.5px] uppercase tracking-wider text-low">
                            {isOverdue ? 'OVERDUE' : 'DUE SOON'}
                          </span>
                        </div>
                      </li>
                    )
                  })}
              </ul>
            </div>
          )}
        </Panel>

        {/* Cargo Needing Attention */}
        <Panel
          eyebrow="Logistics"
          title="Cargo Needing Attention"
          subtitle="Delayed consignments and critical en route shipments"
          action={
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => goTo('cargo')}
            >
              All Cargo
            </button>
          }
        >
          {loading ? (
            <StateBlock kind="loading" />
          ) : cargoNeedingAttention.length === 0 ? (
            <StateBlock
              kind="empty"
              title="Nothing flagged"
              message="No delayed or critical consignments."
            />
          ) : (
            <ul className="space-y-2.5">
              {cargoNeedingAttention.map((item) => (
                <li
                  key={item.id}
                  className="card-tight cursor-pointer hover:border-[var(--ice)]"
                  onClick={() => goTo('cargo')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-hi">{item.item_name}</div>
                      <div className="mono mt-0.5 text-[11px] text-low">
                        {item.id} · {item.location} → {item.destination}
                      </div>
                    </div>
                    <Badge map={PRIORITY} value={item.priority} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <Badge map={CARGO_STATUS} value={item.status} />
                    {item.delay_reason ? (
                      <span className="text-[11px] text-low truncate max-w-[140px]">
                        {item.delay_reason}
                      </span>
                    ) : (
                      <span className="mono text-[10.5px] text-low">
                        ETA: {formatDate(item.eta)}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Audit Log */}
        <Panel
          eyebrow="Audit Trail"
          title="Recent Operational Activity"
          subtitle="Immutable chronological log of state changes"
          action={
            <div className="flex gap-1 text-[10.5px]">
              {['ALL', 'EMERGENCY', 'CARGO', 'INVENTORY', 'ASSETS'].map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`rounded px-1.5 py-0.5 font-mono ${
                    auditFilter === k
                      ? 'bg-[var(--navy-700)] text-hi'
                      : 'text-low hover:text-hi'
                  }`}
                  onClick={() => setAuditFilter(k)}
                >
                  {k === 'ALL' ? 'ALL' : k.slice(0, 3)}
                </button>
              ))}
            </div>
          }
        >
          {filteredActivity.length === 0 ? (
            <StateBlock kind="empty" title="No activity recorded" />
          ) : (
            <ul className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {filteredActivity.map((entry) => (
                <li key={entry.id} className="flex gap-2.5 text-[12px]">
                  <i
                    className={`dot dot--${ACTIVITY_TONE[entry.kind] || 'muted'} mt-1.5 shrink-0`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="leading-snug text-mid">{entry.message}</div>
                    <div className="mono mt-0.5 text-[10px] text-low">
                      {entry.kind} · {timeAgo(entry.at)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* ============================================================
          7. TRANSPARENT PROTOTYPE NOTICE
          NCPOR authenticity and fail-soft telemetry statement
          ============================================================ */}
      <div className="alert-strip alert-strip--warn">
        <Radio size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[var(--amber)]" />
        <div className="text-[12px] leading-relaxed text-mid">
          <strong className="text-hi">Authentic Polar Telemetry Notice:</strong> Station coordinates
          are real published NCPOR positions for Maitri, Bharati, and Himadri. Environmental metrics
          are fetched live from Open-Meteo across polar observation points with automatic fallback.
          Field personnel and asset tracking are high-fidelity simulated models running
          deterministic state machines for SIH 2026 evaluation.
        </div>
      </div>
    </div>
  )
}

