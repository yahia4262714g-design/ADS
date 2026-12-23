import { formatDate, isDateStr } from './dates'
import { DEFAULT_SETTINGS } from './defaults'
import { adDue, adPaid, adPaymentDate } from './pricing'
import type { ClientView } from './rules'
import {
  AD_KIND_LABEL,
  AD_STATUS_LABEL,
  CONTACT_TYPES,
  STATUSES,
  STATUS_LABEL,
  TEMPLATE_KEYS,
  type Ad,
  type Client,
  type Contact,
  type Dataset,
  type DateStr,
  type Settings,
} from './types'
import { parseUsername, profileUrl } from './username'

const APP = 'zabayni'
const VERSION = 1

export interface BackupFile {
  app: typeof APP
  version: number
  exportedAt: string
  data: Dataset
}

export function serializeBackup(data: Dataset, exportedAt: string): string {
  const { clients, contacts, ads, settings } = data
  const file: BackupFile = { app: APP, version: VERSION, exportedAt, data: { clients, contacts, ads, settings } }
  return JSON.stringify(file, null, 2)
}

export class BackupError extends Error {}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** يقرأ ملف النسخة ويتأكد من كل سجل فيه. بيرمي BackupError برسالة عربية إذا في مشكلة. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\ufeff/, ''))
  } catch {
    throw new BackupError('الملف خربان أو مش ملف نسخة احتياطية.')
  }
  if (!isObj(raw) || raw.app !== APP || !isObj(raw.data)) {
    throw new BackupError('هذا الملف مش نسخة احتياطية من تطبيق زبايني.')
  }
  if (typeof raw.version !== 'number' || raw.version < 1) throw new BackupError('رقم نسخة الملف مش مفهوم.')
  if (raw.version > VERSION) {
    throw new BackupError('الملف من نسخة أحدث من التطبيق. حدّث التطبيق وجرّب مرة ثانية.')
  }
  const { clients, contacts, ads, settings } = raw.data
  if (!Array.isArray(clients) || !Array.isArray(contacts) || !Array.isArray(ads)) {
    throw new BackupError('الملف ناقص: قائمة الزباين أو الإعلانات مش موجودة.')
  }

  const outClients = clients.map((c, i) => readClient(c, i + 1))
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const c of outClients) {
    if (ids.has(c.id) || names.has(c.username)) {
      throw new BackupError(`الزبون @${c.username} مكرر جوا الملف.`)
    }
    ids.add(c.id)
    names.add(c.username)
  }
  const outContacts = contacts.map((c, i) => readContact(c, i + 1))
  const outAds = ads.map((a, i) => readAd(a, i + 1))
  uniqueIds(outContacts, 'التواصل')
  uniqueIds(outAds, 'الإعلانات')
  if (outContacts.some((c) => !ids.has(c.clientId)) || outAds.some((a) => !ids.has(a.clientId))) {
    throw new BackupError('في سجلات بالملف مش مربوطة بأي زبون.')
  }
  return {
    app: APP,
    version: raw.version,
    exportedAt: typeof raw.exportedAt === 'string' && !isNaN(Date.parse(raw.exportedAt)) ? raw.exportedAt : '',
    data: { clients: outClients, contacts: outContacts, ads: outAds, settings: readSettings(settings) },
  }
}

function uniqueIds(rows: { id: string }[], what: string) {
  if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new BackupError(`في سجلات مكررة بقائمة ${what}.`)
}

function reader(v: unknown, where: string) {
  const fail = (field: string): never => {
    throw new BackupError(`في مشكلة بـ${where}: الحقل "${field}" مش مزبوط.`)
  }
  if (!isObj(v)) return fail('السجل')
  const o = v
  return {
    text: (k: string, name: string, required = false): string => {
      const x = o[k] ?? ''
      return typeof x === 'string' && (!required || x.trim()) ? x : fail(name)
    },
    date: (k: string, name: string): DateStr => {
      const x = o[k]
      return isDateStr(x) ? x : fail(name)
    },
    optDate: (k: string, name: string): DateStr | null => {
      const x = o[k]
      return x === null || x === undefined ? null : isDateStr(x) ? x : fail(name)
    },
    num: (k: string, name: string): number => {
      const x = o[k]
      return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : fail(name)
    },
    oneOf: <T extends string>(k: string, list: readonly T[], name: string): T => {
      const x = o[k]
      return list.includes(x as T) ? (x as T) : fail(name)
    },
    time: (k: string): string => {
      const x = o[k]
      return typeof x === 'string' && !isNaN(Date.parse(x)) ? x : new Date(0).toISOString()
    },
    raw: (k: string) => o[k],
    fail,
  }
}

