import { monthOf } from './dates'
import { normalize } from './filters'
import { round2 } from './numbers'
import type { ClientView } from './rules'
import type { DateStr, Status } from './types'

/** أقل عدد بنطلع عليه نسبة مئوية. أقل من هيك النسبة بتضلل. */
export const MIN_FOR_RATE = 5
/** أقل عدد زباين دافعين بنطلع عليه متوسط. */
export const MIN_FOR_AVERAGE = 3

export interface Rate {
  part: number
  whole: number
  /** نسبة مئوية مقرّبة، أو null إذا ما في بيانات كافية */
  percent: number | null
}

export const rate = (part: number, whole: number): Rate => ({
  part,
  whole,
  percent: whole >= MIN_FOR_RATE ? Math.round((part / whole) * 100) : null,
})

const MESSAGED: Status[] = ['contacted', 'replied', 'working_free', 'free_delivered', 'paying', 'refused']
const REPLIED: Status[] = ['replied', 'working_free', 'free_delivered', 'paying']

export const hasReplied = (v: ClientView) =>
  REPLIED.includes(v.client.status) || v.ads.length > 0 || v.contacts.some((c) => c.type === 'reply' || c.type === 'call')

export const wasMessaged = (v: ClientView) =>
  MESSAGED.includes(v.client.status) || v.contacts.length > 0 || hasReplied(v)

/** استلم مجاني، وبعدها (أو بنفس اليوم) دفع. */
export function convertedFromFree(v: ClientView): boolean {
  if (!v.gotFree) return false
  const firstFree = v.ads
    .filter((a) => a.kind === 'free' && a.status === 'delivered' && a.deliveryDate)
    .map((a) => a.deliveryDate!)
    .sort()[0]
  return v.ads.some(
    (a) => a.kind === 'paid' && a.payments.some((p) => p.amount > 0 && (!firstFree || p.date >= firstFree)),
  )
}

export interface NicheRow {
  niche: string
  clients: number
  messaged: number
  replied: number
  gotFree: number
  paid: number
  income: number
  replyRate: Rate
}

export interface Stats {
  clients: number
  messaged: number
  replied: number
  replyRate: Rate
  freeAds: number
  freeClients: number
  converted: number
  conversion: Rate
  paidClients: number
  incomeMonth: number
  incomeTotal: number
  dueTotal: number
  /** null إذا ما في بيانات كافية */
  average: number | null
  niches: NicheRow[]
}

export function computeStats(views: ClientView[], today: DateStr): Stats {
  const month = monthOf(today)
  let freeAds = 0
  let incomeMonth = 0
  for (const v of views) {
    const delivered = v.ads.filter((a) => a.kind === 'free' && a.status === 'delivered').length
    // زبون حالته "استلم المجاني" بس إعلانه مش مسجّل: بنحسبه إعلان واحد
    freeAds += Math.max(delivered, v.gotFree ? 1 : 0)
    for (const a of v.ads) {
      if (a.kind !== 'paid') continue
      for (const p of a.payments) if (monthOf(p.date) === month) incomeMonth += p.amount
    }
  }
  const messaged = views.filter(wasMessaged).length
  const replied = views.filter(hasReplied).length
  const free = views.filter((v) => v.gotFree)
  const converted = free.filter(convertedFromFree).length
  const paidClients = views.filter((v) => v.paid > 0).length
  const incomeTotal = round2(views.reduce((s, v) => s + v.paid, 0))

  const groups = new Map<string, { label: string; views: ClientView[] }>()
  for (const v of views) {
    const label = v.client.niche.trim() || 'بدون مجال'
    const g = groups.get(normalize(label))
    if (g) g.views.push(v)
    else groups.set(normalize(label), { label, views: [v] })
  }
  const niches = [...groups.values()]
    .map(({ label, views: g }): NicheRow => {
      const m = g.filter(wasMessaged).length
      const r = g.filter(hasReplied).length
      return {
        niche: label,
        clients: g.length,
        messaged: m,
        replied: r,
        gotFree: g.filter((v) => v.gotFree).length,
        paid: g.filter((v) => v.paid > 0).length,
        income: round2(g.reduce((s, v) => s + v.paid, 0)),
        replyRate: rate(r, m),
      }
    })
    .sort((a, b) => b.income - a.income || b.paid - a.paid || b.clients - a.clients)

  return {
    clients: views.length,
    messaged,
    replied,
    replyRate: rate(replied, messaged),
    freeAds,
    freeClients: free.length,
    converted,
    conversion: rate(converted, free.length),
    paidClients,
    incomeMonth: round2(incomeMonth),
    incomeTotal,
    dueTotal: round2(views.reduce((s, v) => s + v.due, 0)),
    average: paidClients >= MIN_FOR_AVERAGE ? round2(incomeTotal / paidClients) : null,
    niches,
  }
}
