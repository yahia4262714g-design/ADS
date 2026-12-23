import { maxDate } from './dates'
import { round2 } from './numbers'
import type { Ad, DateStr } from './types'

export const suggestedPrice = (seconds: number, ratePerSecond: number) =>
  round2(Math.max(0, seconds) * ratePerSecond)

export const adPaid = (ad: Ad) =>
  ad.kind === 'paid' ? round2(ad.payments.reduce((s, p) => s + p.amount, 0)) : 0

export const adPaymentDate = (ad: Ad): DateStr | null => maxDate(...ad.payments.map((p) => p.date))

/** الباقي على الإعلان مهما كانت حالته. */
export const adRemaining = (ad: Ad) =>
  ad.kind === 'paid' ? Math.max(0, round2(ad.price - adPaid(ad))) : 0

/** الدين الفعلي: إعلان مدفوع تسلّم ولسا عليه باقي. */
export const adDue = (ad: Ad) => (ad.status === 'delivered' ? adRemaining(ad) : 0)

const sum = (ads: Ad[], f: (a: Ad) => number) => round2(ads.reduce((s, a) => s + f(a), 0))
export const totalPaid = (ads: Ad[]) => sum(ads, adPaid)
export const balanceDue = (ads: Ad[]) => sum(ads, adDue)
/** باقي على إعلانات لسا قيد العمل — بصير دين بعد التسليم. */
export const upcomingDue = (ads: Ad[]) =>
  sum(ads, (a) => (a.status === 'in_progress' ? adRemaining(a) : 0))
