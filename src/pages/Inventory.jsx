/**
 * INVENTORY MANAGEMENT & STOCKOUT FORECASTING
 * ===========================================
 * Pure deterministic logistics intelligence for polar depots.
 *
 * Calculations:
 *   Days Until Stockout = Current Stock / Daily Consumption Burn Rate
 *   Lead Time Deficit   = Resupply Lead Time - Days Until Stockout
 *
 * Safety Thresholds:
 *   - CRITICAL DEFICIT: Days Until Stockout <= Lead Time (depot runs out before cargo can arrive!)
 *   - LOW BUFFER: Days Until Stockout <= Lead Time * 1.5
 *   - ADEQUATE: Days Until Stockout > Lead Time * 1.5
 */

import { useState, useMemo } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  Filter,
  Flame,
  Minus,
  Package,
  PackageCheck,
  Plus,
  RotateCcw,
  ShieldAlert,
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
import { clampPercent, formatNumber, formatDate, timeAgo } from '../lib/format'
import {
  CONDITION,
  STOCK_STATUS,
  isLowStock,
  optionsFrom,
  statusColour,
  statusLabel,
  stockStatus,
} from '../lib/statuses'
import { calculateItemStockout, STOCKOUT_RISK } from '../engines/stockoutEngine'

const EMPTY_FORM = {
  item_name: '',
  category: '',
  location: '',
  quantity: '',
  minimum_quantity: '',
  average_daily_consumption: '',
  lead_time_days: '7',
  unit: 'units',
  condition: 'GOOD',
}

const NO_FILTERS = { search: '', category: 'ALL', location: 'ALL', stock: 'ALL', risk: 'ALL' }

function stepFor(item) {
  const min = Number(item?.minimum_quantity) || 0
  if (min >= 1000) return 100
  if (min >= 100) return 10
  return 1
}

function stockPercent(item) {
  const min = Number(item?.minimum_quantity) || 0
  const qty = Number(item?.quantity) || 0
  if (min <= 0) return qty > 0 ? 100 : 0
  return clampPercent((qty / (min * 2)) * 100)
}

