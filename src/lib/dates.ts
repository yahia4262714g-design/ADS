import type { DateStr } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** تاريخ اليوم حسب ساعة الجهاز المحلية (مش UTC). */
export function todayStr(now: Date = new Date()): DateStr {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** رقم اليوم من 1970 — حساب تقويمي صافي، ما بتأثر بالتوقيت الصيفي. */
function dayNumber(d: DateStr): number {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number]
  return Math.round(Date.UTC(y, m - 1, day) / 86_400_000)
}

export function isDateStr(v: unknown): v is DateStr {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [y, m, d] = v.split('-').map(Number) as [number, number, number]
  const t = new Date(Date.UTC(y, m - 1, d))
  return y >= 1970 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

export function addDays(d: DateStr, n: number): DateStr {
  const t = new Date((dayNumber(d) + n) * 86_400_000)
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

/** كم يوم من `from` لـ `to` (موجب إذا `to` بعد `from`). */
export function daysBetween(from: DateStr, to: DateStr): number {
  return dayNumber(to) - dayNumber(from)
}

/** DD/MM/YYYY بأرقام 123. */
export function formatDate(d: DateStr): string {
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

export function weekday(d: DateStr): string {
  // 1970-01-01 كان خميس
  return WEEKDAYS[(((dayNumber(d) + 4) % 7) + 7) % 7]!
}

export const monthOf = (d: DateStr) => d.slice(0, 7)

export function maxDate(...ds: (DateStr | null | undefined)[]): DateStr | null {
  let best: DateStr | null = null
  for (const d of ds) if (d && (!best || d > best)) best = d
  return best
}

/** تصريف "يوم" حسب العدد: يوم، يومين، 5 أيام، 12 يوم. */
export function countDays(n: number): string {
  if (n === 1) return 'يوم'
  if (n === 2) return 'يومين'
  const r = n % 100
  return r >= 3 && r <= 10 ? `${n} أيام` : `${n} يوم`
}

/** "اليوم"، "مبارح"، "من 5 أيام"، "بكرا"، "بعد 3 أيام". */
export function relativeDay(d: DateStr, today: DateStr): string {
  const n = daysBetween(d, today)
  if (n === 0) return 'اليوم'
  if (n === 1) return 'مبارح'
  if (n === -1) return 'بكرا'
  return n > 0 ? `من ${countDays(n)}` : `بعد ${countDays(-n)}`
}
