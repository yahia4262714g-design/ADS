import type { Client } from './types'

/** مسارات إنستغرام اللي مش حسابات. */
const RESERVED = new Set([
  'p', 'reel', 'reels', 'tv', 'explore', 'stories', 'accounts', 'direct', 'share', 's',
  'about', 'legal', 'developer', 'web', 'api', 'graphql', 'challenge', 'emails', 'popular',
])

export type ParseResult =
  | { ok: true; username: string }
  | { ok: false; reason: 'empty' | 'post' | 'not_instagram' | 'invalid' }

export const PARSE_ERROR: Record<Exclude<ParseResult, { ok: true }>['reason'], string> = {
  empty: 'الصق رابط الحساب أو اكتب @اسم_المستخدم',
  post: 'هذا رابط بوست أو ريل، مش رابط حساب. افتح صفحة المحل وانسخ رابطها.',
  not_instagram: 'هذا مش رابط إنستغرام',
  invalid: 'اسم المستخدم مش مزبوط. بيكون حروف إنجليزي وأرقام ونقطة و _ بس.',
}

// بدون lookbehind عشان يشتغل على نسخ iOS الأقدم
const USERNAME = /^(?!.*\.\.)(?!\.)(?!.*\.$)[a-z0-9._]{1,30}$/

function validate(raw: string): ParseResult {
  const u = raw.replace(/^@/, '').toLowerCase()
  if (RESERVED.has(u)) return { ok: false, reason: 'post' }
  return USERNAME.test(u) ? { ok: true, username: u } : { ok: false, reason: 'invalid' }
}

function decode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/**
 * يستخرج اسم مستخدم إنستغرام نظيف من رابط أو @اسم أو نص مشاركة كامل.
 * يشيل ?igsh= وكل المعاملات الثانية.
 */
export function parseUsername(input: string): ParseResult {
  // علامات الاتجاه المخفية بتيجي مع النسخ من تطبيقات عربية
  const text = input.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').trim()
  if (!text) return { ok: false, reason: 'empty' }

  const deep = text.match(/instagram:\/\/user\?(?:.*&)?username=([^&\s]+)/i)
  if (deep) return validate(decode(deep[1]!))

  const link = text.match(
    /(?:^|[\s/(«"'])(?:[a-z0-9-]+\.)*(instagram\.com|instagr\.am|ig\.me)(\/[^\s]*)?(?=$|\s)/i,
  )
  if (link) {
    const isShort = link[1]!.toLowerCase() === 'ig.me'
    const path = (link[2] ?? '').split(/[?#]/)[0]!
    const parts = path.split('/').map(decode).filter(Boolean)
    if (isShort) return parts[0] === 'm' && parts[1] ? validate(parts[1]) : { ok: false, reason: 'invalid' }
    const first = (parts[0] ?? '').toLowerCase()
    // روابط الستوري وروابط _u/ بتحمل اسم الحساب بالجزء الثاني
    if ((first === 'stories' || first === '_u') && parts[1] && parts[1] !== 'highlights') {
      return validate(parts[1])
    }
    if (!first) return { ok: false, reason: 'invalid' }
    return validate(first.replace(/[),.»"']+$/, ''))
  }

  if (/^[a-z]+:\/\//i.test(text) || /^(www\.)?[a-z0-9-]+\.[a-z]+\//i.test(text)) {
    return { ok: false, reason: 'not_instagram' }
  }

  const mention = text.match(/(?:^|\s)@([a-z0-9._]+)/i)
  if (mention) return validate(mention[1]!.replace(/\.+$/, ''))

  return validate(text)
}

export const profileUrl = (username: string) => `https://instagram.com/${username}`
export const chatUrl = (username: string) => `https://ig.me/m/${username}`

export function findDuplicate(
  clients: Client[],
  username: string,
  exceptId?: string,
): Client | undefined {
  const u = username.toLowerCase()
  return clients.find((c) => c.username === u && c.id !== exceptId)
}

/** اسم مبدئي من اسم المستخدم: "dar_alward.hebron" ← "dar alward hebron" */
export function nameFromUsername(username: string): string {
  return username.replace(/[._]+/g, ' ').trim() || username
}

export interface BulkRow {
  line: string
  result: ParseResult
  /** زبون موجود بالتطبيق بنفس الاسم */
  existing?: Client
  /** تكرر قبل هيك بنفس اللصقة */
  repeated: boolean
}

export function parseBulk(text: string, clients: Client[]): BulkRow[] {
  const seen = new Set<string>()
  const rows: BulkRow[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const result = parseUsername(line)
    if (!result.ok) {
      rows.push({ line, result, repeated: false })
      continue
    }
    rows.push({
      line,
      result,
      existing: findDuplicate(clients, result.username),
      repeated: seen.has(result.username),
    })
    seen.add(result.username)
  }
  return rows
}
