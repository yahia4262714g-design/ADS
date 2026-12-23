import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { DexieStore } from '../src/data/dexieStore'
import { DuplicateUsernameError, type Snapshot } from '../src/data/store'
import { adsCsv, BackupError, clientsCsv, mergeDatasets, parseBackup, serializeBackup } from '../src/lib/backup'
import { DEFAULT_SETTINGS } from '../src/lib/defaults'
import { buildViews } from '../src/lib/rules'
import type { Dataset } from '../src/lib/types'
import { ad, client, contact, dataset } from './helpers'

let i = 0
let store: DexieStore
beforeEach(() => { store = new DexieStore(`t${i++}`) })
const snap = () => new Promise<Snapshot>((res, rej) => {
  const stop = store.subscribe((s) => { res(s); queueMicrotask(() => stop()) }, rej)
})
const strip = (d: Dataset) => JSON.parse(JSON.stringify(d, (k, v) => (k === 'updatedAt' || k === 'meta' ? undefined : v)))

describe('التخزين', () => {
  it('حذف زبون مع كل سجلاته، والتراجع بيرجّع كل إشي', async () => {
    const c = client()
    await store.apply({ putClients: [c], putContacts: [contact(c.id, '2026-01-02')], putAds: [ad(c.id)] })
    const before = strip(await snap())
    const undo = await store.apply({ deleteClients: [c.id] })
    expect(await snap()).toMatchObject({ clients: [], contacts: [], ads: [] })
    await store.apply(undo)
    expect(strip(await snap())).toEqual(before)
  })
  it('التراجع عن تواصل بيرجّع الموعد القديم', async () => {
    const c = client({ nextFollowUp: '2026-01-05' })
    await store.apply({ putClients: [c] })
    const undo = await store.apply({ putContacts: [contact(c.id, '2026-01-05')], patchClients: [{ id: c.id, patch: { nextFollowUp: '2026-01-08' } }] })
    expect((await snap()).clients[0]!.nextFollowUp).toBe('2026-01-08')
    await store.apply(undo)
    const s = await snap()
    expect(s.clients[0]!.nextFollowUp).toBe('2026-01-05')
    expect(s.contacts).toEqual([])
  })
  it('ممنوع حسابين بنفس الاسم، وما بينحفظ إشي من العملية', async () => {
    await store.apply({ putClients: [client({ username: 'same' })] })
    await expect(store.apply({ putClients: [client({ username: 'other' }), client({ username: 'same' })] })).rejects.toBeInstanceOf(DuplicateUsernameError)
    expect((await snap()).clients.length).toBe(1)
  })
  it('تغيير سعر الثانية ما بغيّر الإعلانات القديمة', async () => {
    const c = client()
    await store.apply({ putClients: [c], putAds: [ad(c.id, { price: 50 })] })
    await store.saveSettings({ ratePerSecond: 8 })
    const s = await snap()
    expect(s.settings.ratePerSecond).toBe(8)
    expect(s.settings.templates).toEqual(DEFAULT_SETTINGS.templates)
    expect(s.ads[0]!.price).toBe(50)
  })
  it('استبدال البيانات بيحفظ نقطة استرجاع قبلها، وبيضل آخر 3', async () => {
    const old = client({ name: 'القديم' })
    await store.apply({ putClients: [old] })
    await store.replaceAll(dataset({ clients: [client({ name: 'الجديد' })] }), 'استيراد')
    expect((await snap()).clients[0]!.name).toBe('الجديد')
    const [p] = await store.listRestorePoints()
    expect(p!.data.clients[0]!.name).toBe('القديم')
    await store.replaceAll(p!.data, 'رجوع')
    expect((await snap()).clients[0]!.name).toBe('القديم')
    for (let k = 0; k < 4; k++) await store.replaceAll(p!.data, 'رجوع')
    expect((await store.listRestorePoints()).length).toBe(3)
  })
  it('استبدال فاشل ما بيمس البيانات الموجودة', async () => {
    await store.apply({ putClients: [client({ name: 'الأصلي' })] })
    const bad = dataset({ clients: [client({ username: 'd' }), client({ username: 'd' })] })
    await expect(store.replaceAll(bad, 'x')).rejects.toThrow()
    expect((await snap()).clients.map((c) => c.name)).toEqual(['الأصلي'])
    expect(await store.listRestorePoints()).toEqual([])
  })
})