function readClient(v: unknown, n: number): Client {
  const r = reader(v, `الزبون رقم ${n}`)
  const u = parseUsername(r.text('username', 'اسم المستخدم', true))
  return {
    id: r.text('id', 'المعرّف', true),
    updatedAt: r.time('updatedAt'),
    name: r.text('name', 'الاسم', true),
    username: u.ok ? u.username : r.fail('اسم المستخدم'),
    niche: r.text('niche', 'المجال'),
    city: r.text('city', 'المدينة'),
    phone: r.text('phone', 'التلفون'),
    notes: r.text('notes', 'الملاحظات'),
    status: r.oneOf('status', STATUSES, 'الحالة'),
    nextFollowUp: r.optDate('nextFollowUp', 'موعد المتابعة'),
    createdDate: r.date('createdDate', 'تاريخ الإضافة'),
  }
}

function readContact(v: unknown, n: number): Contact {
  const r = reader(v, `التواصل رقم ${n}`)
  return {
    id: r.text('id', 'المعرّف', true),
    updatedAt: r.time('updatedAt'),
    clientId: r.text('clientId', 'الزبون', true),
    date: r.date('date', 'التاريخ'),
    type: r.oneOf('type', CONTACT_TYPES, 'النوع'),
    note: r.text('note', 'الملاحظة'),
  }
}

function readAd(v: unknown, n: number): Ad {
  const r = reader(v, `الإعلان رقم ${n}`)
  const payments = r.raw('payments') ?? []
  if (!Array.isArray(payments)) return r.fail('الدفعات')
  return {
    id: r.text('id', 'المعرّف', true),
    updatedAt: r.time('updatedAt'),
    clientId: r.text('clientId', 'الزبون', true),
    title: r.text('title', 'العنوان'),
    kind: r.oneOf('kind', ['free', 'paid'], 'النوع'),
    durationSec: r.num('durationSec', 'المدة'),
    price: r.num('price', 'السعر'),
    status: r.oneOf('status', ['in_progress', 'delivered'], 'الحالة'),
    deliveryDate: r.optDate('deliveryDate', 'تاريخ التسليم'),
    payments: payments.map((p) => {
      const pr = reader(p, `دفعات الإعلان رقم ${n}`)
      return { amount: pr.num('amount', 'المبلغ'), date: pr.date('date', 'تاريخ الدفع') }
    }),
    link: r.text('link', 'الرابط'),
    createdDate: r.date('createdDate', 'تاريخ الإضافة'),
  }
}

function readSettings(v: unknown): Settings {
  if (!isObj(v)) return DEFAULT_SETTINGS
  const num = (k: 'ratePerSecond' | 'followUpDays' | 'quietDays') => {
    const x = v[k]
    return typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : DEFAULT_SETTINGS[k]
  }
  const t = isObj(v.templates) ? v.templates : {}
  const templates = { ...DEFAULT_SETTINGS.templates }
  for (const k of TEMPLATE_KEYS) if (typeof t[k] === 'string') templates[k] = t[k]
  return {
    ratePerSecond: num('ratePerSecond'),
    followUpDays: num('followUpDays'),
    quietDays: num('quietDays'),
    templates,
  }
}

export interface MergeSummary {
  newClients: number
  updatedClients: number
  sameClients: number
  newContacts: number
  newAds: number
  updatedAds: number
}

/**
 * يدمج نسخة مع البيانات الحالية بدون ما يحذف إشي:
 * الجديد بينضاف، والموجود بالطرفين بناخذ الأحدث تعديلاً. الإعدادات الحالية بتضل.
 */
