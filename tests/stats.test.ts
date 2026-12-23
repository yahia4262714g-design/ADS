import { describe, expect, it } from 'vitest'
import { buildViews } from '../src/lib/rules'
import { computeStats, rate } from '../src/lib/stats'
import { ad, client, contact } from './helpers'

const T = '2026-04-15'

describe('الأرقام', () => {
  it('بدون بيانات ما في نسب ولا NaN', () => {
    const s = computeStats([], T)
    expect(s.replyRate.percent).toBe(null)
    expect(s.conversion.percent).toBe(null)
    expect(s.average).toBe(null)
    expect(rate(3, 4).percent).toBe(null)
    expect(rate(2, 5).percent).toBe(40)
  })
  it('المراسلة والرد والتحويل', () => {
    const c = [
      client({ status: 'new' }),
      client({ status: 'contacted' }),
      client({ status: 'contacted' }),
      client({ status: 'refused' }),
      client({ status: 'replied' }),
      client({ status: 'paying', niche: 'ملابس' }),
      client({ status: 'free_delivered', niche: 'ملابس ' }),
      client({ status: 'paying' }),
    ]
    const [, , withReply, , , conv, , paidFirst] = c as [any, any, any, any, any, any, any, any]
    const s = computeStats(buildViews({
      clients: c,
      contacts: [contact(withReply.id, '2026-04-01', { type: 'reply' })],
      ads: [
        ad(conv.id, { kind: 'free', price: 0, deliveryDate: '2026-02-01' }),
        ad(conv.id, { price: 100, payments: [{ amount: 40, date: '2026-03-31' }, { amount: 60, date: '2026-04-01' }] }),
        // دفع قبل ما ياخذ المجاني: مش تحويل
        ad(paidFirst.id, { price: 50, payments: [{ amount: 50, date: '2026-01-05' }] }),
        ad(paidFirst.id, { kind: 'free', price: 0, deliveryDate: '2026-02-01' }),
      ],
    }), T)
    expect(s.messaged).toBe(7)
    expect(s.replied).toBe(5)
    expect(s.replyRate.percent).toBe(71)
    expect(s.freeAds).toBe(3)
    expect(s.conversion).toEqual({ part: 1, whole: 3, percent: null })
    expect(s.incomeMonth).toBe(60)
    expect(s.incomeTotal).toBe(150)
    expect(s.average).toBe(null)
    expect(s.niches[0]).toMatchObject({ niche: 'ملابس', clients: 2, gotFree: 2, paid: 1, income: 100 })
  })
})
