/**
 * ASSET & MACHINERY MANAGEMENT
 * =============================
 * Operational monitoring for polar station equipment, power generation,
 * traverse vehicles, communications masts, and scientific instrumentation.
 *
 * Tracks operating hours vs maintenance thresholds with deterministic service alerts.
 */

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Filter,
  Flame,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Truck,
  Wrench,
  X,
} from 'lucide-react'

import Badge from '../components/Badge'
import DataTable from '../components/DataTable'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import StateBlock from '../components/StateBlock'
import { useData } from '../store/DataContext'
import { useAuth } from '../store/AuthContext'
import { ASSET_STATUS, ASSET_TYPE, statusLabel } from '../lib/statuses'
import { evaluateAssetMaintenance } from '../engines/maintenanceEngine'
import { formatDate } from '../lib/format'

const EMPTY_FORM = {
  name: '',
  type: 'POWER',
  location_id: 'LOC-MAITRI',
  operating_hours: '',
  maintenance_threshold: '500',
  condition: 'GOOD',
  serial_number: '',
}

export default function Assets({ goTo }) {
  const { assets, locations, logAssetMaintenance, addAsset, updateAsset, loading, error } = useData()
  const { canManage } = useAuth()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [locationFilter, setLocationFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const [selectedAsset, setSelectedAsset] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [serviceModalAsset, setServiceModalAsset] = useState(null)
  const [serviceNotes, setServiceNotes] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)

  // Evaluate assets with deterministic maintenance status
  const evaluatedAssets = useMemo(() => {
    return assets.map((asset) => {
      const evaluation = evaluateAssetMaintenance(asset)
      return {
        ...asset,
        evaluation,
      }
    })
  }, [assets])

  // Filter assets
  const filteredAssets = useMemo(() => {
    return evaluatedAssets.filter((asset) => {
      if (search) {
        const q = search.toLowerCase()
        const matchName = asset.name.toLowerCase().includes(q)
        const matchSerial = (asset.serial_number || '').toLowerCase().includes(q)
        if (!matchName && !matchSerial) return false
      }
      if (typeFilter !== 'ALL' && asset.type !== typeFilter) return false
      if (locationFilter !== 'ALL' && asset.location_id !== locationFilter) return false
      if (statusFilter !== 'ALL' && asset.evaluation.statusKey !== statusFilter) return false
      return true
    })
  }, [evaluatedAssets, search, typeFilter, locationFilter, statusFilter])

  // Quick stats
  const totalAssets = evaluatedAssets.length
  const overdueCount = evaluatedAssets.filter((a) => a.evaluation.isOverdue).length
  const dueSoonCount = evaluatedAssets.filter((a) => a.evaluation.isDueSoon).length
  const operationalCount = evaluatedAssets.filter(
    (a) => a.evaluation.statusKey === 'OPERATIONAL' || a.evaluation.statusKey === 'STANDBY'
  ).length

  const handleMaintenanceSubmit = (e) => {
    e.preventDefault()
    if (!serviceModalAsset) return
    logAssetMaintenance(serviceModalAsset.id, serviceNotes)
    setServiceModalAsset(null)
    setServiceNotes('')
    if (selectedAsset?.id === serviceModalAsset.id) {
      setSelectedAsset(null)
    }
  }

  const handleAddSubmit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    addAsset({
      name: form.name.trim(),
      type: form.type,
      location_id: form.location_id,
      operating_hours: Number(form.operating_hours) || 0,
      maintenance_threshold: Number(form.maintenance_threshold) || 500,
      condition: form.condition,
      serial_number: form.serial_number.trim() || `POL-${Date.now().toString().slice(-4)}`,
    })
    setForm(EMPTY_FORM)
    setModalOpen(false)
  }

  const columns = [
    {
      header: 'ID',
      cell: (r) => r.id,
      mono: true,
      width: '85px',
    },
    {
      header: 'Asset & Model',
      cell: (r) => (
        <div>
          <span className="font-semibold text-hi">{r.name}</span>
          <span className="block text-[11px] mono text-low">{r.serial_number || 'No Serial'}</span>
        </div>
      ),
    },
    {
      header: 'Type',
      cell: (r) => ASSET_TYPE[r.type]?.label || r.type,
      width: '140px',
    },
    {
      header: 'Station / Location',
      cell: (r) => {
        const loc = locations.find((l) => l.id === r.location_id)
        return loc ? loc.name : r.location_id
      },
      width: '170px',
    },
    {
      header: 'Operating Hours vs Threshold',
      cell: (r) => {
        const { hours, threshold, remainingHours, wearPercentage, isOverdue, isDueSoon } = r.evaluation
        const barColor = isOverdue
          ? 'var(--red)'
          : isDueSoon
          ? 'var(--amber)'
          : 'var(--green)'
        return (
          <div className="w-[180px]">
            <div className="flex items-center justify-between text-[11px] mono">
              <span className={isOverdue ? 'text-[var(--red)] font-semibold' : 'text-mid'}>
                {hours} / {threshold} hrs
              </span>
              <span className="text-low">
                {isOverdue ? `Overdue by ${Math.abs(remainingHours)}h` : `${remainingHours}h left`}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-[var(--navy-700)]">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${Math.min(100, wearPercentage)}%`, backgroundColor: barColor }}
              />
            </div>
          </div>
        )
      },
      width: '210px',
    },
    {
      header: 'Status',
      cell: (r) => (
        <Badge
          label={r.evaluation.label}
          tone={r.evaluation.tone}
        />
      ),
      width: '130px',
    },
    {
      header: 'Actions',
      cell: (r) => (
        <div className="flex items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setServiceModalAsset(r)
                setServiceNotes(`Routine 500-hour service & filter overhaul.`)
              }}
              className="btn btn--sm text-[11px] flex items-center gap-1 py-1 px-2"
              title="Record service and reset operating hours"
            >
              <Wrench size={12} /> Service
            </button>
          )}
        </div>
      ),
      width: '110px',
    },
  ]

  return (
    <div className="space-y-5">
      {/* 1. OVERDUE MAINTENANCE BANNER */}
      {overdueCount > 0 && (
        <div className="alert-strip">
          <AlertTriangle size={18} strokeWidth={2} className="pulse mt-0.5 shrink-0 text-[var(--red)]" />
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-hi">
              {overdueCount} Mission-Critical Asset(s) with OVERDUE Maintenance.
            </span>{' '}
            <span className="text-low">
              Exceeding operating thresholds increases field failure probability. Immediate station mechanic service required.
            </span>
          </div>
        </div>
      )}

      {/* 2. STATS ROW */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Monitored Assets"
          value={totalAssets}
          tone="info"
          hint="Power, transport & comms"
          icon={Cpu}
        />
        <StatCard
          label="Operational"
          value={operationalCount}
          tone="ok"
          hint="Nominal wear buffer"
          icon={CheckCircle2}
        />
        <StatCard
          label="Service Due Soon"
          value={dueSoonCount}
          tone={dueSoonCount > 0 ? 'warn' : 'muted'}
          hint="< 25 operating hours left"
          icon={Wrench}
        />
        <StatCard
          label="Overdue Service"
          value={overdueCount}
          tone={overdueCount > 0 ? 'alert' : 'ok'}
          hint="Exceeded threshold"
          icon={AlertTriangle}
        />
      </div>

      {/* 3. CONTROLS BAR */}
      <div className="flex flex-col gap-3 rounded border p-3 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--line)', background: 'var(--navy-900)' }}>
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-low" />
            <input
              type="text"
              className="input w-full pl-8 text-[12.5px]"
              placeholder="Search machinery, models or serials..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="input text-[12px]"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {Object.entries(ASSET_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <select
            className="input text-[12px]"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
          >
            <option value="ALL">All Locations</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>

          <select
            className="input text-[12px]"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            {Object.entries(ASSET_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          {(search || typeFilter !== 'ALL' || locationFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <button
              type="button"
              className="btn btn--subtle text-[11.5px]"
              onClick={() => {
                setSearch('')
                setTypeFilter('ALL')
                setLocationFilter('ALL')
                setStatusFilter('ALL')
              }}
            >
              <RotateCcw size={12} className="mr-1 inline" /> Clear
            </button>
          )}
        </div>

        {canManage && (
          <button
            type="button"
            className="btn btn--primary shrink-0 text-[12px]"
            onClick={() => setModalOpen(true)}
          >
            <Plus size={14} className="mr-1 inline" /> Register Asset
          </button>
        )}
      </div>

      {/* 4. MAIN DATA TABLE */}
      <DataTable
        columns={columns}
        rows={filteredAssets}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        emptyTitle="No machinery matching filter"
        emptyMessage="Adjust filters or register new station equipment."
        onRowClick={(r) => setSelectedAsset(r)}
      />

      {/* 5. ASSET DETAIL PANEL */}
      {selectedAsset && (
        <Panel
          title={selectedAsset.name}
          subtitle={`Station Asset ${selectedAsset.id}`}
          onClose={() => setSelectedAsset(null)}
        >
          <div className="space-y-4 text-[12.5px]">
            <div>
              <div className="eyebrow">Operational Status</div>
              <div className="mt-1 flex items-center gap-2">
                <Badge label={selectedAsset.evaluation.label} tone={selectedAsset.evaluation.tone} />
                <span className="text-[11.5px] text-low">{selectedAsset.evaluation.message}</span>
              </div>
            </div>

            <div className="rounded border p-3" style={{ borderColor: 'var(--line)', background: 'var(--navy-850)' }}>
              <div className="eyebrow">Service Metrics</div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-[12px]">
                <div>
                  <span className="text-low block">Operating Hours</span>
                  <span className="mono font-semibold text-hi">{selectedAsset.operating_hours} hrs</span>
                </div>
                <div>
                  <span className="text-low block">Service Threshold</span>
                  <span className="mono font-semibold text-hi">{selectedAsset.maintenance_threshold} hrs</span>
                </div>
                <div>
                  <span className="text-low block">Wear Level</span>
                  <span className="mono font-semibold text-hi">{selectedAsset.evaluation.wearPercentage}%</span>
                </div>
                <div>
                  <span className="text-low block">Hours to Service</span>
                  <span className="mono font-semibold text-hi">{selectedAsset.evaluation.remainingHours} hrs</span>
                </div>
              </div>
            </div>

            <div>
              <div className="eyebrow">Deployment Site</div>
              <p className="mt-1 text-hi">
                {locations.find((l) => l.id === selectedAsset.location_id)?.name || selectedAsset.location_id}
              </p>
            </div>

            <div>
              <div className="eyebrow">Specification & Serial</div>
              <p className="mt-1 mono text-mid">{selectedAsset.serial_number || 'N/A'}</p>
            </div>

            {canManage && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setServiceModalAsset(selectedAsset)
                    setServiceNotes(`Routine 500-hour service & filter overhaul.`)
                  }}
                  className="btn btn--primary w-full text-[12px]"
                >
                  <Wrench size={13} className="mr-1.5 inline" /> Record Complete Overhaul
                </button>
              </div>
            )}
          </div>
        </Panel>
      )}

      {/* 6. LOG MAINTENANCE MODAL */}
      {serviceModalAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="card w-full max-w-md animate-fade-in">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--line)' }}>
              <div>
                <div className="eyebrow">Maintenance Work Order</div>
                <h3 className="font-display text-[16px] font-semibold text-hi">{serviceModalAsset.name}</h3>
              </div>
              <button
                type="button"
                className="text-low hover:text-hi"
                onClick={() => setServiceModalAsset(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleMaintenanceSubmit} className="mt-4 space-y-3">
              <p className="text-[12px] text-mid">
                Recording maintenance will reset operating hours to <span className="mono font-bold text-[var(--green)]">0 hrs</span>, update the last-service timestamp, and register an entry in the system audit log.
              </p>

              <div>
                <label className="field-label">Service Overhaul Notes</label>
                <textarea
                  className="input w-full text-[12.5px]"
                  rows={3}
                  value={serviceNotes}
                  onChange={(e) => setServiceNotes(e.target.value)}
                  placeholder="Details of oil change, valve clearance, parts replaced..."
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="btn btn--subtle text-[12px]"
                  onClick={() => setServiceModalAsset(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary text-[12px]">
                  Confirm & Reset Service Clock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. REGISTER ASSET MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="card w-full max-w-lg animate-fade-in">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--line)' }}>
              <div>
                <div className="eyebrow">Inventory Logistics</div>
                <h3 className="font-display text-[16px] font-semibold text-hi">Register Station Machinery</h3>
              </div>
              <button type="button" className="text-low hover:text-hi" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="mt-4 space-y-3">
              <div>
                <label className="field-label">Asset Name / Equipment Model</label>
                <input
                  type="text"
                  className="input w-full text-[12.5px]"
                  placeholder="e.g. Caterpillar 3406 Auxiliary Generator"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Equipment Category</label>
                  <select
                    className="input w-full text-[12px]"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    {Object.entries(ASSET_TYPE).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Station / Base</label>
                  <select
                    className="input w-full text-[12px]"
                    value={form.location_id}
                    onChange={(e) => setForm({ ...form, location_id: e.target.value })}
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Operating Hours Logged</label>
                  <input
                    type="number"
                    className="input w-full text-[12px] mono"
                    placeholder="0"
                    value={form.operating_hours}
                    onChange={(e) => setForm({ ...form, operating_hours: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Maintenance Interval (Hrs)</label>
                  <input
                    type="number"
                    className="input w-full text-[12px] mono"
                    placeholder="500"
                    value={form.maintenance_threshold}
                    onChange={(e) => setForm({ ...form, maintenance_threshold: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="field-label">Serial Number / Tag</label>
                <input
                  type="text"
                  className="input w-full text-[12.5px] mono"
                  placeholder="e.g. CAT-GEN-8802"
                  value={form.serial_number}
                  onChange={(e) => setForm({ ...form, serial_number: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  className="btn btn--subtle text-[12px]"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary text-[12px]">
                  Register Asset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
