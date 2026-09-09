/**
 * STATCARD — one big number with a label, used in the dashboard's top row.
 *
 * Usage:
 *   <StatCard label="Active Expeditions" value={3} icon={Compass}
 *             hint="2 planning" tone="ok" onClick={...} />
 *
 * `tone` changes the colour of the number:
 *   default (ice) | ok (green) | warn (amber) | alert (red)
 * We only use a colour when it MEANS something — a red number must always
 * mean "someone needs to look at this".
 */

export default function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  onClick,
  pulse = false,
}) {
  const toneClass = tone ? `stat-value--${tone}` : ''

  const Wrapper = onClick ? 'button' : 'div'

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden rounded border border-[var(--line)] bg-[var(--navy-900)] p-3.5 sm:p-4 text-left w-full transition-all duration-150 ${
        onClick
          ? 'cursor-pointer hover:border-[var(--ice-dim)] hover:bg-[var(--navy-850)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.3)]'
          : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow tracking-wider text-[9.5px] text-low group-hover:text-mid transition-colors">
          {label}
        </span>
        {Icon && (
          <div
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--line)] bg-[var(--navy-850)] ${
              pulse ? 'border-[var(--red)]/40 bg-[var(--red)]/15 text-[var(--red)]' : 'text-[var(--ice)]'
            }`}
          >
            <Icon
              size={13}
              strokeWidth={2}
              className={pulse ? 'pulse' : ''}
            />
          </div>
        )}
      </div>

      <div className={`stat-value mt-2 text-[26px] sm:text-[30px] font-bold tracking-tight ${toneClass}`}>
        {value}
      </div>

      {hint && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-low leading-snug truncate">
          <span className="truncate">{hint}</span>
        </div>
      )}
    </Wrapper>
  )
}