describe('النسخة الاحتياطية', () => {
  const c = client({ name: 'دار "الورد"', nextFollowUp: '2026-02-01', phone: '0590000000' })
  const full = dataset({
    clients: [c],
    contacts: [contact(c.id, '2026-01-02', { type: 'reply', note: 'سطر\nثاني' })],
    ads: [ad(c.id, { payments: [{ amount: 20, date: '2026-03-02' }] })],
    settings: { ...DEFAULT_SETTINGS, ratePerSecond: 7 },
  })
  const text = serializeBackup(full, '2026-04-01T10:00:00.000Z')

  it('تصدير واستيراد بيرجّع نفس البيانات بالزبط', async () => {
    expect(parseBackup(text).data).toEqual(full)
    await store.replaceAll(parseBackup(text).data, 'x')
    expect(await snap()).toMatchObject(full)
  })
  const broken = (edit: (o: any) => void) => { const o = JSON.parse(text); edit(o); return JSON.stringify(o) }
  it.each([
    ['نص مش JSON', 'hello'],
    ['تطبيق ثاني', broken((o) => { o.app = 'x' })],
    ['نسخة أحدث', broken((o) => { o.version = 99 })],
    ['حالة غلط', broken((o) => { o.data.clients[0].status = 'zzz' })],
    ['تاريخ غلط', broken((o) => { o.data.contacts[0].date = '2026-02-31' })],
    ['سعر سالب', broken((o) => { o.data.ads[0].price = -1 })],
    ['زبون مكرر', broken((o) => { o.data.clients.push({ ...o.data.clients[0], id: 'zz' }) })],
    ['إعلان بدون زبون', broken((o) => { o.data.ads[0].clientId = 'nope' })],
    ['ناقص', broken((o) => { delete o.data.ads })],
  ])('يرفض: %s', (_n, t) => expect(() => parseBackup(t)).toThrow(BackupError))

  it('الدمج: جديد، أحدث، ونفس الحساب بمعرّف مختلف', () => {
    const mine = client({ id: 'm1', username: 'one', name: 'اسمي', updatedAt: '2026-02-01T00:00:00.000Z' })
    const only = client({ id: 'm2', username: 'mine_only' })
    const inOld = client({ id: 'other-id', username: 'one', name: 'أقدم', updatedAt: '2026-01-01T00:00:00.000Z' })
    const inNew = client({ id: 'n1', username: 'fresh' })
    const r = mergeDatasets(dataset({ clients: [mine, only] }), dataset({
      clients: [inOld, inNew], contacts: [contact('other-id', '2026-01-03')], ads: [ad('other-id')],
      settings: { ...DEFAULT_SETTINGS, ratePerSecond: 99 },
    }))
    expect(r.summary).toMatchObject({ newClients: 1, updatedClients: 0, sameClients: 1, newContacts: 1, newAds: 1 })
    expect(r.data.clients.map((x) => x.name).includes('اسمي')).toBe(true)
    expect(r.data.clients.length).toBe(3)
    expect(r.data.contacts[0]!.clientId).toBe('m1')
    expect(r.data.ads[0]!.clientId).toBe('m1')
    expect(r.data.settings.ratePerSecond).toBe(5)
    // دمج نفس الملف مرتين ما بزيد إشي
    const again = mergeDatasets(r.data, dataset({ clients: [inOld, inNew], contacts: r.data.contacts, ads: r.data.ads }))
    expect(again.data.clients.length).toBe(3)
    expect(again.data.contacts.length).toBe(1)
  })
  it('الدمج: تغيير أسماء مستخدمين ما بخلط زباين', () => {
    const cur = dataset({ clients: [client({ id: '1', username: 'y', updatedAt: '2026-01-01T00:00:00.000Z' })] })
    const later = '2026-03-01T00:00:00.000Z'
    const inc = [client({ id: '2', username: 'y', updatedAt: later }), client({ id: '1', username: 'x', updatedAt: later })]
    const r = mergeDatasets(cur, dataset({ clients: inc })).data.clients
    expect(r.map((x) => `${x.id}:${x.username}`).sort()).toEqual(['1:x', '2:y'])
  })
  it('CSV: BOM، والعربي والأرقام والمعادلات', () => {
    const evil = client({ name: '=SUM(A1)', notes: 'سطر،\n"اقتباس"' })
    const csv = clientsCsv(buildViews({ clients: [c, evil], contacts: [], ads: full.ads }))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('"=""0590000000"""')
    expect(csv).toContain("'=SUM(A1)")
    expect(csv).toContain('"دار ""الورد"""')
    expect(csv).toContain('01/02/2026')
    expect(adsCsv(buildViews({ clients: [c], contacts: [], ads: full.ads }))).toContain(',50,تسلّم,01/03/2026,20,02/03/2026,30,')
  })
})
