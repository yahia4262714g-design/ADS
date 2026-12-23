import { useMemo, type ReactNode } from 'react'
import { href, navigate } from '../app/router'
import { ClientActions } from '../app/sheets'
import { useApp } from '../app/state'
import { countDays, daysBetween, formatDate, relativeDay, weekday } from '../lib/dates'
import { EMPTY_FILTERS } from '../lib/filters'
import { countClients, formatMoney, formatNumber } from '../lib/numbers'
import { todayLists, type DebtItem, type TodayItem } from '../lib/rules'
import type { DateStr } from '../lib/types'
import { Empty, PageTitle } from '../ui/bits'
import { setClientFilters } from './Clients'

const FREE_SHOWN = 5

export function TodayScreen({ banner }: { banner?: ReactNode }) {
  const { views, today, data } = useApp()
  const l = useMemo(() => todayLists(views, today, data.settings), [views, today, data.settings])
  const toMessage = l.overdue.length + l.due.length
  const title = `${weekday(today)}، ${formatDate(today)}`

  if (views.length === 0) {
    return (
      <>
        <PageTitle over={title} title="اليوم" />
        {banner}
        <Empty
          title="أهلين، خلينا نبلّش"
          body="ضيف زباينك، وكل يوم بتفتح هون بتعرف مين تراسل ومين عليه يدفع."
          action={
            <div className="flex flex-wrap gap-3">
              <a href={href('/add')} className="btn-primary">أضف زبون</a>
              <a href={href('/add/bulk')} className="btn-quiet">الصق قائمة زباين</a>
            </div>
          }
        />
      </>
    )
  }

  const goFree = () => {
    setClientFilters({ ...EMPTY_FILTERS, free: 'yes' })
    navigate('/clients')
  }

  return (
    <>
      <PageTitle over={title} title="اليوم" />
      <nav aria-label="ملخص اليوم" className="mb-5 grid grid-cols-4 divide-x divide-line border-y border-line">
        <Stat to="message" value={formatNumber(toMessage)} label="تراسلهم" late={l.overdue.length > 0} />
        <Stat to="quiet" value={formatNumber(l.quiet.length)} label="هاديين" />
        <Stat to="debts" value={formatNumber(l.debtTotal)} unit="₪" label="إلك عندهم" />
        <Stat to="free" value={formatNumber(l.gotFree.length)} label="أخذوا مجاني" />
      </nav>
      {banner}

      <div id="message" className="space-y-8">
        {toMessage === 0 && (
          <div>
            <h2 className="text-xl font-bold">ما في حدا تراسله اليوم</h2>
            <p className="mt-1 text-soft">{nextUp(views.map((v) => v.client), today) ?? 'حدد موعد متابعة لزباينك وبيظهروا هون بيومهم.'}</p>
          </div>
        )}
        <Cards title="متأخرين" late items={l.overdue} />
        <Cards title="تراسلهم اليوم" items={l.due} />
        <Cards id="quiet" title="زباين هاديين" items={l.quiet} />

        {l.debts.length > 0 && (
          <section id="debts">
            <SectionTitle title="إلك عندهم" end={formatMoney(l.debtTotal)} />
            <ul className="space-y-3">
              {l.debts.filter((d) => !d.compact).map((d) => <Card key={d.view.client.id} item={d} today={today} amount />)}
            </ul>
            <CompactDebts items={l.debts.filter((d) => d.compact)} today={today} />
          </section>
        )}

        {l.gotFree.length > 0 && (
          <section id="free">
            <SectionTitle title="أخذوا إعلان مجاني" end={String(l.gotFree.length)} />
            <ul className="card divide-y divide-line px-4">
              {l.gotFree.slice(0, FREE_SHOWN).map((v) => (
                <li key={v.client.id}>
                  <a href={href(`/clients/${v.client.id}`)} className="flex min-h-13 items-center justify-between gap-3 py-2">
                    <span className="truncate font-medium">{v.client.name}</span>
                    <span className="shrink-0 text-sm text-faint">
                      {v.freeDeliveredOn ? `استلم ${relativeDay(v.freeDeliveredOn, today)}` : 'استلم'}
                      {'، '}
                      {v.paid > 0 ? <span className="text-accent">صار يدفع</span> : 'لسا ما دفع'}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            {l.gotFree.length > FREE_SHOWN && (
              <button type="button" className="mt-1 min-h-11 text-accent" onClick={goFree}>
                شوف الكل ({l.gotFree.length})
              </button>
            )}
          </section>
        )}

        {l.missedPostponed > 0 && (
          <button
            type="button"
            className="flex min-h-12 w-full items-center justify-between rounded-xl border border-line px-4 text-start text-sm text-soft"
            onClick={() => {
              setClientFilters({ ...EMPTY_FILTERS, statuses: ['postponed'], sort: 'nextFollowUp' })
              navigate('/clients')
            }}
          >
            <span>مؤجلين فات موعدهم: {countClients(l.missedPostponed)}</span>
            <span className="text-accent">شوفهم</span>
          </button>
        )}
      </div>
    </>
  )
}

function nextUp(clients: { name: string; status: string; nextFollowUp: DateStr | null }[], today: DateStr): string | null {
  const next = clients
    .filter((c) => c.nextFollowUp && c.nextFollowUp > today && c.status !== 'refused')
    .sort((a, b) => a.nextFollowUp!.localeCompare(b.nextFollowUp!))[0]
  return next ? `أقرب متابعة: ${next.name}، ${relativeDay(next.nextFollowUp!, today)}.` : null
}

function Stat({ to, value, unit, label, late }: { to: string; value: string; unit?: string; label: string; late?: boolean }) {
  return (
    <button
      type="button"
      className="flex min-h-20 flex-col items-center justify-center py-2"
      disabled={value === '0'}
      onClick={() => document.getElementById(to)?.scrollIntoView({ behavior: 'smooth' })}
    >
      <span className={`font-bold ${value.length > 4 ? 'text-xl leading-9' : 'text-3xl leading-9'} ${late ? 'text-late' : value === '0' ? 'text-faint' : ''}`}>
        {value}
        {unit && <span className="text-base">&nbsp;{unit}</span>}
      </span>
      <span className="text-xs text-faint">{label}</span>
    </button>
  )
}

function SectionTitle({ title, end, late }: { title: string; end?: string; late?: boolean }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className={`text-xl font-bold ${late ? 'text-late' : ''}`}>{title}</h2>
      {end && <span className="font-medium text-soft">{end}</span>}
    </div>
  )
}

function Cards({ title, items, late, id }: { title: string; items: TodayItem[]; late?: boolean; id?: string }) {
  const { today } = useApp()
  if (!items.length) return null
  return (
    <section id={id}>
      <SectionTitle title={title} end={String(items.length)} late={late} />
      <ul className="space-y-3">
        {items.map((i) => <Card key={i.view.client.id} item={i} today={today} />)}
      </ul>
    </section>
  )
}

function Card({ item, today, amount }: { item: TodayItem; today: DateStr; amount?: boolean }) {
  const { view: v, reasons, overdueDays } = item
  const n = v.lastContact ? daysBetween(v.lastContact, today) : null
  return (
    <li className="card overflow-hidden">
      <a href={href(`/clients/${v.client.id}`)} className="block px-4 pt-3.5 pb-1.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-lg font-bold">{v.client.name}</span>
          {amount && <span className="shrink-0 text-lg font-bold text-accent">{formatMoney(v.due)}</span>}
        </span>
        <span className="block">
          {reasons.map((r, i) => (
            <span key={i} className={i === 0 && overdueDays > 0 && !amount ? 'text-late' : 'text-soft'}>
              {i > 0 && '، '}
              {r}
            </span>
          ))}
        </span>
        <span className="block text-sm text-faint">
          {n === null ? 'ما تواصلت معه لسا' : n <= 0 ? 'آخر تواصل اليوم' : n === 1 ? 'آخر تواصل مبارح' : `آخر تواصل من ${countDays(n)}`}
        </span>
      </a>
      <div className="px-2 pb-1.5">
        <ClientActions v={v} template={item.template} />
      </div>
    </li>
  )
}

/** اللي بطاقتهم ظاهرة فوق أو إلهم موعد جاي: سطر واحد، عشان المبلغ يضل كامل. */
function CompactDebts({ items, today }: { items: DebtItem[]; today: DateStr }) {
  if (!items.length) return null
  return (
    <ul className="card mt-3 divide-y divide-line px-4">
      {items.map(({ view: v }) => (
        <li key={v.client.id}>
          <a href={href(`/clients/${v.client.id}`)} className="flex min-h-14 items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium">{v.client.name}</span>
              <span className="block text-sm text-faint">
                {v.client.nextFollowUp && v.client.nextFollowUp > today
                  ? `المتابعة ${relativeDay(v.client.nextFollowUp, today)}`
                  : 'بطاقته فوق'}
              </span>
            </span>
            <span className="shrink-0 font-bold">{formatMoney(v.due)}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
