import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { href } from '../app/router'
import { useApp } from '../app/state'
import { relativeDay } from '../lib/dates'
import {
  activeFilterCount, applyFilters, distinct, EMPTY_FILTERS, type ClientFilters, type SortKey,
} from '../lib/filters'
import { countClients, formatMoney } from '../lib/numbers'
import type { ClientView } from '../lib/rules'
import { STATUSES, STATUS_LABEL, type DateStr } from '../lib/types'
import { Sheet } from '../ui/Sheet'
import { Empty, Handle, PageTitle, StatusTag } from '../ui/bits'
import { Choices } from '../ui/fields'

// الفلاتر بتضل زي ما هي لما تفتح زبون وترجع
let filters = EMPTY_FILTERS
const subs = new Set<() => void>()
export function setClientFilters(f: ClientFilters) {
  filters = f
  subs.forEach((s) => s())
}
const useFilters = () =>
  useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => filters)

const SORT_LABEL: Record<SortKey, string> = {
  lastContact: 'آخر تواصل',
  nextFollowUp: 'المتابعة الجاية',
  name: 'الاسم',
}

export function ClientsScreen() {
  const { views, today } = useApp()
  const f = useFilters()
  const [open, setOpen] = useState(false)
  const list = useMemo(() => applyFilters(views, f, today), [views, f, today])
  const set = (p: Partial<ClientFilters>) => setClientFilters({ ...f, ...p })
  const active = activeFilterCount(f)

  if (views.length === 0) {
    return (
      <>
        <PageTitle title="الزباين" />
        <Empty
          title="لسا ما في زباين"
          body="ضيف أول زبون برابط إنستغرام، أو الصق روابط كل زباينك مرة وحدة."
          action={
            <div className="flex flex-wrap gap-3">
              <a href={href('/add')} className="btn-primary">أضف زبون</a>
              <a href={href('/add/bulk')} className="btn-quiet">الصق قائمة</a>
            </div>
          }
        />
      </>
    )
  }

  const tags: { label: string; clear: Partial<ClientFilters> }[] = [
    ...f.statuses.map((s) => ({ label: STATUS_LABEL[s], clear: { statuses: f.statuses.filter((x) => x !== s) } })),
    ...(f.niche ? [{ label: f.niche, clear: { niche: '' } }] : []),
    ...(f.city ? [{ label: f.city, clear: { city: '' } }] : []),
    ...(f.free !== 'all' ? [{ label: f.free === 'yes' ? 'أخذ مجاني' : 'ما أخذ مجاني', clear: { free: 'all' as const } }] : []),
    ...(f.contacted !== 'all'
      ? [{ label: f.contacted === 'today' ? 'تواصلت اليوم' : 'تواصلت آخر 7 أيام', clear: { contacted: 'all' as const } }]
      : []),
    ...(f.owes ? [{ label: 'عليه باقي', clear: { owes: false } }] : []),
  ]

  return (
    <>
      <PageTitle title="الزباين" />
      <div className="sticky top-0 z-10 -mx-5 bg-ink px-5 pt-[calc(var(--safe-t)+0.25rem)] pb-3">
        <div className="flex gap-2">
          <div className="field flex items-center gap-2 !py-0 !pe-1">
            <Search size={20} className="shrink-0 text-faint" aria-hidden />
            <input
              type="search"
              className="min-h-11 w-full bg-transparent outline-none"
              placeholder="دوّر بالاسم أو الحساب أو المدينة"
              aria-label="بحث"
              value={f.query}
              onChange={(e) => set({ query: e.target.value })}
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="search"
            />
            {f.query && (
              <button type="button" className="icon-btn" aria-label="امسح البحث" onClick={() => set({ query: '' })}>
                <X size={18} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="relative grid size-12 shrink-0 place-items-center rounded-xl border border-line bg-surface text-soft"
            aria-label={active ? `الفلاتر، ${active} شغّالة` : 'الفلاتر'}
            onClick={() => setOpen(true)}
          >
            <SlidersHorizontal size={21} />
            {active > 0 && (
              <span className="absolute -top-1.5 -start-1.5 grid size-5.5 place-items-center rounded-full bg-accent text-xs font-bold text-accent-ink">
                {active}
              </span>
            )}
          </button>
        </div>
        {tags.length > 0 && (
          <div className="scroll-x mt-2.5">
            {tags.map((t) => (
              <button key={t.label} type="button" className="chip" data-on="true" onClick={() => set(t.clear)} aria-label={`شيل فلتر ${t.label}`}>
                {t.label} <X size={15} />
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="mb-1 text-sm text-faint">
        {countClients(list.length)}، مرتبين حسب {SORT_LABEL[f.sort]}
      </p>
      {list.length === 0 ? (
        <div className="py-8">
          <p className="mb-4 text-soft">ما في زبون بهالمواصفات.</p>
          <button type="button" className="btn-quiet" onClick={() => setClientFilters({ ...EMPTY_FILTERS, sort: f.sort })}>
            امسح البحث والفلاتر
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((v) => (
            <ClientRow key={v.client.id} v={v} today={today} sort={f.sort} />
          ))}
        </ul>
      )}
      {open && <FilterSheet f={f} set={set} count={list.length} onClose={() => setOpen(false)} />}
    </>
  )
}

function ClientRow({ v, today, sort }: { v: ClientView; today: DateStr; sort: SortKey }) {
  const c = v.client
  const next = c.nextFollowUp && c.status !== 'refused' ? c.nextFollowUp : null
  const late = next !== null && next < today && c.status !== 'postponed'
  return (
    <li>
      <a href={href(`/clients/${c.id}`)} className="-mx-3 flex items-center gap-3 rounded-xl px-3 py-3.5 active:bg-surface">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{c.name}</span>
          <span className="block truncate text-sm text-faint">
            {[c.niche, c.city].filter(Boolean).join('، ') || <Handle username={c.username} />}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <StatusTag status={c.status} />
          <span className={`text-xs ${late ? 'text-late' : 'text-faint'}`}>
            {late
              ? `متابعة متأخرة ${relativeDay(next, today)}`
              : v.due > 0 && sort !== 'nextFollowUp'
                ? `باقي عليه ${formatMoney(v.due)}`
                : sort === 'nextFollowUp'
                  ? next ? `المتابعة ${relativeDay(next, today)}` : 'بدون موعد'
                  : v.lastContact ? `تواصل ${relativeDay(v.lastContact, today)}` : 'ما في تواصل'}
          </span>
        </span>
      </a>
    </li>
  )
}

function FilterSheet({
  f, set, count, onClose,
}: {
  f: ClientFilters
  set: (p: Partial<ClientFilters>) => void
  count: number
  onClose: () => void
}) {
  const { views } = useApp()
  const niches = distinct(views.map((v) => v.client.niche))
  const cities = distinct(views.map((v) => v.client.city))
  const pick = (cur: string, v: string) => (cur === v ? '' : v)
  return (
    <Sheet title="ترتيب وفلاتر" onClose={onClose}>
      {(close) => (
        <div className="space-y-5">
          <Choices
            label="رتّب حسب"
            options={(Object.keys(SORT_LABEL) as SortKey[]).map((s) => ({ value: s, label: SORT_LABEL[s] }))}
            value={f.sort}
            onChange={(sort) => set({ sort })}
          />
          <div role="group" aria-label="الحالة">
            <div className="mb-1.5 text-sm text-soft">الحالة</div>
            <div className="flex flex-wrap gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  aria-pressed={f.statuses.includes(s)}
                  onClick={() =>
                    set({ statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s] })
                  }
                >
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <Choices
            label="الإعلان المجاني"
            options={[{ value: 'all', label: 'الكل' }, { value: 'yes', label: 'أخذ مجاني' }, { value: 'no', label: 'ما أخذ' }]}
            value={f.free}
            onChange={(free) => set({ free })}
          />
          <Choices
            label="تواصلت معه"
            options={[{ value: 'all', label: 'أي وقت' }, { value: 'today', label: 'اليوم' }, { value: 'week', label: 'آخر 7 أيام' }]}
            value={f.contacted}
            onChange={(contacted) => set({ contacted })}
          />
          <Choices
            label="الدفع"
            options={[{ value: 0, label: 'الكل' }, { value: 1, label: 'عليه باقي' }]}
            value={Number(f.owes)}
            onChange={(v) => set({ owes: v === 1 })}
          />
          {niches.length > 0 && (
            <Choices label="المجال" options={niches.map((n) => ({ value: n, label: n }))} value={f.niche} onChange={(n) => set({ niche: pick(f.niche, n) })} />
          )}
          {cities.length > 0 && (
            <Choices label="المدينة" options={cities.map((n) => ({ value: n, label: n }))} value={f.city} onChange={(n) => set({ city: pick(f.city, n) })} />
          )}
          <div className="sticky bottom-0 -mx-5 -mb-5 grid grid-cols-[auto_1fr] gap-3 bg-surface px-5 py-4">
            <button type="button" className="btn-quiet" onClick={() => set({ ...EMPTY_FILTERS, query: f.query, sort: f.sort })}>
              امسح
            </button>
            <button type="button" className="btn-primary" onClick={close}>
              {count ? `اعرض ${countClients(count)}` : 'ما في نتائج'}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
