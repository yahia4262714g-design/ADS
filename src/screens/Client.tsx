import { CalendarClock, Copy, MessageCircle, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { goBack, href, navigate } from '../app/router'
import { useApp } from '../app/state'
import { addDays, countDays, daysBetween, formatDate, relativeDay } from '../lib/dates'
import { formatMoney } from '../lib/numbers'
import { pickTemplate, quietSince, type ClientView } from '../lib/rules'
import { CONTACT_LABEL, type DateStr } from '../lib/types'
import { chatUrl, profileUrl } from '../lib/username'
import { InstagramIcon } from '../ui/InstagramIcon'
import { ConfirmSheet } from '../ui/Sheet'
import { Handle, StatusTag, SubHeader } from '../ui/bits'
import { AdsSection } from './Ads'

export function ClientScreen({ v }: { v: ClientView }) {
  const { today, data, openSheet, change } = useApp()
  const [confirm, setConfirm] = useState(false)
  const c = v.client
  const id = c.id
  const quiet = quietSince(v, today, data.settings.quietDays)
  const late = !!c.nextFollowUp && c.nextFollowUp < today && c.status !== 'refused' && c.status !== 'postponed'
  const action = 'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-surface text-xs text-soft active:bg-raised'

  return (
    <div className="pb-28">
      <SubHeader
        title=""
        back="/clients"
        end={
          <>
            <a href={href(`/clients/${id}/edit`)} className="icon-btn" aria-label="تعديل"><Pencil size={20} /></a>
            <button type="button" className="icon-btn" aria-label="حذف الزبون" onClick={() => setConfirm(true)}><Trash2 size={20} /></button>
          </>
        }
      />
      <h1 className="text-3xl leading-tight font-bold break-words">{c.name}</h1>
      <p className="mt-1 text-soft">
        <Handle username={c.username} />
        {(c.niche || c.city) && <span className="text-faint">، {[c.niche, c.city].filter(Boolean).join('، ')}</span>}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="chip" onClick={() => openSheet({ kind: 'status', clientId: id })} aria-label="غيّر الحالة">
          <StatusTag status={c.status} />
        </button>
        <button
          type="button"
          className={`chip ${late ? '!border-late/50 !text-late' : ''}`}
          onClick={() => openSheet({ kind: 'snooze', clientId: id })}
        >
          <CalendarClock size={18} />
          {c.nextFollowUp
            ? <span>{late ? `متأخر ${countDays(daysBetween(c.nextFollowUp, today))}` : `المتابعة ${relativeDay(c.nextFollowUp, today)}`} <span className="ltr">{formatDate(c.nextFollowUp)}</span></span>
            : 'حدد موعد متابعة'}
        </button>
      </div>
      {quiet !== null && <p className="mt-3 text-accent">زبون هادي: ما في تواصل ولا إعلان جديد {relativeDay(addDays(today, -quiet), today)}.</p>}

      <div className="mt-5 grid grid-cols-3 gap-2">
        <a className={action} href={profileUrl(c.username)} target="_blank" rel="noopener noreferrer"><InstagramIcon size={22} /> الصفحة</a>
        <a className={action} href={chatUrl(c.username)} target="_blank" rel="noopener noreferrer"><MessageCircle size={22} strokeWidth={1.75} /> المحادثة</a>
        <button type="button" className={action} onClick={() => openSheet({ kind: 'message', clientId: id, template: pickTemplate(v, today, data.settings) })}>
          <Copy size={22} strokeWidth={1.75} /> انسخ رسالة
        </button>
      </div>

      {(c.phone || c.notes) && (
        <div className="mt-6 space-y-3">
          {c.phone && (
            <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-11 items-center gap-2 text-text">
              <Phone size={18} className="text-faint" /> <span className="ltr">{c.phone}</span>
            </a>
          )}
          {c.notes && <p className="whitespace-pre-wrap text-soft">{c.notes}</p>}
        </div>
      )}

      <AdsSection v={v} />

      <section className="mt-9">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold">السجل</h2>
          <button type="button" className="chip" onClick={() => openSheet({ kind: 'contact', clientId: id, withDate: true })}>
            <Plus size={18} /> سجّل تواصل
          </button>
        </div>
        <Timeline v={v} today={today} />
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink">
        <div className="mx-auto max-w-xl px-5 pt-3 pb-[max(var(--safe-b),0.75rem)]">
          <button type="button" className="btn-primary w-full" onClick={() => openSheet({ kind: 'contact', clientId: id })}>
            تم التواصل
          </button>
        </div>
      </div>

      {confirm && (
        <ConfirmSheet
          title={`تحذف ${c.name}؟`}
          body="بينحذف مع كل سجل التواصل والإعلانات والدفعات تبعته. بتقدر تتراجع خلال كم ثانية بعد الحذف."
          confirm="احذفه"
          onClose={() => setConfirm(false)}
          onConfirm={async () => {
            if (await change({ deleteClients: [id] }, `انحذف ${c.name}`)) goBack('/clients')
          }}
        />
      )}
    </div>
  )
}

interface Event {
  key: string
  date: DateStr
  title: string
  note?: string
  strong?: boolean
  onClick?: () => void
}

function Timeline({ v, today }: { v: ClientView; today: DateStr }) {
  const { openSheet } = useApp()
  const events: Event[] = [
    ...[...v.contacts]
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
      .map((x) => ({
        key: x.id, date: x.date, title: CONTACT_LABEL[x.type], note: x.note,
        onClick: () => openSheet({ kind: 'contact', clientId: v.client.id, contactId: x.id }),
      })),
    ...v.ads.flatMap((a): Event[] => {
      const open = () => navigate(`/clients/${v.client.id}/ad/${a.id}`)
      const name = a.title || 'بدون عنوان'
      return [
        ...(a.status === 'delivered' && a.deliveryDate
          ? [{ key: `${a.id}-d`, date: a.deliveryDate, title: a.kind === 'free' ? 'استلم إعلان مجاني' : 'استلم إعلان', note: name, strong: true, onClick: open }]
          : [{ key: `${a.id}-c`, date: a.createdDate, title: a.kind === 'free' ? 'بلّشت إعلان مجاني' : 'بلّشت إعلان', note: name, onClick: open }]),
        ...a.payments.map((p, i) => ({
          key: `${a.id}-p${i}`, date: p.date, title: `دفع ${formatMoney(p.amount)}`, note: name, strong: true, onClick: open,
        })),
      ]
    }),
  ]
  // الأحدث أول، وبنفس اليوم اللي انضاف آخر إشي أول
  events.reverse()
  events.sort((a, b) => b.date.localeCompare(a.date))
  events.push({ key: 'created', date: v.client.createdDate, title: 'انضاف للتطبيق' })

  return (
    <ol className="relative ms-1.5 border-s border-line">
      {events.map((e) => {
        const body = (
          <>
            <span className="absolute -start-[4.5px] top-[1.15rem] size-2 rounded-full bg-faint data-strong:bg-accent" data-strong={e.strong || undefined} aria-hidden />
            <span className="flex items-baseline justify-between gap-3">
              <span className={e.strong ? 'font-bold' : 'font-medium'}>{e.title}</span>
              <span className="shrink-0 text-xs text-faint">
                {relativeDay(e.date, today)} <span className="ltr ms-1">{formatDate(e.date)}</span>
              </span>
            </span>
            {e.note && <span className="mt-0.5 block text-sm whitespace-pre-wrap text-soft">{e.note}</span>}
          </>
        )
        return (
          <li key={e.key} className="relative">
            {e.onClick ? (
              <button type="button" onClick={e.onClick} className="block min-h-11 w-full py-2.5 ps-5 text-start">{body}</button>
            ) : (
              <div className="min-h-11 py-2.5 ps-5">{body}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
