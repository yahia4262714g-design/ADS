import { addDays } from './dates'
import { toWesternDigits } from './numbers'
import type { ClientView } from './rules'
import type { DateStr, Status } from './types'

export type FreeFilter = 'all' | 'yes' | 'no'
export type ContactedFilter = 'all' | 'today' | 'week'
export type SortKey = 'lastContact' | 'nextFollowUp' | 'name'

export interface ClientFilters {
  query: string
  statuses: Status[]
  niche: string
  city: string
  free: FreeFilter
  contacted: ContactedFilter
  owes: boolean
  sort: SortKey
}

export const EMPTY_FILTERS: ClientFilters = {
  query: '',
  statuses: [],
  niche: '',
  city: '',
  free: 'all',
  contacted: 'all',
  owes: false,
  sort: 'lastContact',
}

/** توحيد الحروف العربية: أحمد = احمد، مكتبة = مكتبه، وبدون تشكيل. */
export function normalize(s: string): string {
  return toWesternDigits(s)
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

export function applyFilters(views: ClientView[], f: ClientFilters, today: DateStr): ClientView[] {
  const words = normalize(f.query.replace(/@/g, '')).split(' ').filter(Boolean)
  // آخر 7 أيام شاملة اليوم
  const weekStart = addDays(today, -6)
  const list = views.filter((v) => {
    const c = v.client
    if (f.statuses.length && !f.statuses.includes(c.status)) return false
    if (f.niche && normalize(c.niche) !== normalize(f.niche)) return false
    if (f.city && normalize(c.city) !== normalize(f.city)) return false
    if (f.free === 'yes' && !v.gotFree) return false
    if (f.free === 'no' && v.gotFree) return false
    if (f.owes && v.due <= 0) return false
    if (f.contacted === 'today' && !v.contacts.some((x) => x.date === today)) return false
    if (f.contacted === 'week' && !v.contacts.some((x) => x.date >= weekStart && x.date <= today)) return false
    if (words.length) {
      const hay = normalize([c.name, c.username, c.niche, c.city, c.phone, c.notes].join(' '))
      if (!words.every((w) => hay.includes(w))) return false
    }
    return true
  })
  const byName = (a: ClientView, b: ClientView) => a.client.name.localeCompare(b.client.name, 'ar')
  return list.sort((a, b) => {
    if (f.sort === 'name') return byName(a, b)
    if (f.sort === 'nextFollowUp') {
      // الأقرب أول، واللي بدون موعد بالآخر
      return (a.client.nextFollowUp ?? '9').localeCompare(b.client.nextFollowUp ?? '9') || byName(a, b)
    }
    // الأحدث تواصل أول، واللي ما تواصلنا معه بالآخر
    return (b.lastContact ?? '').localeCompare(a.lastContact ?? '') || byName(a, b)
  })
}

export const activeFilterCount = (f: ClientFilters) =>
  f.statuses.length +
  Number(!!f.niche) +
  Number(!!f.city) +
  Number(f.free !== 'all') +
  Number(f.contacted !== 'all') +
  Number(f.owes)

/** قيم مميزة مرتبة حسب الأكثر استخداماً. */
export function distinct(values: string[]): string[] {
  const m = new Map<string, { label: string; n: number }>()
  for (const v of values) {
    const label = v.trim()
    if (!label) continue
    const k = normalize(label)
    const e = m.get(k)
    if (e) e.n++
    else m.set(k, { label, n: 1 })
  }
  return [...m.values()].sort((a, b) => b.n - a.n).map((e) => e.label)
}
