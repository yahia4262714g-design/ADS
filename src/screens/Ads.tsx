import { ExternalLink, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { goBack, href } from '../app/router'
import { queueSheet, useApp } from '../app/state'
import { formatDate } from '../lib/dates'
import { newId } from '../lib/ids'
import { formatMoney, formatNumber, parseAmount, round2 } from '../lib/numbers'
import { adPaid, adRemaining, suggestedPrice, upcomingDue } from '../lib/pricing'
import { suggestAfterAd, type ClientView } from '../lib/rules'
import { soundForAd } from '../lib/sounds'
import { AD_KIND_LABEL, AD_STATUS_LABEL, type Ad, type AdKind, type AdStatus, type DateStr } from '../lib/types'
import { ConfirmSheet } from '../ui/Sheet'
import { BottomBar, SubHeader } from '../ui/bits'
import { Choices, DateField, TextField } from '../ui/fields'

/** قسم الإعلانات والحساب بصفحة الزبون. */
export function AdsSection({ v }: { v: ClientView }) {
  const base = `/clients/${v.client.id}/ad`
  const upcoming = upcomingDue(v.ads)
  // قيد العمل أول، وبعدين الأحدث
  const ads = [...v.ads].sort(
    (a, b) =>
      Number(a.status === 'delivered') - Number(b.status === 'delivered') ||
      (b.deliveryDate ?? b.createdDate).localeCompare(a.deliveryDate ?? a.createdDate),
  )
  return (
    <section className="mt-9">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xl font-bold">الإعلانات</h2>
        <a href={href(`${base}/new`)} className="chip"><Plus size={18} /> إعلان جديد</a>
      </div>
      {ads.length === 0 ? (
        <p className="text-soft">لسا ما عملتله إعلان.</p>
      ) : (
        <>
          {(v.paid > 0 || v.due > 0 || upcoming > 0) && (
            <dl className="mb-4 grid grid-cols-2 gap-4 border-y border-line py-3">
              <div>
                <dt className="text-sm text-faint">دفع لهلأ</dt>
                <dd className="text-2xl font-bold">{formatMoney(v.paid)}</dd>
              </div>
              <div>
                <dt className="text-sm text-faint">باقي عليه</dt>
                <dd className={`text-2xl font-bold ${v.due > 0 ? 'text-accent' : ''}`}>{formatMoney(v.due)}</dd>
              </div>
              {upcoming > 0 && <dd className="col-span-2 -mt-2 text-sm text-soft">و{formatMoney(upcoming)} على إعلان لسا قيد العمل، بتصير عليه بعد التسليم.</dd>}
            </dl>
          )}
          <ul className="space-y-2">
            {ads.map((a) => <AdRow key={a.id} a={a} to={`${base}/${a.id}`} />)}
          </ul>
        </>
      )}
    </section>
  )
}

function AdRow({ a, to }: { a: Ad; to: string }) {
  const left = adRemaining(a)
  return (
    <li className="card flex items-center">
      <a href={href(to)} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-3 active:bg-raised">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{a.title || 'إعلان بدون عنوان'}</span>
          <span className="block text-sm text-faint">
            {AD_KIND_LABEL[a.kind]}، {formatNumber(a.durationSec)} ث، {a.status === 'delivered' ? 'تسلّم' : 'قيد العمل'}
            {a.deliveryDate && (
              <>
                {a.status === 'in_progress' && '، التسليم'} <span className="ltr">{formatDate(a.deliveryDate)}</span>
              </>
            )}
          </span>
        </span>
        {a.kind === 'paid' && (
          <span className="shrink-0 text-end">
            <span className="block font-bold">{formatMoney(a.price)}</span>
            <span className={`block text-xs ${left > 0 && a.status === 'delivered' ? 'text-accent' : 'text-faint'}`}>
              {left > 0 ? `باقي ${formatMoney(left)}` : 'مدفوع كامل'}
            </span>
          </span>
        )}
      </a>
      {isWebLink(a.link) && (
        <a href={a.link} target="_blank" rel="noopener noreferrer" className="icon-btn me-1" aria-label={`افتح رابط ${a.title || 'الإعلان'}`}>
          <ExternalLink size={19} />
        </a>
      )}
    </li>
  )
}

/** بنفتح بس روابط ويب عادية. */
const isWebLink = (s: string) => /^https?:\/\/\S+$/i.test(s)

const DURATIONS = [10, 15, 20, 30]

interface PayRow {
  amount: string
  date: DateStr
}

export function AdScreen({ v, ad }: { v: ClientView; ad?: Ad }) {
  const { today, data, change, notify } = useApp()
  const rate = data.settings.ratePerSecond
  const back = `/clients/${v.client.id}`
  const [title, setTitle] = useState(ad?.title ?? '')
  const [kind, setKind] = useState<AdKind>(ad?.kind ?? (v.gotFree || v.isPaying ? 'paid' : 'free'))
  const [duration, setDuration] = useState(String(ad?.durationSec ?? 10))
  // null = السعر لسا ماشي مع المقترح. إعلان قديم سعره ثابت دايماً.
  const [price, setPrice] = useState<string | null>(ad && ad.kind === 'paid' ? String(ad.price) : null)
  const [status, setStatus] = useState<AdStatus>(ad?.status ?? 'in_progress')
  const [delivery, setDelivery] = useState<DateStr | null>(ad?.deliveryDate ?? null)
  const [payments, setPayments] = useState<PayRow[]>(ad?.payments.map((p) => ({ amount: String(p.amount), date: p.date })) ?? [])
  const [link, setLink] = useState(ad?.link ?? '')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  const secs = parseAmount(duration)
  const suggested = suggestedPrice(secs ?? 0, rate)
  const priceText = price ?? String(suggested)
  const priceNum = parseAmount(priceText)
  const amounts = payments.map((p) => parseAmount(p.amount))
  const paid = round2(amounts.reduce<number>((s, a) => s + (a ?? 0), 0))
  const left = Math.max(0, round2((priceNum ?? 0) - paid))
  const cleanLink = link.trim() && !/^[a-z]+:/i.test(link.trim()) ? `https://${link.trim()}` : link.trim()

  const errors = {
    duration: !secs ? 'اكتب المدة بالثواني' : null,
    price: kind === 'paid' && priceNum === null ? 'اكتب السعر' : null,
    payment: kind === 'paid' && amounts.some((a) => !a) ? 'اكتب مبلغ لكل دفعة أو احذفها' : null,
    link: cleanLink && !isWebLink(cleanLink) ? 'الرابط مش مزبوط' : null,
  }
  const bad = Object.values(errors).some(Boolean)

  const save = async () => {
    setTried(true)
    if (bad || busy) return
    setBusy(true)
    const row: Ad = {
      id: ad?.id ?? newId(), updatedAt: '', clientId: v.client.id, title: title.trim(), kind,
      durationSec: secs!, price: kind === 'paid' ? priceNum! : 0, status,
      deliveryDate: status === 'delivered' ? (delivery ?? today) : delivery,
      payments: kind === 'paid' ? payments.map((p, i) => ({ amount: amounts[i]!, date: p.date })) : [],
      link: cleanLink, createdDate: ad?.createdDate ?? today,
    }
    const undo = await change({ putAds: [row] }, null)
    if (!undo) return setBusy(false)
    const lead = ad ? 'انحفظ الإعلان' : 'انضاف الإعلان'
    notify(lead, [undo], soundForAd(ad, row))
    const to = suggestAfterAd(v.client.status, row)
    if (to) queueSheet({ kind: 'suggest', clientId: v.client.id, to, lead })
    goBack(back)
  }

  return (
    <div className="pb-28">
      <SubHeader
        title={ad ? 'الإعلان' : `إعلان لـ${v.client.name}`}
        back={back}
        end={ad && <button type="button" className="icon-btn" aria-label="حذف الإعلان" onClick={() => setConfirm(true)}><Trash2 size={20} /></button>}
      />
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <TextField label="عنوان الإعلان" value={title} onChange={setTitle} placeholder="مثلاً: عرض العيد" enterKeyHint="done" />
        <Choices
          label="النوع"
          options={(['free', 'paid'] as const).map((k) => ({ value: k, label: AD_KIND_LABEL[k] }))}
          value={kind}
          onChange={(k) => (k === 'free' && payments.length ? notify('احذف الدفعات أول، بعدين حوّله لمجاني', undefined, 'error') : setKind(k))}
        />
        <div>
          <TextField label="المدة بالثواني" inputMode="numeric" value={duration} onChange={setDuration} error={tried ? errors.duration : null} />
          <div className="mt-2">
            <Choices label="مدة جاهزة" hideLabel options={DURATIONS.map((d) => ({ value: d, label: `${d} ث` }))} value={secs} onChange={(d) => setDuration(String(d))} />
          </div>
        </div>
        {kind === 'paid' && (
          <TextField
            label="السعر (₪)"
            inputMode="decimal"
            value={priceText}
            onChange={setPrice}
            error={tried ? errors.price : null}
            hint={
              secs && priceNum !== suggested ? (
                <button type="button" className="min-h-11 text-start text-accent" onClick={() => setPrice(ad ? String(suggested) : null)}>
                  المقترح {formatMoney(suggested)}، استخدمه
                </button>
              ) : (
                `${formatNumber(secs ?? 0)} ث × ${formatMoney(rate)} للثانية`
              )
            }
          />
        )}
        <Choices
          label="الحالة"
          options={(['in_progress', 'delivered'] as const).map((s) => ({ value: s, label: AD_STATUS_LABEL[s] }))}
          value={status}
          onChange={(s) => {
            setStatus(s)
            // موعد متوقع بالمستقبل ما بنفع كتاريخ تسليم فعلي
            if (s === 'delivered' && (!delivery || delivery > today)) setDelivery(today)
          }}
        />
        <DateField
          label={status === 'delivered' ? 'تاريخ التسليم' : 'موعد التسليم المتوقع (اختياري)'}
          value={delivery}
          onChange={setDelivery}
          today={today}
          max={status === 'delivered' ? today : undefined}
          clearable={status === 'in_progress'}
        />
        {kind === 'paid' && (
          <fieldset>
            <legend className="mb-1.5 flex w-full items-baseline justify-between text-sm text-soft">
              الدفعات
              <span className={left > 0 ? 'text-text' : 'text-faint'}>{left > 0 ? `باقي ${formatMoney(left)}` : 'مدفوع كامل'}</span>
            </legend>
            <ul className="space-y-3">
              {payments.map((p, i) => {
                const set = (x: Partial<PayRow>) => setPayments(payments.map((q, k) => (k === i ? { ...q, ...x } : q)))
                return (
                  <li key={i} className="card grid grid-cols-[1fr_auto] items-start gap-x-1 gap-y-3 p-3">
                    <TextField label="المبلغ (₪)" inputMode="decimal" className="!bg-ink" value={p.amount} onChange={(amount) => set({ amount })} />
                    <button type="button" className="icon-btn mt-7" aria-label={`احذف الدفعة ${i + 1}`} onClick={() => setPayments(payments.filter((_, k) => k !== i))}>
                      <X size={20} />
                    </button>
                    <div className="col-span-2">
                      <DateField label="تاريخ الدفع" value={p.date} onChange={(d) => d && set({ date: d })} today={today} max={today} />
                    </div>
                  </li>
                )
              })}
            </ul>
            {tried && errors.payment && <p role="alert" className="mt-2 text-sm text-accent">{errors.payment}</p>}
            {(left > 0 || payments.length === 0) && (
              <button
                type="button"
                className="btn-quiet mt-3 w-full"
                onClick={() => setPayments([...payments, { amount: left ? String(left) : '', date: today }])}
              >
                <Plus size={20} /> سجّل دفعة{left > 0 && ` ${formatMoney(left)}`}
              </button>
            )}
          </fieldset>
        )}
        <TextField
          label="رابط الإعلان (اختياري)" dir="ltr" className="text-left" inputMode="url" autoCapitalize="none" autoCorrect="off"
          value={link} onChange={setLink} error={tried ? errors.link : null}
        />
        <BottomBar>
          <button type="submit" className="btn-primary flex-1" disabled={busy}>احفظ الإعلان</button>
        </BottomBar>
      </form>
      {confirm && ad && (
        <ConfirmSheet
          title="تحذف الإعلان؟"
          body={adPaid(ad) > 0 ? `بينحذف مع دفعاته (${formatMoney(adPaid(ad))}) من الأرقام كمان.` : 'بينحذف من صفحة الزبون ومن الأرقام.'}
          confirm="احذفه"
          onClose={() => setConfirm(false)}
          onConfirm={async () => {
            if (await change({ deleteAds: [ad.id] }, 'انحذف الإعلان')) goBack(back)
          }}
        />
      )}
    </div>
  )
}
