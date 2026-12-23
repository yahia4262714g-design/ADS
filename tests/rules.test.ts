import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/lib/defaults'
import { applyFilters, EMPTY_FILTERS } from '../src/lib/filters'
import { parseAmount } from '../src/lib/numbers'
import { adDue, balanceDue, suggestedPrice, totalPaid, upcomingDue } from '../src/lib/pricing'
import { buildView, buildViews, fillTemplate, quietSince, suggestAfterAd, suggestAfterContact, todayLists } from '../src/lib/rules'
import type { Ad, Client, Contact } from '../src/lib/types'
import { ad, client, contact } from './helpers'

const T = '2026-04-01'
const quiet = (c: Client, k: Contact[] = [], a: Ad[] = [], days = 21) => quietSince(buildView(c, k, a), T, days)
const lists = (clients: Client[], contacts: Contact[] = [], ads: Ad[] = []) =>
  todayLists(buildViews({ clients, contacts, ads }), T, DEFAULT_SETTINGS)
const ids = (xs: { view: { client: Client } }[]) => xs.map((x) => x.view.client.id)

describe('التسعير', () => {
  it('السعر المقترح = الثواني × السعر', () => {
    expect(suggestedPrice(10, 5)).toBe(50)
    expect(suggestedPrice(15, 5)).toBe(75)
    expect(suggestedPrice(7, 0.1)).toBe(0.7)
    expect(suggestedPrice(-3, 5)).toBe(0)
  })
  it('المدفوع والباقي', () => {
    const half = ad('x', { price: 100, payments: [{ amount: 30, date: '2026-03-02' }, { amount: 20, date: '2026-03-09' }] })
    const wip = ad('x', { price: 80, status: 'in_progress', deliveryDate: null })
    const free = ad('x', { kind: 'free', price: 0 })
    const tip = ad('x', { price: 50, payments: [{ amount: 60, date: '2026-03-02' }] })
    expect(adDue(half)).toBe(50)
    expect(totalPaid([half, wip, free, tip])).toBe(110)
    // الزيادة على إعلان ما بتغطي دين إعلان ثاني، واللي قيد العمل لسا مش دين
    expect(balanceDue([half, wip, free, tip])).toBe(50)
    expect(upcomingDue([half, wip, free, tip])).toBe(80)
  })
  it('قراءة الأرقام العربية', () => {
    expect(parseAmount('١٥٠')).toBe(150)
    expect(parseAmount('1,250.5 ₪')).toBe(1250.5)
    expect(parseAmount('١٢٫٥')).toBe(12.5)
    expect(parseAmount('')).toBe(null)
    expect(parseAmount('-5')).toBe(null)
    expect(parseAmount('abc')).toBe(null)
  })
})

describe('الزبون الهادي', () => {
  const pay = (p: Partial<Client> = {}) => client({ status: 'paying', ...p })
  it('حد الـ21 يوم بالزبط', () => {
    const c = pay()
    expect(quiet(c, [contact(c.id, '2026-03-12')])).toBe(null) // 20
    expect(quiet(c, [contact(c.id, '2026-03-11')])).toBe(21)
    expect(quiet(c, [contact(c.id, '2026-03-12')], [], 14)).toBe(20)
  })
  it('إعلان مدفوع جديد بيلغي الهدوء، والمجاني لأ', () => {
    const c = pay()
    const old = [contact(c.id, '2026-01-10')]
    expect(quiet(c, old, [ad(c.id, { deliveryDate: '2026-03-20' })])).toBe(null)
    expect(quiet(c, old, [ad(c.id, { kind: 'free', deliveryDate: '2026-03-20' })])).toBe(81)
  })
  it('إعلان قديم انضاف اليوم بنحسبه بتاريخ تسليمه', () => {
    const c = pay()
    expect(quiet(c, [], [ad(c.id, { deliveryDate: '2026-02-01', createdDate: T })])).toBe(59)
  })
  it('بس الزباين اللي بدفعوا، ومش رفض ولا مؤجل', () => {
    for (const status of ['contacted', 'free_delivered', 'refused', 'postponed'] as const) {
      const c = client({ status })
      expect(quiet(c, [contact(c.id, '2026-01-01')])).toBe(null)
    }
  })
  it('بعد التواصل بختفي لحد موعد المتابعة، حتى لو الموعد أبعد من 21 يوم', () => {
    const c = pay({ nextFollowUp: '2026-04-10' })
    expect(quiet(c, [contact(c.id, '2026-03-01')])).toBe(null)
    c.nextFollowUp = T
    expect(quiet(c, [contact(c.id, '2026-03-01')])).toBe(31)
  })
})

