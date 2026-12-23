import { useMemo } from 'react'
import { href } from '../app/router'
import { useApp } from '../app/state'
import { countAds, countClients, countNoun, formatMoney, formatNumber } from '../lib/numbers'
import { computeStats, MIN_FOR_AVERAGE, MIN_FOR_RATE, type NicheRow, type Rate } from '../lib/stats'
import { Empty, PageTitle } from '../ui/bits'
import { EMPTY_FILTERS } from '../lib/filters'
import { setClientFilters } from './Clients'

const NOT_ENOUGH = 'ما في بيانات كافية'


export function NumbersScreen() {
  const { views, today } = useApp()
  const s = useMemo(() => computeStats(views, today), [views, today])
  const [y, m] = today.split('-')

  if (s.clients === 0) {
    return (
      <>
        <PageTitle title="الأرقام" />
        <Empty
          title={NOT_ENOUGH}
          body="لما تضيف زباين وتسجّل تواصل وإعلانات، بتشوف هون شو بجيب نتيجة."
          action={<a href={href('/add')} className="btn-primary">أضف زبون</a>}
        />
      </>
    )
  }

  return (
    <>
      <PageTitle title="الأرقام" />
      <section aria-labelledby="money">
        <h2 id="money" className="text-soft">دخل شهر {Number(m)}/{y}</h2>
        <p className="text-5xl leading-tight font-bold">{formatMoney(s.incomeMonth)}</p>
        <dl className="mt-4 divide-y divide-line border-y border-line">
          <Line label="الدخل من البداية" value={formatMoney(s.incomeTotal)} note={s.paidClients ? `من ${countClients(s.paidClients)}` : undefined} />
          <Line
            label="متوسط الزبون اللي بدفع"
            value={s.average === null ? null : formatMoney(s.average)}
            note={
              s.average === null
                ? `${s.paidClients ? `دفع لهلأ ${countClients(s.paidClients)}` : 'لسا ما حدا دفع'}، وبنحسبه من ${MIN_FOR_AVERAGE} وطالع`
                : `${formatMoney(s.incomeTotal)} على ${countClients(s.paidClients)}`
            }
          />
          <a
            href={href('/clients')}
            onClick={() => setClientFilters({ ...EMPTY_FILTERS, owes: true })}
            className="block"
          >
            <Line label="إلك عند الزباين" value={formatMoney(s.dueTotal)} accent={s.dueTotal > 0} />
          </a>
        </dl>
      </section>

      <section className="mt-10" aria-labelledby="path">
        <h2 id="path" className="mb-4 text-xl font-bold">من أول رسالة لأول دفعة</h2>
        <ul className="space-y-4">
          <Bar label="راسلتهم" n={s.messaged} max={s.messaged} />
          <Bar label="ردوا عليك" n={s.replied} max={s.messaged} />
          <Bar label="أخذوا إعلان مجاني" n={s.freeClients} max={s.messaged} />
          <Bar label="دفعوا بعد المجاني" n={s.converted} max={s.messaged} />
        </ul>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <RateBox label="نسبة الرد" r={s.replyRate} text={`رد ${s.replied} من ${s.messaged}`} />
          <RateBox label="من مجاني لمدفوع" r={s.conversion} text={`دفع ${s.converted} من ${s.freeClients}`} />
        </div>
        <p className="mt-3 text-sm text-faint">
          {s.freeAds ? `سلّمت ${countAds(s.freeAds)} مجاني لهلأ.` : 'لسا ما سلّمت إعلان مجاني.'}
        </p>
      </section>

      <section className="mt-10" aria-labelledby="niches">
        <h2 id="niches" className="mb-1 text-xl font-bold">حسب المجال</h2>
        <ul className="divide-y divide-line">
          {s.niches.map((n) => <Niche key={n.niche} n={n} />)}
        </ul>
      </section>
    </>
  )
}

function Line({ label, value, note, accent }: { label: string; value: string | null; note?: string; accent?: boolean }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2.5">
      <dt>
        {label}
        {note && <span className="block text-sm text-faint">{note}</span>}
      </dt>
      <dd className={value === null ? 'text-end text-sm text-soft' : `shrink-0 text-lg font-bold ${accent ? 'text-accent' : ''}`}>
        {value ?? NOT_ENOUGH}
      </dd>
    </div>
  )
}

function Bar({ label, n, max }: { label: string; n: number; max: number }) {
  const w = max ? (Math.min(n, max) / max) * 100 : 0
  return (
    <li>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-soft">{label}</span>
        <span className="font-bold">{formatNumber(n)}</span>
      </div>
      <div className="h-2 rounded-e-sm bg-surface" aria-hidden>
        <div className="h-full rounded-e-sm bg-accent" style={{ width: `${w}%`, minWidth: n ? 4 : 0 }} />
      </div>
    </li>
  )
}

function RateBox({ label, r, text }: { label: string; r: Rate; text: string }) {
  return (
    <div className="card p-4">
      <h3 className="text-sm text-soft">{label}</h3>
      {r.percent === null ? (
        <>
          <p className="my-1 font-bold">{NOT_ENOUGH}</p>
          <p className="text-sm text-faint">{r.whole ? `${text}، وبنحسبها من ${MIN_FOR_RATE} وطالع` : `بنحسبها من ${MIN_FOR_RATE} زباين وطالع`}</p>
        </>
      ) : (
        <>
          <p className="text-3xl leading-snug font-bold"><span className="ltr">{r.percent}%</span></p>
          <p className="text-sm text-faint">{text}</p>
        </>
      )}
    </div>
  )
}

function Niche({ n }: { n: NicheRow }) {
  const parts = [
    n.messaged ? `راسلت ${n.messaged}` : 'لسا ما راسلت حدا',
    n.messaged > 0 && `رد ${n.replied}${n.replyRate.percent !== null ? ` (${n.replyRate.percent}%)` : ''}`,
    n.gotFree > 0 && `أخذ مجاني ${n.gotFree}`,
    n.paid > 0 && `دفع ${n.paid}`,
  ].filter(Boolean)
  return (
    <li className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="font-bold">
          {n.niche} <span className="text-sm font-normal text-faint">{countNoun(n.clients, 'محل واحد', 'محلين', 'محلات', 'محل')}</span>
        </p>
        <p className="text-sm text-soft">{parts.join('، ')}</p>
      </div>
      <p className={`shrink-0 font-bold ${n.income ? '' : 'text-faint'}`}>{formatMoney(n.income)}</p>
    </li>
  )
}
