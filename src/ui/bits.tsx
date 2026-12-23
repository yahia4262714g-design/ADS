import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { goBack } from '../app/router'
import { STATUS_LABEL, type Status } from '../lib/types'

const DOT: Record<Status, string> = {
  new: 'border border-faint',
  contacted: 'bg-faint',
  replied: 'bg-text',
  working_free: 'border-2 border-accent',
  free_delivered: 'border-2 border-accent bg-accent/50',
  paying: 'bg-accent',
  refused: 'bg-line',
  postponed: 'border border-dashed border-faint',
}

export function StatusTag({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-soft">
      <span className={`size-2 rounded-full ${DOT[status]}`} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  )
}

export const Handle = ({ username }: { username: string }) => <span className="ltr">@{username}</span>

/** عنوان صفحة رئيسية (تبويب). */
export function PageTitle({ title, over, end }: { title: string; over?: string; end?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-4 pt-[calc(var(--safe-t)+1.25rem)] pb-4">
      <div>
        {over && <p className="text-sm text-faint">{over}</p>}
        <h1 className="text-3xl leading-tight font-bold">{title}</h1>
      </div>
      {end}
    </header>
  )
}

/** شريط علوي ثابت للصفحات الداخلية. */
export function SubHeader({ title, back, end }: { title: string; back: string; end?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 -mx-5 mb-4 flex items-center gap-1 bg-ink px-2 pt-[calc(var(--safe-t)+0.25rem)] pb-1">
      <button type="button" className="icon-btn" onClick={() => goBack(back)} aria-label="رجوع">
        <ChevronRight size={26} />
      </button>
      {title ? <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h1> : <span className="flex-1" />}
      {end}
    </header>
  )
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 py-10">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden className="mb-2 text-accent">
        <circle cx="31" cy="12" r="5" fill="currentColor" />
        <path d="M38 24c3 12-5 23-22 23" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      </svg>
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="max-w-[32ch] text-soft">{body}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

/** زر الحفظ الثابت تحت، بيطلع فوق الكيبورد. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-[var(--kb)] z-20 border-t border-line bg-ink">
      <div className="mx-auto flex max-w-xl gap-3 px-5 pt-3 pb-[max(calc(var(--safe-b)-var(--kb)),0.75rem)]">{children}</div>
    </div>
  )
}