describe('شاشة اليوم', () => {
  it('متأخر، اليوم، وجاي', () => {
    const a = client({ nextFollowUp: '2026-03-30' })
    const b = client({ nextFollowUp: '2026-03-20' })
    const c = client({ nextFollowUp: T })
    const d = client({ nextFollowUp: '2026-04-02' })
    const r = lists([a, b, c, d])
    expect(ids(r.overdue)).toEqual([b.id, a.id])
    expect(r.overdue[1]!.reasons[0]).toBe('متأخر يومين')
    expect(ids(r.due)).toEqual([c.id])
  })
  it('رفض ما بظهر أبداً حتى لو عليه دين وموعد', () => {
    const c = client({ status: 'refused', nextFollowUp: T })
    const r = lists([c], [], [ad(c.id), ad(c.id, { kind: 'free' })])
    expect([r.overdue, r.due, r.quiet, r.debts, r.gotFree].flat()).toEqual([])
  })
  it('مؤجل بظهر بيوم موعده بس', () => {
    const mk = (nextFollowUp: string | null) => client({ status: 'postponed', nextFollowUp })
    const [past, now, next, none] = [mk('2026-03-31'), mk(T), mk('2026-04-02'), mk(null)]
    const r = lists([past, now, next, none], [], [ad(past.id), ad(next.id)])
    expect(ids(r.due)).toEqual([now.id])
    expect([r.overdue, r.quiet, r.debts].flat()).toEqual([])
    expect(r.missedPostponed).toBe(1)
  })
  it('كل زبون إله بطاقة وحدة، والديون كاملة دايماً', () => {
    const late = client({ status: 'paying', nextFollowUp: '2026-03-01' })
    const debtor = client({ status: 'paying' })
    const snoozed = client({ status: 'paying', nextFollowUp: '2026-04-05' })
    const r = lists([late, debtor, snoozed],
      [contact(late.id, '2026-02-01'), contact(debtor.id, '2026-03-30')],
      [ad(late.id, { price: 100 }), ad(debtor.id, { price: 70 }), ad(snoozed.id)])
    expect(ids(r.overdue)).toEqual([late.id])
    expect(r.quiet).toEqual([])
    expect(r.debtTotal).toBe(220)
    expect(r.debts.map((d) => [d.view.client.id, d.compact])).toEqual([[debtor.id, false], [late.id, true], [snoozed.id, true]])
  })
  it('اللي استلموا مجاني', () => {
    const a = client({ status: 'paying' })
    const b = client({ status: 'free_delivered' })
    const c = client()
    const r = lists([a, b, c], [], [ad(a.id, { kind: 'free' }), ad(a.id, { payments: [{ amount: 50, date: T }] }), ad(c.id, { kind: 'free', status: 'in_progress' })])
    expect(r.gotFree.map((v) => v.client.id)).toEqual([b.id, a.id])
  })
})

describe('اقتراح الحالة', () => {
  it('بعد التواصل', () => {
    expect(suggestAfterContact('new', 'first')).toBe('contacted')
    expect(suggestAfterContact('contacted', 'followup')).toBe(null)
    expect(suggestAfterContact('contacted', 'reply')).toBe('replied')
    expect(suggestAfterContact('paying', 'reply')).toBe(null)
  })
  it('بعد الإعلان', () => {
    expect(suggestAfterAd('replied', ad('x', { kind: 'free', status: 'in_progress' }))).toBe('working_free')
    expect(suggestAfterAd('working_free', ad('x', { kind: 'free' }))).toBe('free_delivered')
    expect(suggestAfterAd('free_delivered', ad('x'))).toBe('paying')
    expect(suggestAfterAd('paying', ad('x', { kind: 'free' }))).toBe(null)
  })
  it('القوالب', () => {
    expect(fillTemplate('مرحبا {الاسم}، كيفك {الاسم}', ' دار الورد ')).toBe('مرحبا دار الورد، كيفك دار الورد')
    expect(fillTemplate('مرحبا {الاسم}، أهلين', '')).toBe('مرحبا، أهلين')
  })
})

describe('البحث والفلاتر', () => {
  const a = client({ name: 'مكتبة الأمل', username: 'amal.books', niche: 'مكتبة', city: 'الخليل', phone: '0590000001', status: 'paying' })
  const b = client({ name: 'أزياء سما', username: 'sama_wear', niche: 'ملابس', city: 'دورا', nextFollowUp: '2026-04-03' })
  const c = client({ name: 'كافيه ركن', username: 'rukn', niche: 'كافيه', city: 'الخليل', nextFollowUp: '2026-04-02' })
  const views = buildViews({ clients: [a, b, c], contacts: [contact(a.id, T), contact(b.id, '2026-03-26'), contact(c.id, '2026-03-25')], ads: [ad(a.id, { kind: 'free' })] })
  const run = (p: object) => applyFilters(views, { ...EMPTY_FILTERS, ...p }, T).map((v) => v.client.id)
  it('بحث بدون همزات وبأرقام عربية', () => {
    expect(run({ query: 'مكتبه الامل' })).toEqual([a.id])
    expect(run({ query: '@SAMA' })).toEqual([b.id])
    expect(run({ query: '٠٥٩٠' })).toEqual([a.id])
  })
  it('الفلاتر', () => {
    expect(run({ city: 'الخليل' })).toEqual([a.id, c.id])
    expect(run({ statuses: ['paying'] })).toEqual([a.id])
    expect(run({ free: 'yes' })).toEqual([a.id])
    expect(run({ free: 'no' })).toEqual([b.id, c.id])
    expect(run({ contacted: 'today' })).toEqual([a.id])
    expect(run({ contacted: 'week' })).toEqual([a.id, b.id])
  })
  it('الترتيب', () => {
    expect(run({ sort: 'lastContact' })).toEqual([a.id, b.id, c.id])
    expect(run({ sort: 'nextFollowUp' })).toEqual([c.id, b.id, a.id])
    expect(run({ sort: 'name' })).toEqual([b.id, c.id, a.id])
  })
})
