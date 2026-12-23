/** يحوّل الأرقام الهندية/الفارسية (٠١٢ / ۰۱۲) لأرقام 012. */
export function toWesternDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
}

/** يقرأ رقم موجب من نص المستخدم. يرجّع null إذا فاضي أو مش رقم. */
export function parseAmount(s: string): number | null {
  const t = toWesternDigits(s).replace(/[٬,\s₪]/g, '').replace('٫', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null
  return round2(Number(t))
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n)
}

export const formatMoney = (n: number) => `${formatNumber(n)} ₪`

/** تصريف العدد مع الاسم: زبون واحد، زبونين، 5 زباين، 12 زبون. */
export function countNoun(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one
  if (n === 2) return two
  const r = n % 100
  return `${formatNumber(n)} ${(r >= 3 && r <= 10) || n === 0 ? few : many}`
}

export const countClients = (n: number) => countNoun(n, 'زبون واحد', 'زبونين', 'زباين', 'زبون')
export const countAds = (n: number) => countNoun(n, 'إعلان واحد', 'إعلانين', 'إعلانات', 'إعلان')
