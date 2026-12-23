import { ChartNoAxesColumn, Plus, Settings, Sun, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { href } from './router'
import { useApp } from './state'

const TABS = [
  { path: '/', label: 'اليوم', Icon: Sun },
  { path: '/clients', label: 'الزباين', Icon: Users },
  { path: '/add', label: 'أضف زبون', Icon: Plus },
  { path: '/numbers', label: 'الأرقام', Icon: ChartNoAxesColumn },
  { path: '/settings', label: 'الإعدادات', Icon: Settings },
] as const

export function TabBar({ path }: { path: string }) {
  return (
    <nav aria-label="التنقل" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink pb-[var(--safe-b)]">
      <div className="mx-auto grid h-17 max-w-xl grid-cols-5 px-2">
        {TABS.map(({ path: p, label, Icon }) => {
          const on = path === p
          if (p === '/add') {
            return (
              <a key={p} href={href(p)} aria-label={label} className="grid place-items-center">
                <span className="grid size-13 place-items-center rounded-2xl bg-accent text-accent-ink transition-transform active:scale-95">
                  <Icon size={28} strokeWidth={2.25} />
                </span>
              </a>
            )
          }
          return (
            <a
              key={p}
              href={href(p)}
              aria-current={on ? 'page' : undefined}
              onClick={() => on && scrollTo({ top: 0, behavior: 'smooth' })}
              className={`flex flex-col items-center justify-center gap-1 text-xs transition-colors ${on ? 'font-medium text-text' : 'text-faint'}`}
            >
              <Icon size={23} strokeWidth={on ? 2.25 : 1.75} className={on ? 'text-accent' : ''} />
              {label}
            </a>
          )
        })}
      </div>
    </nav>
  )
}

export function ToastHost({ raised }: { raised: boolean }) {
  const { toast, dismissToast, sheet, store, notify } = useApp()
  const [busy, setBusy] = useState(false)
  const open = sheet !== null

  useEffect(() => {
    setBusy(false)
    // العداد ببلّش بعد ما تتسكر النافذة، عشان يضل وقت للتراجع
    if (!toast || open) return
    const t = setTimeout(dismissToast, toast.undo ? 7000 : 3500)
    return () => clearTimeout(t)
  }, [toast, open, dismissToast])

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 z-30 px-4 ${raised ? 'bottom-[calc(var(--tabs)+0.75rem)]' : 'bottom-[calc(var(--safe-b)+5.75rem)]'}`}
    >
      {toast && !open && (
        <div
          key={toast.id}
          className="pointer-events-auto mx-auto flex min-h-13 max-w-md animate-rise items-center gap-3 rounded-2xl border border-line bg-raised py-1.5 ps-4 pe-1.5 text-sm"
        >
          <span className="flex-1">{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              className="min-h-11 rounded-xl px-4 font-bold text-accent active:bg-line"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  for (const u of toast.undo!) await store.apply(u)
                  notify('رجّعناها زي ما كانت')
                } catch (e) {
                  console.error(e)
                  notify('ما زبط التراجع', undefined, 'error')
                }
              }}
            >
              تراجع
            </button>
          )}
        </div>
      )}
    </div>
  )
}
