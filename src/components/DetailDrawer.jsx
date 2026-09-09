/**
 * DETAIL DRAWER — POLAR COMMAND CENTER
 * =====================================
 * Professional slide-over operations console drawer.
 * Supports ESC to close, backdrop click dismiss, smooth transition,
 * sticky header with status badge, tabular details, and tactical action footer.
 */

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function DetailDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  icon: Icon,
  children,
  actions,
}) {
  const drawerRef = useRef(null)

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Prevent background scrolling when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Dark Tactical Backdrop */}
      <div
        className="fixed inset-0 bg-navy-950/80 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-Over Drawer Container */}
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--line)] bg-navy-900 shadow-2xl transition-transform animate-in slide-in-from-right duration-200 sm:max-w-lg"
      >
        {/* Sticky Header */}
        <div className="flex items-start justify-between border-b border-[var(--line)] bg-navy-950/90 px-6 py-4 backdrop-blur-md">
          <div className="flex items-start gap-3">
            {Icon && (
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--ice)]/20 bg-[var(--ice)]/10 text-[var(--ice)]">
                <Icon size={18} strokeWidth={2} />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3
                  id="drawer-title"
                  className="font-display text-[17px] font-bold uppercase tracking-wider text-hi"
                >
                  {title}
                </h3>
                {badge}
              </div>
              {subtitle && (
                <p className="mt-0.5 text-[12px] font-mono text-mid">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail drawer"
            className="rounded-lg p-1.5 text-mid transition-colors hover:bg-navy-800 hover:text-hi focus:outline-none focus:ring-1 focus:ring-[var(--ice)]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-[13px]">
          {children}
        </div>

        {/* Tactical Action Footer */}
        {actions && (
          <div className="border-t border-[var(--line)] bg-navy-950/80 px-6 py-4 backdrop-blur-md">
            <div className="flex items-center justify-end gap-2.5">
              {actions}
            </div>
          </div>
        )}
      </aside>
    </div>
  )
}
