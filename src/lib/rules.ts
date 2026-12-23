import { countDays, daysBetween, maxDate } from './dates'
import { round2 } from './numbers'
import { balanceDue, totalPaid } from './pricing'
import type {
  Ad,
  Client,
  Contact,
  ContactType,
  Dataset,
  DateStr,
  Settings,
  Status,
  TemplateKey,
} from './types'

/** الزبون مع كل المعلومات المحسوبة عنه. */
export interface ClientView {
  client: Client
  contacts: Contact[]
  ads: Ad[]
  lastContact: DateStr | null
  paid: number
  due: number
  /** تاريخ أقدم تسليم عليه باقي */
  dueSince: DateStr | null
  gotFree: boolean
  freeDeliveredOn: DateStr | null
  isPaying: boolean
}

export function buildViews(data: Pick<Dataset, 'clients' | 'contacts' | 'ads'>): ClientView[] {
  const contacts = groupBy(data.contacts, (c) => c.clientId)
  const ads = groupBy(data.ads, (a) => a.clientId)
  return data.clients.map((c) => buildView(c, contacts.get(c.id) ?? [], ads.get(c.id) ?? []))
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const x of xs) {
    const k = key(x)
    const list = m.get(k)
    if (list) list.push(x)
    else m.set(k, [x])
  }
  return m
}

export function buildView(client: Client, contacts: Contact[], ads: Ad[]): ClientView {
  const paid = totalPaid(ads)
  const freeDelivered = ads.filter((a) => a.kind === 'free' && a.status === 'delivered')
  const unpaid = ads.filter((a) => balanceDue([a]) > 0)
  return {
    client,
    contacts,
    ads,
    lastContact: maxDate(...contacts.map((c) => c.date)),
    paid,
    due: balanceDue(ads),
    dueSince: unpaid.map((a) => a.deliveryDate).filter((d) => d !== null).sort()[0] ?? null,
    gotFree: freeDelivered.length > 0 || client.status === 'free_delivered',
    freeDeliveredOn: maxDate(...freeDelivered.map((a) => a.deliveryDate)),
    isPaying: client.status === 'paying' || paid > 0,
  }
}

/** تاريخ آخر نشاط: تواصل أو إعلان مدفوع جديد. لو ما في، تاريخ إضافة الزبون. */
export function lastActivity(v: ClientView, today: DateStr): DateStr {
  const adDates = v.ads
    .filter((a) => a.kind === 'paid')
    // الإعلان المتسلّم بنحسبه بتاريخ تسليمه، عشان إدخال إعلانات قديمة ما يبيّن كأنه نشاط جديد
    .map((a) => (a.status === 'delivered' ? (a.deliveryDate ?? a.createdDate) : a.createdDate))
    .filter((d) => d <= today)
  return maxDate(v.lastContact, ...adDates) ?? v.client.createdDate
}

/** كم يوم صارله الزبون هادي، أو null إذا مش هادي. */
export function quietSince(v: ClientView, today: DateStr, quietDays: number): number | null {
  const { status, nextFollowUp } = v.client
  if (!v.isPaying || status === 'refused' || status === 'postponed') return null
  // تواصلنا معه واتفقنا على موعد: بختفي لحد ما يجي الموعد
  if (nextFollowUp && nextFollowUp > today) return null
  const days = daysBetween(lastActivity(v, today), today)
  return days >= quietDays ? days : null
}

export interface TodayItem {
  view: ClientView
  reasons: string[]
  template: TemplateKey
  overdueDays: number
}

export interface DebtItem extends TodayItem {
  /** بطاقته ظاهرة فوق، أو إله موعد متابعة جاي — بنعرضه سطر مختصر */
  compact: boolean
}

export interface TodayLists {
  overdue: TodayItem[]
  due: TodayItem[]
  quiet: TodayItem[]
  debts: DebtItem[]
  debtTotal: number
  gotFree: ClientView[]
  /** مؤجلين فات موعدهم — بنعرض عددهم بس، حتى ما يضيعوا */
  missedPostponed: number
}

/** "رفض" ما بظهر أبداً، و"مؤجل" بظهر بيوم موعده بس. */
export function visibleToday(c: Client, today: DateStr): boolean {
  if (c.status === 'refused') return false
  if (c.status === 'postponed') return c.nextFollowUp === today
  return true
}

export function pickTemplate(v: ClientView, today: DateStr, s: Settings): TemplateKey {
  if (quietSince(v, today, s.quietDays) !== null) return 'quiet'
  if (v.client.status === 'new' && !v.lastContact) return 'first'
  if (v.client.status === 'paying') return v.due > 0 ? 'payment' : 'afterFree'
  if (v.gotFree) return 'afterFree'
  return 'noReply'
}