export default function Inventory({ goTo, viewParams }) {
  const {
    inventory,
    cargo,
    stats,
    loading,
    error,
    addInventoryItem,
    updateInventoryItem,
    adjustInventoryQuantity,
    stockoutOverview,
  } = useData()

  const { canManage } = useAuth()

  const [filters, setFilters] = useState(() => ({
    ...NO_FILTERS,
    stock: viewParams?.filter === 'LOW_STOCK' || viewParams?.filter === 'LOW' ? 'LOW' : 'ALL',
  }))
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState(null)
  const [formSuccess, setFormSuccess] = useState(null)
  const [selectedItemId, setSelectedItemId] = useState(null)
  const [drawerItem, setDrawerItem] = useState(null)

  const categories = useMemo(
    () => [...new Set(inventory.map((i) => i.category).filter(Boolean))].sort(),
    [inventory]
  )
  const places = useMemo(
    () => [...new Set(inventory.map((i) => i.location).filter(Boolean))].sort(),
    [inventory]
  )

  // Map inventory item to its stockout evaluation
  const stockoutMap = useMemo(() => {
    const map = {}
    inventory.forEach((item) => {
      // Check for incoming cargo matching this item and location
      const incoming = cargo
        .filter(
          (c) =>
            c.destination?.toLowerCase() === item.location?.toLowerCase() &&
            c.item_name?.toLowerCase() === item.item_name?.toLowerCase() &&
            c.status !== 'DELIVERED' &&
            c.status !== 'ARRIVED'
        )
        .reduce((sum, c) => sum + (Number(c.quantity) || 0), 0)

      map[item.id] = calculateItemStockout({ ...item, incoming_quantity: incoming })
    })
    return map
  }, [inventory, cargo])

  const term = filters.search.trim().toLowerCase()
  const visible = useMemo(
    () =>
      inventory
        .filter((i) => filters.category === 'ALL' || i.category === filters.category)
        .filter((i) => filters.location === 'ALL' || i.location === filters.location)
        .filter((i) => filters.stock === 'ALL' || stockStatus(i) === filters.stock)
        .filter((i) => {
          if (filters.risk === 'ALL') return true
          const evalResult = stockoutMap[i.id]
          return evalResult?.risk?.key === filters.risk
        })
        .filter((i) => {
          if (!term) return true
          return (
            i.item_name.toLowerCase().includes(term) ||
            i.id.toLowerCase().includes(term) ||
            (i.location || '').toLowerCase().includes(term)
          )
        }),
    [inventory, filters, term, stockoutMap]
  )

  const filtersActive =
    filters.search !== '' ||
    filters.category !== 'ALL' ||
    filters.location !== 'ALL' ||
    filters.stock !== 'ALL' ||
    filters.risk !== 'ALL'

  const setFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }))

  const selectedItem = useMemo(
    () => inventory.find((i) => i.id === selectedItemId) || visible[0] || inventory[0] || null,
    [inventory, selectedItemId, visible]
  )

  const selectedEvaluation = useMemo(
    () => (selectedItem ? stockoutMap[selectedItem.id] : null),
    [selectedItem, stockoutMap]
  )

  const restockList = useMemo(
    () =>
      [...stats.lowStockItems]
        .map((item) => ({
          item,
          shortfall: (Number(item.minimum_quantity) || 0) - (Number(item.quantity) || 0),
          evalResult: stockoutMap[item.id],
        }))
        .sort((a, b) => b.shortfall - a.shortfall),
    [stats.lowStockItems, stockoutMap]
  )

  function groupBy(field) {
    return Object.values(
      inventory.reduce((acc, item) => {
        const key = item[field] || 'Unspecified'
        if (!acc[key]) acc[key] = { key, count: 0, low: 0, deficits: 0 }
        acc[key].count += 1
        if (isLowStock(item)) acc[key].low += 1
        if (stockoutMap[item.id]?.isDeficit) acc[key].deficits += 1
        return acc
      }, {})
    ).sort((a, b) => b.count - a.count)
  }

  const byLocation = useMemo(() => groupBy('location'), [inventory, stockoutMap])
  const byCategory = useMemo(() => groupBy('category'), [inventory, stockoutMap])

  const stockChartData = useMemo(() => {
    return inventory
      .filter((i) => Number(i.minimum_quantity) > 0)
      .map((item) => ({
        label: `${item.item_name} (${item.location.split(' ')[0]})`,
        value: Math.round(stockPercent(item)),
        colour: statusColour(STOCK_STATUS, stockStatus(item)),
        note: `${formatNumber(item.quantity)} / ${formatNumber(item.minimum_quantity)}`,
        tip: `${formatNumber(item.quantity)} of ${formatNumber(item.minimum_quantity)} ${item.unit} min · ${stockoutMap[item.id]?.daysUntilStockout ?? '—'} days cover`,
      }))
      .sort((a, b) => a.value - b.value)
  }, [inventory, stockoutMap])

  function restock(item) {
    const min = Number(item.minimum_quantity) || 0
    if (min <= 0) return
    updateInventoryItem(item.id, { quantity: min * 2 })
  }

  const setField = (event) => {
    setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }))
    setFormError(null)
  }

  function handleSubmit(event) {
    event.preventDefault()
    setFormSuccess(null)

    const name = form.item_name.trim()
    const place = form.location.trim()

    if (name.length < 2) return setFormError('Item name needs at least 2 characters.')
    if (!form.category.trim()) return setFormError('Category is required.')
    if (!place) return setFormError('Storage location is required.')

    const clash = inventory.find(
      (i) =>
        i.item_name.toLowerCase() === name.toLowerCase() &&
        (i.location || '').toLowerCase() === place.toLowerCase()
    )
    if (clash)
      return setFormError(
        `${clash.item_name} is already tracked at ${clash.location} (${clash.id}). Adjust quantity instead.`
      )

    const qty = form.quantity === '' ? 0 : Number(form.quantity)
    if (Number.isNaN(qty) || qty < 0) return setFormError('Quantity must be 0 or more.')

    const min = form.minimum_quantity === '' ? 0 : Number(form.minimum_quantity)
    if (Number.isNaN(min) || min < 0) return setFormError('Minimum quantity must be 0 or more.')

    const burn = form.average_daily_consumption === '' ? 0 : Number(form.average_daily_consumption)
    const lead = form.lead_time_days === '' ? 7 : Number(form.lead_time_days)

    try {
      const created = addInventoryItem({
        item_name: name,
        category: form.category.trim(),
        location: place,
        quantity: qty,
        minimum_quantity: min,
        average_daily_consumption: burn,
        lead_time_days: lead,
        unit: form.unit.trim() || 'units',
        condition: form.condition,
      })

      setForm(EMPTY_FORM)
      setFormError(null)
      setFormSuccess(`${created.id} ${created.item_name} added to depot catalog at ${created.location}.`)
      setSelectedItemId(created.id)
      setShowForm(false)
    } catch (err) {
      setFormError(`Could not save: ${err.message}`)
    }
  }

  return (
    <div className="space-y-6">
      {/* ================= 1. SUMMARY STRIP ================= */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label="Catalog Items"
          value={stats.inventoryTotal}
          icon={Boxes}
          hint="Tracked depot lines"
        />
        <StatCard
          label="Min Runway Cover"
          value={
            stockoutOverview.minimumCoverDays !== null
              ? `${Math.round(stockoutOverview.minimumCoverDays)}d`
              : '—'
          }
          tone={stockoutOverview.minimumCoverDays < 7 ? 'alert' : 'ok'}
          icon={Flame}
          hint="Shortest station buffer"
        />
        <StatCard
          label="Lead-Time Deficits"
          value={stockoutOverview.criticalDeficits.length}
          tone={stockoutOverview.criticalDeficits.length > 0 ? 'alert' : 'ok'}
          pulse={stockoutOverview.criticalDeficits.length > 0}
          icon={ShieldAlert}
          hint="Burn exceeds resupply"
        />
        <StatCard
          label="At / Below Threshold"
          value={stats.lowStockCount}
          tone={stats.lowStockCount > 0 ? 'warn' : 'ok'}
          icon={AlertTriangle}
          hint="Action recommended"
        />
        <StatCard
          label="Depot Locations"
          value={stats.inventoryLocations}
          icon={Truck}
          hint="Maitri, Bharati & Hubs"
        />
      </div>

      {/* ================= 2. LEAD-TIME DEFICIT WARNING BANNER ================= */}
      {stockoutOverview.criticalDeficits.length > 0 && (
        <div className="alert-strip">
          <ShieldAlert size={18} strokeWidth={2.2} className="pulse mt-0.5 shrink-0 text-[var(--red)]" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-display text-[13.5px] font-bold uppercase tracking-[0.08em] text-[var(--red)]">
                {stockoutOverview.criticalDeficits.length} Stockout Deficit Warning{stockoutOverview.criticalDeficits.length === 1 ? '' : 's'}
              </span>
              <span className="rounded bg-[var(--red)]/20 px-1.5 py-0.5 text-[10px] font-bold text-[var(--red)]">
                RESUPPLY DEFICIT
              </span>
            </div>
            <div className="mt-1 text-[12px] text-mid">
              {stockoutOverview.criticalDeficits.map((d) => (
                <span key={d.item.id} className="mr-3 inline-block">
                  <strong className="text-hi">{d.item.item_name}</strong> at {d.item.location}:{' '}
                  <span className="text-[var(--red)] font-semibold">
                    {d.forecast.daysUntilStockout}d cover remaining
                  </span>{' '}
                  (Resupply takes {d.forecast.leadTime}d · Deficit: {d.forecast.leadTimeDeficitDays}d)
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn btn--alert btn--sm shrink-0"
            onClick={() => goTo('cargo')}
          >
            Expedite Cargo
          </button>
        </div>
      )}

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
          <div className="text-[12.5px] text-mid">{formSuccess}</div>
        </div>
      )}

      {/* ================= ADD FORM ================= */}
      {showForm && (
        <Panel
          eyebrow="New record"
          title="Add Stock Item to Depot"
          subtitle="Define burn rate and lead time to activate live run-out forecasting."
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
                <label className="field-label" htmlFor="inv-name">
                  Item name *
                </label>
                <input
                  id="inv-name"
                  name="item_name"
                  className="input"
                  value={form.item_name}
                  onChange={setField}
                  placeholder="e.g. Polar Diesel (SAB)"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="inv-cat">
                  Category *
                </label>
                <input
                  id="inv-cat"
                  name="category"
                  className="input"
                  value={form.category}
                  onChange={setField}
                  placeholder="e.g. Fuel"
                  list="inv-categories"
                />
                <datalist id="inv-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="field-label" htmlFor="inv-loc">
                  Station Depot *
                </label>
                <input
                  id="inv-loc"
                  name="location"
                  className="input"
                  value={form.location}
                  onChange={setField}
                  placeholder="e.g. Maitri Station"
                  list="inv-places"
                />
                <datalist id="inv-places">
                  {places.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="field-label" htmlFor="inv-qty">
                  Quantity in stock
                </label>
                <input
                  id="inv-qty"
                  name="quantity"
                  type="number"
                  min="0"
                  className="input"
                  value={form.quantity}
                  onChange={setField}
                  placeholder="e.g. 12000"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="inv-min">
                  Minimum Buffer Threshold
                </label>
                <input
                  id="inv-min"
                  name="minimum_quantity"
                  type="number"
                  min="0"
                  className="input"
                  value={form.minimum_quantity}
                  onChange={setField}
                  placeholder="e.g. 5000"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label" htmlFor="inv-burn">
                    Daily Burn Rate
                  </label>
                  <input
                    id="inv-burn"
                    name="average_daily_consumption"
                    type="number"
                    min="0"
                    className="input"
                    value={form.average_daily_consumption}
                    onChange={setField}
                    placeholder="e.g. 250"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="inv-lead">
                    Lead Time (days)
                  </label>
                  <input
                    id="inv-lead"
                    name="lead_time_days"
                    type="number"
                    min="1"
                    className="input"
                    value={form.lead_time_days}
                    onChange={setField}
                    placeholder="e.g. 7"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label" htmlFor="inv-unit">
                    Unit
                  </label>
                  <input
                    id="inv-unit"
                    name="unit"
                    className="input"
                    value={form.unit}
                    onChange={setField}
                    placeholder="litres"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="inv-cond">
                    Condition
                  </label>
                  <select
                    id="inv-cond"
                    name="condition"
                    className="input"
                    value={form.condition}
                    onChange={setField}
                  >
                    {optionsFrom(CONDITION).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {formError && (
              <div className="alert-strip">
                <div className="text-[12.5px] text-hi">{formError}</div>
              </div>
            )}

            <button type="submit" className="btn">
              <Plus size={14} /> Add Stock Item
            </button>
          </form>
        </Panel>
      )}

      {/* ================= 3. THE STOCK REGISTER ================= */}
      <Panel
        eyebrow="Depot Inventory"
        title="Stock & Run-Out Forecast Register"
        subtitle={
          filtersActive
            ? `Showing ${visible.length} of ${inventory.length} items`
            : 'Live run-out forecasting evaluated against burn velocity and replenishment lead times'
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
                <Plus size={13} /> Add Stock
              </button>
            )}
          </div>
        }
      >
        {/* Filters */}
        <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="field-label" htmlFor="inv-search">
              <Filter size={10} className="mr-1 inline" /> Search
            </label>
            <input
              id="inv-search"
              className="input"
              value={filters.search}
              onChange={(e) => setFilter('search', e.target.value)}
              placeholder="Item, ID or location"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="inv-f-stock">
              Stock Status
            </label>
            <select
              id="inv-f-stock"
              className="input"
              value={filters.stock}
              onChange={(e) => setFilter('stock', e.target.value)}
            >
              <option value="ALL">All stock levels</option>
              {optionsFrom(STOCK_STATUS).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="inv-f-risk">
              Lead-Time Deficit Risk
            </label>
            <select
              id="inv-f-risk"
              className="input"
              value={filters.risk}
              onChange={(e) => setFilter('risk', e.target.value)}
            >
              <option value="ALL">All risk levels</option>
              <option value="CRITICAL">Critical Deficit</option>
              <option value="WARNING">Low Buffer Warning</option>
              <option value="ADEQUATE">Adequate Reserve</option>
              <option value="SURPLUS">Surplus</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="inv-f-cat">
              Category
            </label>
            <select
              id="inv-f-cat"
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
            <label className="field-label" htmlFor="inv-f-loc">
              Station Depot
            </label>
            <select
              id="inv-f-loc"
              className="input"
              value={filters.location}
              onChange={(e) => setFilter('location', e.target.value)}
            >
              <option value="ALL">All locations</option>
              {places.map((p) => (
                <option key={p} value={p}>
                  {p}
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
            setSelectedItemId(row.id)
            setDrawerItem(row)
          }}
          emptyTitle="No stock items match these filters"
          emptyMessage="Clear the filters to view all records."
          columns={[
            { header: 'ID', cell: (r) => r.id, mono: true, width: '66px' },
            {
              header: 'Item & Depot',
              strong: true,
              cell: (r) => {
                const evalResult = stockoutMap[r.id]
                const isSelected = selectedItem?.id === r.id
                return (
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={isSelected ? 'text-[var(--ice)] font-bold' : ''}>
                        {r.item_name}
                      </span>
                      {evalResult?.isDeficit && (
                        <span className="rounded bg-[var(--red)]/20 px-1 py-0.2 text-[9.5px] font-mono font-bold text-[var(--red)]">
                          DEFICIT
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-normal text-low">
                      {r.location} · {r.category}
                    </div>
                  </div>
                )
              },
            },
            {
              header: 'Quantity on Hand',
              width: '140px',
              cell: (r) => (
                <div>
                  <div className="mono flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="text-hi font-bold">{formatNumber(r.quantity)}</span>
                    <span className="text-[10.5px] text-low">
                      min {formatNumber(r.minimum_quantity)} {r.unit}
                    </span>
                  </div>
                  <div
                    className={`progress mt-1 ${
                      stockStatus(r) === 'AVAILABLE'
                        ? ''
                        : stockStatus(r) === 'LOW_STOCK'
                        ? 'progress--warn'
                        : 'progress--muted'
                    }`}
                  >
                    <span style={{ width: `${stockPercent(r)}%` }} />
                  </div>
                </div>
              ),
            },
            {
              header: 'Days of Cover',
              width: '120px',
              cell: (r) => {
                const evalResult = stockoutMap[r.id]
                if (!evalResult) return '—'
                const isDeficit = evalResult.isDeficit
                return (
                  <div>
                    <div
                      className={`mono text-[13px] font-bold ${
                        isDeficit
                          ? 'text-[var(--red)]'
                          : evalResult.daysUntilStockout < 15
                          ? 'text-[var(--amber)]'
                          : 'text-[var(--green)]'
                      }`}
                    >
                      {evalResult.daysUntilStockout} days
                    </div>
                    <div className="mono text-[10.5px] text-low">
                      burn: {evalResult.burnRatePerDay} {r.unit}/d
                    </div>
                  </div>
                )
              },
            },
            {
              header: 'Lead-Time Margin',
              width: '130px',
              cell: (r) => {
                const evalResult = stockoutMap[r.id]
                if (!evalResult) return '—'
                const isDeficit = evalResult.isDeficit
                return (
                  <div>
                    {isDeficit ? (
                      <span className="rounded bg-[var(--red)]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--red)]">
                        -{evalResult.leadTimeDeficitDays}d Deficit
                      </span>
                    ) : (
                      <span className="mono text-[11.5px] text-mid">
                        +{(evalResult.daysUntilStockout - evalResult.leadTime).toFixed(1)}d Buffer
                      </span>
                    )}
                    <div className="mono text-[10px] text-low mt-0.5">
                      lead: {evalResult.leadTime}d
                    </div>
                  </div>
                )
              },
            },
            {
              header: 'Adjust',
              width: '118px',
              cell: (r) => {
                const step = stepFor(r)
                return (
                  <div
                    className="flex items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm mono"
                      style={{ padding: '4px 7px', fontSize: 11 }}
                      disabled={!canManage || Number(r.quantity) <= 0}
                      onClick={() => adjustInventoryQuantity(r.id, -step)}
                      aria-label={`Reduce ${r.item_name} by ${step}`}
                    >
                      <Minus size={11} />
                      {step}
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm mono"
                      style={{ padding: '4px 7px', fontSize: 11 }}
                      disabled={!canManage}
                      onClick={() => adjustInventoryQuantity(r.id, step)}
                      aria-label={`Increase ${r.item_name} by ${step}`}
                    >
                      <Plus size={11} />
                      {step}
                    </button>
                  </div>
                )
              },
            },
            {
              header: 'Status',
              width: '110px',
              cell: (r) => <Badge map={STOCK_STATUS} value={stockStatus(r)} dot />,
            },
          ]}
        />
      </Panel>

      {/* ================= 4. DETAILED STOCKOUT AUDIT & FORECAST ================= */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Selected Item Stockout Detail */}
        {selectedItem && selectedEvaluation ? (
          <Panel
            eyebrow={selectedItem.id}
            title={selectedItem.item_name}
            subtitle={`Depot Location: ${selectedItem.location}`}
            action={
              <Badge
                label={selectedEvaluation.risk.label}
                tone={selectedEvaluation.risk.tone}
              />
            }
          >
            <div className="space-y-3">
              {selectedEvaluation.isDeficit && (
                <div className="rounded border border-[var(--red)]/40 bg-[var(--red)]/10 p-3 text-[12px]">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--red)]">
                    <AlertTriangle size={14} />
                    <span>DEFICIT DETECTED</span>
                  </div>
                  <div className="mt-1 text-hi">
                    {selectedEvaluation.summary}
                  </div>
                </div>
              )}

              <dl className="space-y-0">
                <div className="kv">
                  <dt>Current Depot Balance</dt>
                  <dd className="mono font-bold text-hi">
                    {formatNumber(selectedItem.quantity)} {selectedItem.unit}
                  </dd>
                </div>
                <div className="kv">
                  <dt>Minimum Safe Holding</dt>
                  <dd className="mono">
                    {formatNumber(selectedItem.minimum_quantity)} {selectedItem.unit}
                  </dd>
                </div>
                <div className="kv">
                  <dt>Average Daily Consumption</dt>
                  <dd className="mono">
                    {selectedEvaluation.burnRatePerDay} {selectedItem.unit}/day
                  </dd>
                </div>
                <div className="kv">
                  <dt>Resupply Transit Lead Time</dt>
                  <dd className="mono">{selectedEvaluation.leadTime} days</dd>
                </div>
                <div className="kv">
                  <dt>Days of Remaining Cover</dt>
                  <dd
                    className="mono font-bold"
                    style={{
                      color: selectedEvaluation.isDeficit
                        ? 'var(--red)'
                        : 'var(--green)',
                    }}
                  >
                    {selectedEvaluation.daysUntilStockout} days
                  </dd>
                </div>
                <div className="kv">
                  <dt>Projected Stockout Date</dt>
                  <dd className="mono text-[12px]">
                    {formatDate(selectedEvaluation.stockoutDate)}
                  </dd>
                </div>
                <div className="kv">
                  <dt>Incoming En Route Cargo</dt>
                  <dd className="mono">
                    {selectedEvaluation.incomingQuantity > 0 ? (
                      <span className="text-[var(--ice)] font-semibold">
                        +{formatNumber(selectedEvaluation.incomingQuantity)} {selectedItem.unit}
                      </span>
                    ) : (
                      <span className="text-low">None scheduled</span>
                    )}
                  </dd>
                </div>
              </dl>

              {canManage && (
                <div className="border-t pt-3 flex justify-end" style={{ borderColor: 'var(--line)' }}>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => restock(selectedItem)}
                  >
                    <RotateCcw size={12} /> Restock to 2x Minimum
                  </button>
                </div>
              )}
            </div>
          </Panel>
        ) : (
          <Panel eyebrow="Detail" title="Item Forecast Detail">
            <StateBlock kind="empty" title="Select a stock item" message="Click any row above." />
          </Panel>
        )}

        {/* Restock Priority Queue */}
        <Panel
          eyebrow="Action Required"
          title="Restock Priority Queue"
          subtitle="Ranked by lead-time deficit and buffer shortfall"
        >
          {restockList.length === 0 ? (
            <StateBlock
              kind="empty"
              title="All stock levels healthy"
              message="No inventory items currently at or below minimum threshold."
            />
          ) : (
            <ul className="space-y-3">
              {restockList.map(({ item, shortfall, evalResult }) => (
                <li
                  key={item.id}
                  className="card-tight cursor-pointer hover:border-[var(--ice)]"
                  onClick={() => setSelectedItemId(item.id)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] text-hi font-medium">
                        {item.item_name}
                      </div>
                      <div className="truncate text-[11px] text-low">
                        <span className="mono">{item.id}</span> · {item.location}
                      </div>
                      <div className="mono mt-0.5 text-[11px] text-[var(--amber)]">
                        {formatNumber(item.quantity)} / {formatNumber(item.minimum_quantity)}{' '}
                        {item.unit}
                        {evalResult?.isDeficit && (
                          <span className="text-[var(--red)] font-bold">
                            {' '}
                            · {evalResult.daysUntilStockout}d cover!
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Badge map={STOCK_STATUS} value={stockStatus(item)} />
                      {canManage && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm text-[11px]"
                          onClick={(e) => {
                            e.stopPropagation()
                            restock(item)
                          }}
                        >
                          <RotateCcw size={10} /> Restock
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Breakdown by Depot Location */}
        <Panel
          eyebrow="Station Infrastructure"
          title="Stock Holding by Station"
          subtitle="Shortages and deficits by geographic base"
          action={
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => goTo('map')}
            >
              <Boxes size={13} /> Map
            </button>
          }
        >
          <ul className="space-y-2.5">
            {byLocation.map((row) => (
              <li key={row.key} className="rounded border p-2.5" style={{ borderColor: 'var(--line)' }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] font-semibold text-hi">{row.key}</span>
                  <span className="mono text-[12px] text-mid">{row.count} items</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className={row.deficits > 0 ? 'text-[var(--red)] font-bold' : 'text-low'}>
                    {row.deficits > 0 ? `${row.deficits} lead-time deficits` : '0 deficits'}
                  </span>
                  <span className={row.low > 0 ? 'text-[var(--amber)] font-medium' : 'text-low'}>
                    {row.low > 0 ? `${row.low} below min` : 'Nominal holdings'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* ================= 5. STOCK CHART ================= */}
      <Panel
        eyebrow="Visual Ratio"
        title="Stock Level Relative to Minimum Holding"
        subtitle="Full holding defined as 2x minimum. Below 50% dashed reference line signifies low stock."
        action={
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => goTo('cargo')}
          >
            <Truck size={13} /> View Incoming Cargo
          </button>
        }
      >
        <HorizontalBarChart
          data={stockChartData}
          maxValue={100}
          unitSuffix="%"
          reference={50}
          referenceLabel="Minimum"
          labelWidth={220}
          noteWidth={80}
          emptyTitle="Nothing to chart"
          emptyMessage="No items with a minimum quantity set."
        />
      </Panel>

      {/* ============================================================
          INVENTORY DETAIL DRAWER
          ============================================================ */}
      {drawerItem && (
        <DetailDrawer
          isOpen={!!drawerItem}
          onClose={() => setDrawerItem(null)}
          title={drawerItem.item_name}
          subtitle={`${drawerItem.id} · ${drawerItem.category}`}
          icon={Boxes}
          badge={<Badge map={STOCK_STATUS} value={stockStatus(drawerItem)} />}
          actions={
            <>
              <button
                type="button"
                className="btn btn--subtle btn--sm"
                onClick={() => {
                  setDrawerItem(null)
                  goTo('cargo')
                }}
              >
                Dispatch Cargo Resupply
              </button>
            </>
          }
        >
          {(() => {
            const stockout = calculateItemStockout(drawerItem)
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded border border-[var(--line)] bg-navy-950/60 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-low">Current Stock</div>
                    <div className="mt-1 font-mono text-[18px] font-bold text-hi">
                      {drawerItem.quantity} {drawerItem.unit}
                    </div>
                    <div className="mt-0.5 text-[11px] text-mid">Safety min: {drawerItem.minimum_quantity} {drawerItem.unit}</div>
                  </div>
                  <div className="rounded border border-[var(--line)] bg-navy-950/60 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-low">Days of Cover</div>
                    <div className="mt-1 font-mono text-[18px] font-bold text-hi">
                      {stockout.daysOfCover !== null ? `${Math.round(stockout.daysOfCover)} days` : 'Unlimited'}
                    </div>
                    <div className="mt-0.5 text-[11px]" style={{ color: stockout.riskLevel.colour }}>
                      {stockout.riskLevel.label}
                    </div>
                  </div>
                </div>

                <div className="rounded border border-[var(--line)] bg-navy-950/40 p-3.5 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-low">
                    Consumption & Lead Time
                  </div>
                  <div className="flex justify-between border-b border-[var(--line)]/50 pb-1.5 text-[12px]">
                    <span className="text-mid">Station Depot:</span>
                    <span className="font-mono text-hi">{drawerItem.location}</span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--line)]/50 pb-1.5 text-[12px]">
                    <span className="text-mid">Daily Burn Velocity:</span>
                    <span className="font-mono text-hi">{drawerItem.average_daily_consumption || '—'} {drawerItem.unit}/day</span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--line)]/50 pb-1.5 text-[12px]">
                    <span className="text-mid">Resupply Lead Time:</span>
                    <span className="font-mono text-hi">{drawerItem.lead_time_days || 7} days</span>
                  </div>
                  <div className="flex justify-between text-[12px]">
                    <span className="text-mid">Condition:</span>
                    <span className="font-mono text-hi">{drawerItem.condition || 'GOOD'}</span>
                  </div>
                </div>

                {stockout.hasLeadTimeDeficit && (
                  <div className="rounded border border-[var(--red)]/40 bg-[var(--red)]/10 p-3.5">
                    <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-[var(--red)]">
                      <AlertTriangle size={14} />
                      <span>Critical Lead-Time Deficit Detected</span>
                    </div>
                    <p className="mt-1 text-[12px] text-hi">
                      Stockout in {Math.round(stockout.daysOfCover)} days will occur before replacement cargo arriving in {drawerItem.lead_time_days} days!
                    </p>
                  </div>
                )}

                {canManage && (
                  <div className="rounded border border-[var(--line)] bg-navy-950/40 p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-low">
                      Manual Stock Adjustment
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        className="btn btn--subtle btn--sm"
                        onClick={() => adjustInventoryQuantity(drawerItem.id, -10)}
                      >
                        <Minus size={12} /> -10
                      </button>
                      <button
                        type="button"
                        className="btn btn--subtle btn--sm"
                        onClick={() => adjustInventoryQuantity(drawerItem.id, +10)}
                      >
                        <Plus size={12} /> +10
                      </button>
                      <span className="text-[11px] text-mid ml-2">Quick stock corrections</span>
                    </div>
                  </div>
                )}
              </div>
            )
          })()}
        </DetailDrawer>
      )}
    </div>
  )
}

