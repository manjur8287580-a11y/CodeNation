/**
 * CARGO TRACKING & LIFECYCLE MANAGEMENT
 * =====================================
 * Real-time monitoring of polar supply lines and chain-of-custody tracking.
 *
 * Deterministic State Machine:
 * PLANNED -> PACKED -> DISPATCHED -> IN_TRANSIT -> AT_HUB -> AT_STATION -> DELIVERED
 * Exception: DELAYED (with required root-cause explanation).
 *
 * Automated Supply Chain Integration:
 * Marking any consignment DELIVERED automatically updates station inventory
 * with zero manual data re-entry.
 */

import { useState, useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Clock,
  Filter,
  MapPin,
  Package,
  PackageCheck,
  Plus,
  RotateCcw,
  Send,
  Ship,
  Truck,
  X,
} from 'lucide-react'

import DetailDrawer from '../components/DetailDrawer'
import Badge from '../components/Badge'
import DataTable from '../components/DataTable'
import HorizontalBarChart from '../components/HorizontalBarChart'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import StateBlock from '../components/StateBlock'
import { useData } from '../store/DataContext'
import { useAuth } from '../store/AuthContext'
import { formatNumber, formatQuantity, formatDate, timeAgo } from '../lib/format'
import {
  CARGO_STATUS,
  PRIORITY,
  optionsFrom,
  statusColour,
  statusLabel,
} from '../lib/statuses'
import {
  CARGO_STAGES,
  canTransitionCargo,
  getCargoProgressPercent,
  getNextCargoAction,
} from '../engines/cargoLifecycle'

const EMPTY_FORM = {
  item_name: '',
  category: '',
  quantity: '',
  unit: 'units',
  location: '',
  destination: '',
  weight_kg: '',
  priority: 'MEDIUM',
  expedition_id: '',
}

const NO_FILTERS = { search: '', status: 'ALL', category: 'ALL', priority: 'ALL' }

