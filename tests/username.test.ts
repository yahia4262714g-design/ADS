import { describe, expect, it } from 'vitest'
import { chatUrl, findDuplicate, parseBulk, parseUsername, profileUrl } from '../src/lib/username'
import { client } from './helpers'

const u = (s: string) => { const r = parseUsername(s); return r.ok ? r.username : `!${r.reason}` }

describe('استخراج اسم المستخدم', () => {
  it.each([
    ['https://www.instagram.com/dar_ward?igsh=MXF3eHJ0&utm_source=qr', 'dar_ward'],
    ['https://www.instagram.com/dar_ward/?igsh=abc==', 'dar_ward'],
    ['http://instagram.com/Dar.Ward', 'dar.ward'],
    ['instagram.com/dar_ward/', 'dar_ward'],
    ['www.instagram.com/dar_ward#x', 'dar_ward'],
    ['https://m.instagram.com/dar_ward', 'dar_ward'],
    ['https://www.instagram.com/dar_ward/reels/', 'dar_ward'],
    ['https://www.instagram.com/dar_ward/reel/Cxyz/', 'dar_ward'],
    ['https://www.instagram.com/stories/dar_ward/31245/', 'dar_ward'],
    ['https://www.instagram.com/_u/dar_ward', 'dar_ward'],
    ['https://ig.me/m/dar_ward?ref=x', 'dar_ward'],
    ['instagram://user?username=dar_ward', 'dar_ward'],
    ['@Dar_Ward', 'dar_ward'],
    ['  dar_ward ', 'dar_ward'],
    ['\u200f@dar_ward\u200e', 'dar_ward'],
    ['شوف هالمحل https://www.instagram.com/dar_ward?igsh=1 حلو', 'dar_ward'],
    ['حساب المحل @dar_ward.', 'dar_ward'],
  ])('%s', (input, out) => expect(u(input)).toBe(out))

  it.each([
    ['', '!empty'],
    ['https://www.instagram.com/p/Cxyz123/', '!post'],
    ['https://www.instagram.com/reel/Cxyz123/?igsh=1', '!post'],
    ['https://www.instagram.com/share/BAabc', '!post'],
    ['https://www.facebook.com/dar_ward', '!not_instagram'],
    ['https://notinstagram.com/dar_ward', '!not_instagram'],
    ['https://www.instagram.com/', '!invalid'],
    ['محل ورد', '!invalid'],
    ['dar ward', '!invalid'],
    ['.dar', '!invalid'],
    ['da..r', '!invalid'],
    ['a'.repeat(31), '!invalid'],
  ])('يرفض %s', (input, out) => expect(u(input)).toBe(out))

  it('الروابط', () => {
    expect(profileUrl('dar_ward')).toBe('https://instagram.com/dar_ward')
    expect(chatUrl('dar_ward')).toBe('https://ig.me/m/dar_ward')
  })
})

describe('التكرار', () => {
  const list = [client({ id: 'x', username: 'dar_ward' })]
  it('بلاقي المكرر مهما كان شكل الحروف', () => {
    expect(findDuplicate(list, 'DAR_ward')?.id).toBe('x')
    expect(findDuplicate(list, 'dar_ward', 'x')).toBeUndefined()
    expect(findDuplicate(list, 'dar_ward2')).toBeUndefined()
  })
  it('إضافة جماعية: موجود، ومكرر باللصقة، وسطر غلط', () => {
    const rows = parseBulk('https://instagram.com/dar_ward?igsh=1\n\n@new_shop\r\ninstagram.com/new_shop/\nكلام فاضي\n', list)
    expect(rows.length).toBe(4)
    expect(rows[0]!.existing?.id).toBe('x')
    expect(rows[1]).toMatchObject({ repeated: false, existing: undefined })
    expect(rows[2]!.repeated).toBe(true)
    expect(rows[3]!.result.ok).toBe(false)
  })
})