const statusReason = (v: ClientView): string => {
  switch (v.client.status) {
    case 'new':
      return 'أول رسالة'
    case 'contacted':
      return 'متابعة، لسا ما رد'
    case 'replied':
      return 'رد عليك، كمّل معه'
    case 'working_free':
      return 'بتشتغل على إعلانه المجاني'
    case 'free_delivered':
      return 'استلم المجاني، شوف رأيه'
    case 'paying':
      return 'متابعة زبون بدفع'
    case 'postponed':
      return 'كان مؤجل لليوم'
    case 'refused':
      return ''
  }
}

export function todayLists(views: ClientView[], today: DateStr, s: Settings): TodayLists {
  const out: TodayLists = {
    overdue: [],
    due: [],
    quiet: [],
    debts: [],
    debtTotal: 0,
    gotFree: [],
    missedPostponed: 0,
  }
  for (const v of views) {
    const c = v.client
    if (c.status === 'postponed' && c.nextFollowUp && c.nextFollowUp < today) out.missedPostponed++
    if (!visibleToday(c, today)) continue

    const quiet = quietSince(v, today, s.quietDays)
    const quietText = quiet !== null ? `هادي من ${countDays(quiet)}` : null
    const overdueDays = c.nextFollowUp ? Math.max(0, daysBetween(c.nextFollowUp, today)) : 0
    const base = { view: v, overdueDays, template: pickTemplate(v, today, s) }
    let carded = true

    if (overdueDays > 0) {
      out.overdue.push({
        ...base,
        reasons: [`متأخر ${countDays(overdueDays)}`, quietText ?? statusReason(v)],
      })
    } else if (c.nextFollowUp === today) {
      out.due.push({ ...base, reasons: [quietText ?? statusReason(v)] })
    } else if (quietText) {
      out.quiet.push({ ...base, reasons: [quietText] })
    } else {
      carded = false
    }

    if (v.due > 0) {
      out.debtTotal += v.due
      out.debts.push({
        ...base,
        template: 'payment',
        reasons: [
          v.dueSince ? `استلم ${agoOrToday(v.dueSince, today)} ولسا ما كمّل الدفع` : 'لسا ما كمّل الدفع',
        ],
        compact: carded || (c.nextFollowUp !== null && c.nextFollowUp > today),
      })
    }
    if (v.gotFree) out.gotFree.push(v)
  }

  out.debtTotal = round2(out.debtTotal)
  out.overdue.sort((a, b) => b.overdueDays - a.overdueDays)
  out.due.sort((a, b) => rank(b) - rank(a))
  out.quiet.sort((a, b) => b.view.paid - a.view.paid)
  out.debts.sort((a, b) => Number(a.compact) - Number(b.compact) || b.view.due - a.view.due)
  // اللي لسا ما دفعوا أول، وبعدين الأحدث تسليماً
  out.gotFree.sort(
    (a, b) =>
      Number(a.paid > 0) - Number(b.paid > 0) ||
      (b.freeDeliveredOn ?? '').localeCompare(a.freeDeliveredOn ?? ''),
  )
  return out
}

function agoOrToday(d: DateStr, today: DateStr) {
  const n = daysBetween(d, today)
  return n <= 0 ? 'اليوم' : n === 1 ? 'مبارح' : `من ${countDays(n)}`
}

/** الأقرب للدفع أول. */
const RANK: Record<Status, number> = {
  paying: 6, free_delivered: 5, working_free: 4, replied: 3, contacted: 2, new: 1, postponed: 1, refused: 0,
}
const rank = (i: TodayItem) => RANK[i.view.client.status]

/** اقتراح حالة بعد تسجيل تواصل. اقتراح بس — المستخدم هو اللي بقرر. */
export function suggestAfterContact(status: Status, type: ContactType): Status | null {
  if (type === 'reply' || type === 'call') {
    return status === 'new' || status === 'contacted' || status === 'postponed' || status === 'refused'
      ? 'replied'
      : null
  }
  return status === 'new' || status === 'postponed' ? 'contacted' : null
}

/** اقتراح حالة بعد حفظ إعلان أو دفعة. */
export function suggestAfterAd(status: Status, ad: Ad): Status | null {
  if (status === 'paying') return null
  if (ad.kind === 'paid') return 'paying'
  if (ad.status === 'delivered') return status === 'free_delivered' ? null : 'free_delivered'
  return status === 'working_free' || status === 'free_delivered' ? null : 'working_free'
}

export function fillTemplate(template: string, name: string): string {
  const clean = name.trim()
  if (clean) return template.replaceAll('{الاسم}', clean)
  return template.replace(/\s*\{الاسم\}/g, '')
}