export default function Cargo({ goTo, viewParams }) {
  const {
    cargo,
    expeditions,
    locations,
    inventory,
    loading,
    error,
    addCargo,
    updateCargo,
    getExpedition,
  } = useData()

  const { canManage } = useAuth()

  const [selectedId, setSelectedId] = useState(
    () => (cargo.find((c) => c.status === 'DELAYED') || cargo[0])?.id ?? null
  )

  const [drawerCargo, setDrawerCargo] = useState(null)

  const [filters, setFilters] = useState(() => ({
    ...NO_FILTERS,
    status: viewParams?.filter || 'ALL',
  }))
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState(null)
  const [formSuccess, setFormSuccess] = useState(null)
  const [delayInput, setDelayInput] = useState('')
  const [showDelayModal, setShowDelayModal] = useState(false)

  const categories = useMemo(
    () => [...new Set(cargo.map((c) => c.category).filter(Boolean))].sort(),
    [cargo]
  )

  const term = filters.search.trim().toLowerCase()
  const visible = useMemo(
    () =>
      cargo
        .filter((c) => filters.status === 'ALL' || c.status === filters.status)
        .filter((c) => filters.category === 'ALL' || c.category === filters.category)
        .filter((c) => filters.priority === 'ALL' || c.priority === filters.priority)
        .filter((c) => {
          if (!term) return true
          return (
            c.item_name.toLowerCase().includes(term) ||
            c.id.toLowerCase().includes(term) ||
            (c.destination || '').toLowerCase().includes(term) ||
            (c.location || '').toLowerCase().includes(term)
          )
        }),
    [cargo, filters, term]
  )

  const filtersActive =
    filters.search !== '' ||
    filters.status !== 'ALL' ||
    filters.category !== 'ALL' ||
    filters.priority !== 'ALL'

  const setFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }))

  const selected = useMemo(
    () => cargo.find((c) => c.id === selectedId) || null,
    [cargo, selectedId]
  )

  // Matching inventory item for selected cargo (if already linked)
  const linkedInventoryItem = useMemo(() => {
    if (!selected) return null
    return (
      inventory.find(
        (inv) =>
          inv.location.toLowerCase() === selected.destination.toLowerCase() &&
          inv.item_name.toLowerCase() === selected.item_name.toLowerCase()
      ) || null
    )
  }, [selected, inventory])

  // Key summary numbers
  const inTransit = useMemo(
    () => cargo.filter((c) => c.status === 'IN_TRANSIT' || c.status === 'DISPATCHED'),
    [cargo]
  )
  const tonnesInTransit = useMemo(
    () => inTransit.reduce((sum, c) => sum + (Number(c.weight_kg) || 0), 0) / 1000,
    [inTransit]
  )

  const needsAttention = useMemo(() => {
    const attentionRank = (c) => (c.status === 'DELAYED' ? 0 : 1)
    return cargo
      .filter(
        (c) =>
          c.status === 'DELAYED' ||
          (c.priority === 'CRITICAL' && c.status !== 'DELIVERED' && c.status !== 'ARRIVED')
      )
      .sort((a, b) => attentionRank(a) - attentionRank(b))
  }, [cargo])

  const byDestination = useMemo(
    () =>
      Object.values(
        cargo.reduce((acc, c) => {
          const key = c.destination || 'Unassigned'
          if (!acc[key]) acc[key] = { destination: key, count: 0, kg: 0, delayed: 0 }
          acc[key].count += 1
          acc[key].kg += Number(c.weight_kg) || 0
          if (c.status === 'DELAYED') acc[key].delayed += 1
          return acc
        }, {})
      ).sort((a, b) => b.kg - a.kg),
    [cargo]
  )

  function countByStatus(map, field) {
    return Object.keys(map).map((key) => {
      const rows = cargo.filter((c) => c[field] === key)
      const kg = rows.reduce((sum, c) => sum + (Number(c.weight_kg) || 0), 0)
      return {
        label: statusLabel(map, key),
        value: rows.length,
        colour: statusColour(map, key),
        note: rows.length > 0 ? String(rows.length) : '',
        tip: `${rows.length} consignment${rows.length === 1 ? '' : 's'} · ${(kg / 1000).toFixed(1)} tonnes`,
      }
    })
  }

  const chartByStatus = useMemo(() => countByStatus(CARGO_STATUS, 'status'), [cargo])
  const chartByPriority = useMemo(() => countByStatus(PRIORITY, 'priority'), [cargo])

  const setField = (event) => {
    setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }))
    setFormError(null)
  }

  function handleSubmit(event) {
    event.preventDefault()
    setFormSuccess(null)

    const name = form.item_name.trim()
    if (name.length < 2) return setFormError('Item name needs at least 2 characters.')
    if (!form.category.trim()) return setFormError('Category is required.')

    const qty = Number(form.quantity)
    if (!form.quantity || Number.isNaN(qty) || qty <= 0)
      return setFormError('Quantity must be a number greater than 0.')

    if (!form.location.trim()) return setFormError('Current location is required.')
    if (!form.destination.trim()) return setFormError('Destination is required.')
    if (form.location.trim().toLowerCase() === form.destination.trim().toLowerCase())
      return setFormError('Destination must be different from the current location.')

    const weight = form.weight_kg === '' ? 0 : Number(form.weight_kg)
    if (Number.isNaN(weight) || weight < 0)
      return setFormError('Weight must be a positive number of kilograms.')

    try {
      const created = addCargo({
        item_name: name,
        category: form.category.trim(),
        quantity: qty,
        unit: form.unit.trim() || 'units',
        location: form.location.trim(),
        destination: form.destination.trim(),
        weight_kg: weight,
        priority: form.priority,
        expedition_id: form.expedition_id || null,
        status: 'PLANNED',
      })

      setForm(EMPTY_FORM)
      setFormError(null)
      setFormSuccess(`${created.id} ${created.item_name} logged as PLANNED.`)
      setSelectedId(created.id)
      setShowForm(false)
    } catch (err) {
      setFormError(`Could not save: ${err.message}`)
    }
  }

  // Handle stage transitions
  const handleTransition = (targetStatus) => {
    if (!selected) return
    if (!canTransitionCargo(selected.status, targetStatus)) {
      alert(`Invalid transition from ${selected.status} to ${targetStatus}`)
      return
    }

    if (targetStatus === 'DELAYED') {
      setShowDelayModal(true)
      return
    }

    updateCargo(selected.id, {
      status: targetStatus,
      delay_reason: targetStatus === 'DELAYED' ? selected.delay_reason : null,
    })

    if (targetStatus === 'DELIVERED') {
      setFormSuccess(
        `Consignment ${selected.id} marked DELIVERED! Inventory for ${selected.item_name} at ${selected.destination} has been automatically reconciled.`
      )
    }
  }

  const handleApplyDelay = () => {
    if (!selected || !delayInput.trim()) return
    updateCargo(selected.id, {
      status: 'DELAYED',
      delay_reason: delayInput.trim(),
    })
    setShowDelayModal(false)
    setDelayInput('')
  }

  const nextAction = selected ? getNextCargoAction(selected) : null

  return (
    <div className="space-y-6">
      {/* ================= 1. SUMMARY METRIC STRIP ================= */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label="Total Consignments"
          value={cargo.length}
          icon={Package}
          hint="All registered manifests"
        />
        <StatCard
          label="In Transit / Dispatched"
          value={inTransit.length}
          tone="ok"
          icon={Truck}
          hint="Active logistics pipeline"
        />
        <StatCard
          label="Delayed Shipments"
          value={cargo.filter((c) => c.status === 'DELAYED').length}
          tone={cargo.filter((c) => c.status === 'DELAYED').length > 0 ? 'alert' : undefined}
          pulse={cargo.filter((c) => c.status === 'DELAYED').length > 0}
          icon={AlertTriangle}
          hint="Weather or transport halt"
        />
        <StatCard
          label="Critical Priority"
          value={
            cargo.filter(
              (c) =>
                c.priority === 'CRITICAL' &&
                c.status !== 'DELIVERED' &&
                c.status !== 'ARRIVED'
            ).length
          }
          tone="warn"
          icon={Send}
          hint="Priority dispatching"
        />
        <StatCard
          label="Gross Cargo Volume"
          value={`${tonnesInTransit.toFixed(1)}t`}
          icon={Ship}
          hint="En route tonnage"
        />
      </div>

      {/* ================= SUCCESS BANNER ================= */}
      {formSuccess && (
        <div
          className="alert-strip"
          style={{
            borderLeftColor: 'var(--green)',
            borderColor: 'rgba(79,201,138,0.4)',
            background: 'rgba(79,201,138,0.07)',
          }}
        >
          <CheckCircle2 size={16} className="text-[var(--green)] shrink-0" />
          <div className="text-[12.5px] text-mid flex-1">{formSuccess}</div>
          <button
            type="button"
            className="text-low hover:text-hi"
            onClick={() => setFormSuccess(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ================= ADD FORM ================= */}
      {showForm && (
        <Panel
          eyebrow="New record"
          title="Log Cargo Consignment"
          subtitle="Starts at PLANNED stage. Lifecycle advances via custody transitions."
          action={
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setShowForm(false)
                setFormError(null)
              }}
            >
              <X size={13} /> Cancel
            </button>
          }
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="field-label" htmlFor="cg-name">
                  Item name *
                </label>
                <input
                  id="cg-name"
                  name="item_name"
                  className="input"
                  value={form.item_name}
                  onChange={setField}
                  placeholder="e.g. Aviation Fuel Bladders"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="cg-cat">
                  Category *
                </label>
                <input
                  id="cg-cat"
                  name="category"
                  className="input"
                  value={form.category}
                  onChange={setField}
                  placeholder="e.g. Fuel"
                  list="cargo-categories"
                />
                <datalist id="cargo-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label" htmlFor="cg-qty">
                    Quantity *
                  </label>
                  <input
                    id="cg-qty"
                    name="quantity"
                    type="number"
                    min="1"
                    className="input"
                    value={form.quantity}
                    onChange={setField}
                    placeholder="e.g. 24"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="cg-unit">
                    Unit
                  </label>
                  <input
                    id="cg-unit"
                    name="unit"
                    className="input"
                    value={form.unit}
                    onChange={setField}
                    placeholder="drums"
                  />
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="cg-from">
                  Currently at *
                </label>
                <input
                  id="cg-from"
                  name="location"
                  className="input"
                  value={form.location}
                  onChange={setField}
                  placeholder="e.g. Cape Town Staging Port"
                  list="cargo-places"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="cg-to">
                  Destination *
                </label>
                <input
                  id="cg-to"
                  name="destination"
                  className="input"
                  value={form.destination}
                  onChange={setField}
                  placeholder="e.g. Maitri Station"
                  list="cargo-places"
                />
                <datalist id="cargo-places">
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="field-label" htmlFor="cg-weight">
                  Total weight (kg)
                </label>
                <input
                  id="cg-weight"
                  name="weight_kg"
                  type="number"
                  min="0"
                  className="input"
                  value={form.weight_kg}
                  onChange={setField}
                  placeholder="e.g. 4800"
                />
              </div>

              <div>
                <label className="field-label" htmlFor="cg-prio">
                  Priority
                </label>
                <select
                  id="cg-prio"
                  name="priority"
                  className="input"
                  value={form.priority}
                  onChange={setField}
                >
                  {optionsFrom(PRIORITY).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="cg-exp">
                  Expedition Assigned
                </label>
                <select
                  id="cg-exp"
                  name="expedition_id"
                  className="input"
                  value={form.expedition_id}
                  onChange={setField}
                >
                  <option value="">Unassigned</option>
                  {expeditions.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.id} — {e.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {formError && (
              <div className="alert-strip">
                <div className="text-[12.5px] text-hi">{formError}</div>
              </div>
            )}

            <button type="submit" className="btn">
              <Plus size={14} /> Log consignment
            </button>
          </form>
        </Panel>
      )}

      {/* ================= 2. THE CONSIGNMENT REGISTER ================= */}
      <Panel
        eyebrow="Register"
        title="Consignment Manifest"
        subtitle={
          filtersActive
            ? `Showing ${visible.length} of ${cargo.length} consignments`
            : 'Select any row to inspect chain-of-custody, advance lifecycle, or reconcile into inventory.'
        }
        action={
          <div className="flex gap-2">
            {filtersActive && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setFilters(NO_FILTERS)}
              >
                <X size={13} /> Clear filters
              </button>
            )}
            {canManage && !showForm && (
              <button type="button" className="btn btn--sm" onClick={() => setShowForm(true)}>
                <Plus size={13} /> Log Consignment
              </button>
            )}
          </div>
        }
      >
        {/* Filters */}
        <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="field-label" htmlFor="cg-search">
              <Filter size={10} className="mr-1 inline" /> Search
            </label>
            <input
              id="cg-search"
              className="input"
              value={filters.search}
              onChange={(e) => setFilter('search', e.target.value)}
              placeholder="Item, ID, origin or destination"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="cg-f-status">
              Lifecycle Stage
            </label>
            <select
              id="cg-f-status"
              className="input"
              value={filters.status}
              onChange={(e) => setFilter('status', e.target.value)}
            >
              <option value="ALL">All stages</option>
              {optionsFrom(CARGO_STATUS).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="cg-f-cat">
              Category
            </label>
            <select
              id="cg-f-cat"
              className="input"
              value={filters.category}
              onChange={(e) => setFilter('category', e.target.value)}
            >
              <option value="ALL">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="cg-f-prio">
              Priority
            </label>
            <select
              id="cg-f-prio"
              className="input"
              value={filters.priority}
              onChange={(e) => setFilter('priority', e.target.value)}
            >
              <option value="ALL">All priorities</option>
              {optionsFrom(PRIORITY).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={visible}
          rowKey={(row) => row.id}
          onRowClick={(row) => {
            setSelectedId(row.id)
            setDrawerCargo(row)
          }}
          emptyTitle="No consignments match these filters"
          emptyMessage="Clear the filters to view all records."
          columns={[
            { header: 'ID', cell: (r) => r.id, mono: true, width: '70px' },
            {
              header: 'Consignment',
              strong: true,
              cell: (r) => {
                const isSelected = r.id === selectedId
                return (
                  <div className="flex items-start gap-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={isSelected ? 'text-[var(--ice)] font-bold' : ''}>
                          {r.item_name}
                        </span>
                        {isSelected && (
                          <ChevronRight size={14} className="shrink-0 text-[var(--ice)]" />
                        )}
                        {r.reconciled_with_inventory && (
                          <span className="rounded bg-[var(--green)]/20 px-1 py-0.2 text-[9.5px] font-mono text-[var(--green)]">
                            Stocked
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-normal text-low">{r.category}</div>
                      {r.status === 'DELAYED' && r.delay_reason && (
                        <div
                          className="truncate text-[11px] font-normal text-[var(--orange)]"
                          style={{ maxWidth: 320 }}
                          title={r.delay_reason}
                        >
                          {r.delay_reason}
                        </div>
                      )}
                    </div>
                  </div>
                )
              },
            },
            {
              header: 'Route',
              cell: (r) => (
                <div style={{ maxWidth: 168 }}>
                  <div className="truncate text-[12px] text-mid" title={r.location}>
                    {r.location}
                  </div>
                  <div className="truncate text-[11.5px] text-low" title={r.destination}>
                    → {r.destination}
                  </div>
                </div>
              ),
            },
            {
              header: 'Qty',
              width: '84px',
              align: 'right',
              cell: (r) => (
                <div>
                  <div className="mono text-[12.5px] text-hi">{formatNumber(r.quantity)}</div>
                  <div className="text-[10.5px] text-low">{r.unit}</div>
                </div>
              ),
            },
            {
              header: 'Weight',
              width: '88px',
              align: 'right',
              mono: true,
              cell: (r) => (
                <span className="text-[12px] text-mid">
                  {r.weight_kg ? `${formatNumber(r.weight_kg)} kg` : '—'}
                </span>
              ),
            },
            {
              header: 'Priority',
              width: '106px',
              cell: (r) => (
                <select
                  className="select-inline"
                  value={r.priority}
                  disabled={!canManage}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => updateCargo(r.id, { priority: e.target.value })}
                  aria-label={`Priority for ${r.item_name}`}
                >
                  {optionsFrom(PRIORITY).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ),
            },
            {
              header: 'Status & Action',
              width: '140px',
              cell: (r) => (
                <div onClick={(e) => e.stopPropagation()}>
                  <select
                    className="select-inline"
                    value={r.status}
                    disabled={!canManage}
                    onChange={(e) => {
                      const newStatus = e.target.value
                      if (newStatus === 'DELAYED') {
                        setSelectedId(r.id)
                        setShowDelayModal(true)
                      } else {
                        updateCargo(r.id, { status: newStatus })
                      }
                    }}
                    aria-label={`Status for ${r.item_name}`}
                  >
                    {optionsFrom(CARGO_STATUS).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ),
            },
          ]}
        />
      </Panel>

      {/* ================= 3. LIFECYCLE STEPPER & CONSIGNMENT DETAIL ================= */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Detail + Lifecycle Stepper */}
        {!selected ? (
          <Panel eyebrow="Detail" title="Consignment Detail" className="xl:col-span-2">
            <StateBlock
              kind="empty"
              title="Nothing selected"
              message="Click a consignment in the register to view its lifecycle."
            />
          </Panel>
        ) : (
          <Panel
            className="xl:col-span-2"
            eyebrow={selected.id}
            title={selected.item_name}
            subtitle={`Manifest Category: ${selected.category}`}
            action={<Badge map={CARGO_STATUS} value={selected.status} dot />}
          >
            {/* 7-Stage Lifecycle Stepper */}
            <div className="rounded border p-4" style={{ borderColor: 'var(--line)', background: 'var(--navy-900)' }}>
              <div className="flex items-center justify-between">
                <div className="eyebrow">Chain of Custody Lifecycle</div>
                <span className="mono text-[11.5px] text-[var(--ice)]">
                  {getCargoProgressPercent(selected.status)}% Completed
                </span>
              </div>

              {/* Stepper Dots */}
              <div className="mt-3 flex items-center justify-between relative">
                <div
                  className="absolute left-0 top-1/2 -translate-y-1/2 h-0.5 w-full bg-[var(--navy-750)]"
                  style={{ zIndex: 0 }}
                />
                <div
                  className="absolute left-0 top-1/2 -translate-y-1/2 h-0.5 bg-[var(--ice)] transition-all duration-300"
                  style={{
                    width: `${getCargoProgressPercent(selected.status)}%`,
                    zIndex: 0,
                  }}
                />

                {CARGO_STAGES.map((stg, idx) => {
                  const currentIdx = CARGO_STAGES.indexOf(selected.status)
                  const isCurrent = selected.status === stg
                  const isPast = currentIdx >= idx && selected.status !== 'DELAYED'
                  return (
                    <div
                      key={stg}
                      className="relative flex flex-col items-center"
                      style={{ zIndex: 1 }}
                    >
                      <div
                        className={`h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-mono font-bold transition-all ${
                          isCurrent
                            ? 'bg-[var(--ice)] text-[var(--navy-950)] ring-4 ring-[var(--ice)]/20'
                            : isPast
                            ? 'bg-[var(--green)] text-white'
                            : 'bg-[var(--navy-750)] text-low border border-[var(--line)]'
                        }`}
                      >
                        {isPast && !isCurrent ? '✓' : idx + 1}
                      </div>
                      <span
                        className={`mt-1.5 text-[10px] font-mono tracking-tight text-center ${
                          isCurrent
                            ? 'text-[var(--ice)] font-bold'
                            : isPast
                            ? 'text-hi'
                            : 'text-low'
                        }`}
                      >
                        {statusLabel(CARGO_STATUS, stg).split(' ')[0]}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Delay notice banner if delayed */}
              {selected.status === 'DELAYED' && (
                <div className="mt-4 rounded border border-[var(--red)]/40 bg-[var(--red)]/10 p-3 text-[12px]">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--red)]">
                    <AlertTriangle size={14} />
                    <span>CONSIGNMENT DELAYED EN ROUTE</span>
                  </div>
                  <div className="mt-1 text-hi italic">
                    Reason: "{selected.delay_reason || 'Inclement polar weather / blizzards.'}"
                  </div>
                </div>
              )}

              {/* Action Stepper Controls */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--line)' }}>
                <div className="text-[12px] text-mid">
                  Next Step:{' '}
                  <strong className="text-hi">
                    {nextAction ? nextAction.label : 'Consignment is in terminal state'}
                  </strong>
                </div>

                <div className="flex items-center gap-2">
                  {selected.status !== 'DELAYED' && selected.status !== 'DELIVERED' && (
                    <button
                      type="button"
                      className="btn btn--sm btn--warn"
                      onClick={() => handleTransition('DELAYED')}
                      disabled={!canManage}
                    >
                      <AlertTriangle size={12} /> Flag Delay
                    </button>
                  )}

                  {selected.status === 'DELAYED' && (
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => handleTransition('IN_TRANSIT')}
                      disabled={!canManage}
                    >
                      <RotateCcw size={12} /> Resume Transit
                    </button>
                  )}

                  {nextAction && selected.status !== 'DELIVERED' && (
                    <button
                      type="button"
                      className={`btn btn--sm ${
                        nextAction.nextStatus === 'DELIVERED' ? 'btn--ok' : ''
                      }`}
                      onClick={() => handleTransition(nextAction.nextStatus)}
                      disabled={!canManage}
                    >
                      {nextAction.nextStatus === 'DELIVERED' ? (
                        <>
                          <PackageCheck size={14} /> Accept & Stock In to Inventory
                        </>
                      ) : (
                        <>
                          Advance to {statusLabel(CARGO_STATUS, nextAction.nextStatus)}{' '}
                          <ArrowRight size={13} />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Consignment Attributes Grid */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded border p-3" style={{ borderColor: 'var(--line)' }}>
                <div className="eyebrow">Logistics & Route</div>
                <div className="mt-2 space-y-1.5 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-low">Current Staging:</span>
                    <span className="text-hi font-medium">{selected.location}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-low">Destination Station:</span>
                    <span className="text-hi font-medium">{selected.destination}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-low">ETA:</span>
                    <span className="mono text-hi">{formatDate(selected.eta)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-low">Weight & Cargo Unit:</span>
                    <span className="mono text-hi">
                      {formatQuantity(selected.quantity, selected.unit)} ·{' '}
                      {selected.weight_kg ? `${formatNumber(selected.weight_kg)} kg` : '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded border p-3" style={{ borderColor: 'var(--line)' }}>
                <div className="eyebrow">Depot Stock Reconciliation</div>
                <div className="mt-2 space-y-1.5 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-low">Station Depot Target:</span>
                    <span className="text-hi font-medium">{selected.destination}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-low">Matching Stock Record:</span>
                    <span className="text-hi font-medium">
                      {linkedInventoryItem ? linkedInventoryItem.item_name : 'New item'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-low">Auto-Stock In Status:</span>
                    <span
                      className={`font-mono font-bold ${
                        selected.reconciled_with_inventory
                          ? 'text-[var(--green)]'
                          : 'text-[var(--amber)]'
                      }`}
                    >
                      {selected.reconciled_with_inventory
                        ? 'COMPLETED (Stock Updated)'
                        : 'PENDING (Triggers on DELIVERED)'}
                    </span>
                  </div>
                  <div className="mt-2 text-[11px] text-low">
                    When marked DELIVERED, DataContext immediately increments inventory at{' '}
                    {selected.destination}.
                  </div>
                </div>
              </div>
            </div>
          </Panel>
        )}

        {/* Watchlist */}
        <Panel
          eyebrow="Needs attention"
          title="Delayed & Critical Cargo"
          subtitle="Priority consignments requiring intervention"
        >
          {needsAttention.length === 0 ? (
            <StateBlock
              kind="empty"
              title="Nothing needs attention"
              message="No delays and no critical consignments outstanding."
            />
          ) : (
            <ul className="space-y-2.5">
              {needsAttention.map((item) => (
                <li
                  key={item.id}
                  className="card-tight card-interactive cursor-pointer"
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] text-hi font-medium">
                        {item.item_name}
                      </div>
                      <div className="truncate text-[11px] text-low">
                        <span className="mono">{item.id}</span> · → {item.destination}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge map={CARGO_STATUS} value={item.status} />
                      <Badge map={PRIORITY} value={item.priority} />
                    </div>
                  </div>
                  {item.status === 'DELAYED' && item.delay_reason && (
                    <div className="mt-1 flex items-start gap-1.5 text-[11px] text-[var(--orange)]">
                      <AlertTriangle size={11} className="mt-0.5 shrink-0" />
                      <span>{item.delay_reason}</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* ================= 4. PIPELINE CHARTS & LOAD BY DESTINATION ================= */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          eyebrow="Pipeline"
          title="Consignments by Status"
          subtitle="Deterministic count across the 7 lifecycle states"
        >
          <HorizontalBarChart
            data={chartByStatus}
            labelWidth={96}
            noteWidth={38}
            rowHeight={30}
            emptyMessage="No consignments logged yet."
          />
        </Panel>

        <Panel
          eyebrow="Supply Chain"
          title="Tonnage Load by Destination Station"
          subtitle="Total weight scheduled or arriving per Antarctic/Arctic base"
        >
          {byDestination.length === 0 ? (
            <StateBlock kind="empty" title="Nothing logged yet" />
          ) : (
            <ul className="space-y-2.5">
              {byDestination.map((row) => (
                <li key={row.destination}>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Ship size={12} className="shrink-0 text-low" />
                      <span className="truncate text-[12.5px] text-hi">{row.destination}</span>
                    </div>
                    <span className="mono shrink-0 text-[12px] text-mid">
                      {(row.kg / 1000).toFixed(1)} t
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className={`progress flex-1 ${row.delayed ? 'progress--warn' : ''}`}>
                      <span
                        style={{
                          width: `${
                            byDestination[0].kg ? (row.kg / byDestination[0].kg) * 100 : 0
                          }%`,
                        }}
                      />
                    </div>
                    <span className="shrink-0 text-[10.5px] text-low">
                      {row.count} items
                      {row.delayed > 0 && (
                        <span className="text-[var(--orange)]"> · {row.delayed} delayed</span>
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* ================= DELAY MODAL ================= */}
      {showDelayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-md rounded border p-5 shadow-2xl"
            style={{ background: 'var(--navy-900)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[var(--orange)]">
                <AlertTriangle size={18} />
                <h3 className="font-display text-[15px] font-bold text-hi">
                  Flag Consignment Delay
                </h3>
              </div>
              <button
                type="button"
                className="text-low hover:text-hi"
                onClick={() => setShowDelayModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-2 text-[12px] text-mid">
              Consignment: <strong>{selected?.item_name}</strong> ({selected?.id})
              <br />
              Please provide the operational justification or meteorological cause for this delay:
            </p>

            <textarea
              className="input mt-3 h-24 w-full"
              placeholder="e.g. Severe blizzard at Cape Town runway; flight delayed 48 hours."
              value={delayInput}
              onChange={(e) => setDelayInput(e.target.value)}
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setShowDelayModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--warn btn--sm"
                disabled={!delayInput.trim()}
                onClick={handleApplyDelay}
              >
                Record Delay
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ============================================================
          CARGO DETAIL DRAWER
          ============================================================ */}
      {drawerCargo && (
        <DetailDrawer
          isOpen={!!drawerCargo}
          onClose={() => setDrawerCargo(null)}
          title={drawerCargo.item_name}
          subtitle={`${drawerCargo.id} · ${drawerCargo.category}`}
          icon={Package}
          badge={<Badge map={CARGO_STATUS} value={drawerCargo.status} />}
          actions={
            <>
              <button
                type="button"
                className="btn btn--subtle btn--sm"
                onClick={() => {
                  setDrawerCargo(null)
                  goTo('map')
                }}
              >
                Inspect on Map
              </button>
              {canManage && getNextCargoAction(drawerCargo.status) && (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={async () => {
                    const next = getNextCargoAction(drawerCargo.status)
                    if (next) {
                      await updateCargo(drawerCargo.id, { status: next.nextStatus })
                      setDrawerCargo((prev) => prev ? { ...prev, status: next.nextStatus } : null)
                    }
                  }}
                >
                  {getNextCargoAction(drawerCargo.status)?.label}
                </button>
              )}
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded border border-[var(--line)] bg-navy-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-low">Quantity & Mass</div>
                <div className="mt-1 font-mono text-[18px] font-bold text-hi">
                  {drawerCargo.quantity} {drawerCargo.unit}
                </div>
                <div className="mt-0.5 text-[11px] text-mid">{drawerCargo.weight_kg ? `${drawerCargo.weight_kg} kg` : 'Mass unrecorded'}</div>
              </div>
              <div className="rounded border border-[var(--line)] bg-navy-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-low">Priority Rank</div>
                <div className="mt-1">
                  <Badge map={PRIORITY} value={drawerCargo.priority} />
                </div>
                <div className="mt-1 text-[11px] text-low">Chain-of-custody locked</div>
              </div>
            </div>

            <div className="rounded border border-[var(--line)] bg-navy-950/40 p-3.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-low">
                Logistics Route
              </div>
              <div className="flex justify-between border-b border-[var(--line)]/50 pb-1.5 text-[12px]">
                <span className="text-mid">Origin Port / Base:</span>
                <span className="font-mono text-hi">{drawerCargo.location}</span>
              </div>
              <div className="flex justify-between border-b border-[var(--line)]/50 pb-1.5 text-[12px]">
                <span className="text-mid">Destination Station:</span>
                <span className="font-mono text-hi">{drawerCargo.destination}</span>
              </div>
              <div className="flex justify-between border-b border-[var(--line)]/50 pb-1.5 text-[12px]">
                <span className="text-mid">Assigned Expedition:</span>
                <span className="font-mono text-hi">
                  {getExpedition(drawerCargo.expedition_id)?.name || 'General Station Supply'}
                </span>
              </div>
              <div className="flex justify-between text-[12px]">
                <span className="text-mid">Transit Progress:</span>
                <span className="font-mono text-hi">{getCargoProgressPercent(drawerCargo.status)}%</span>
              </div>
            </div>

            {drawerCargo.status === 'DELAYED' && (
              <div className="rounded border border-[var(--amber)]/40 bg-[var(--amber)]/10 p-3.5">
                <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-[var(--amber)]">
                  <AlertTriangle size={14} />
                  <span>Transit Delay Exception</span>
                </div>
                <p className="mt-1 text-[12px] text-hi">
                  {drawerCargo.delay_reason || 'Severe polar weather conditions preventing traverse movement.'}
                </p>
              </div>
            )}
          </div>
        </DetailDrawer>
      )}
    </div>
  )
}