export function mergeDatasets(current: Dataset, incoming: Dataset): { data: Dataset; summary: MergeSummary } {
  const clients = new Map(current.clients.map((c) => [c.id, c]))
  const known = new Set(clients.keys())
  const taken = new Map(current.clients.map((c) => [c.username, c.id]))
  const remap = new Map<string, string>()
  const s: MergeSummary = {
    newClients: 0, updatedClients: 0, sameClients: 0, newContacts: 0, newAds: 0, updatedAds: 0,
  }

  // اللي معرّفهم موجود عندنا أول، عشان تغيير اسم المستخدم ما يخلط زبون بزبون ثاني
  const ordered = [...incoming.clients].sort((a, b) => Number(known.has(b.id)) - Number(known.has(a.id)))
  for (const c of ordered) {
    // نفس اسم المستخدم = نفس الزبون، حتى لو انضاف على جهاز ثاني بمعرّف مختلف
    const targetId = taken.get(c.username) ?? c.id
    const mine = clients.get(targetId)
    remap.set(c.id, targetId)
    if (!mine) {
      clients.set(c.id, c)
      taken.set(c.username, c.id)
      s.newClients++
    } else if (c.updatedAt > mine.updatedAt) {
      clients.set(targetId, { ...c, id: targetId })
      taken.delete(mine.username)
      taken.set(c.username, targetId)
      s.updatedClients++
    } else {
      s.sameClients++
    }
  }

  const contacts = new Map(current.contacts.map((c) => [c.id, c]))
  for (const c of incoming.contacts) {
    const row = { ...c, clientId: remap.get(c.clientId) ?? c.clientId }
    const mine = contacts.get(c.id)
    if (!mine) s.newContacts++
    if (!mine || row.updatedAt > mine.updatedAt) contacts.set(c.id, row)
  }
  const ads = new Map(current.ads.map((a) => [a.id, a]))
  for (const a of incoming.ads) {
    const row = { ...a, clientId: remap.get(a.clientId) ?? a.clientId }
    const mine = ads.get(a.id)
    if (!mine) s.newAds++
    else if (row.updatedAt > mine.updatedAt) s.updatedAds++
    if (!mine || row.updatedAt > mine.updatedAt) ads.set(a.id, row)
  }

  return {
    data: {
      clients: [...clients.values()],
      contacts: [...contacts.values()],
      ads: [...ads.values()],
      settings: current.settings,
    },
    summary: s,
  }
}

// ---------- CSV ----------

const BOM = '\ufeff'

function cell(v: string | number | null): string {
  if (v === null) return ''
  if (typeof v === 'number') return String(v)
  // حماية: نص ببلّش بـ = أو + ممكن Excel يعتبره معادلة
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** رقم التلفون كنص صريح، عشان Excel ما يحذف الصفر أو يحوله لرقم علمي. */
function phoneCell(phone: string): string {
  const p = phone.trim()
  if (!p) return ''
  return /^[+\d][\d\s-]*$/.test(p) ? `"=""${p}"""` : cell(p)
}

const toCsv = (rows: string[][]) => BOM + rows.map((r) => r.join(',')).join('\r\n') + '\r\n'
const d = (x: DateStr | null) => (x ? formatDate(x) : '')

export function clientsCsv(views: ClientView[]): string {
  const head = [
    'الاسم', 'اسم المستخدم', 'الرابط', 'المجال', 'المدينة', 'التلفون', 'الحالة', 'آخر تواصل',
    'المتابعة الجاية', 'تاريخ الإضافة', 'استلم مجاني', 'مجموع اللي دفعه (₪)', 'الباقي عليه (₪)', 'ملاحظات',
  ]
  return toCsv([
    head,
    ...views.map((v) => {
      const c = v.client
      return [
        cell(c.name), cell(c.username), cell(profileUrl(c.username)), cell(c.niche), cell(c.city),
        phoneCell(c.phone), cell(STATUS_LABEL[c.status]), d(v.lastContact), d(c.nextFollowUp),
        d(c.createdDate), v.gotFree ? 'نعم' : 'لا', cell(v.paid), cell(v.due), cell(c.notes),
      ]
    }),
  ])
}

export function adsCsv(views: ClientView[]): string {
  const head = [
    'الزبون', 'اسم المستخدم', 'عنوان الإعلان', 'النوع', 'المدة (ثانية)', 'السعر (₪)', 'الحالة',
    'تاريخ التسليم', 'المدفوع (₪)', 'تاريخ الدفع', 'الباقي (₪)', 'الرابط',
  ]
  return toCsv([
    head,
    ...views.flatMap((v) =>
      v.ads.map((a) => [
        cell(v.client.name), cell(v.client.username), cell(a.title), AD_KIND_LABEL[a.kind], cell(a.durationSec),
        cell(a.price), AD_STATUS_LABEL[a.status], d(a.deliveryDate), cell(adPaid(a)), d(adPaymentDate(a)),
        cell(adDue(a)), cell(a.link),
      ]),
    ),
  ])
}
