import { afterEach, describe, expect, it } from 'vitest'
import { addDays, countDays, daysBetween, formatDate, isDateStr, maxDate, relativeDay, todayStr, weekday } from '../src/lib/dates'

const tz = process.env.TZ
afterEach(() => { process.env.TZ = tz })

describe('التواريخ', () => {
  it('اليوم حسب الساعة المحلية مش UTC', () => {
    process.env.TZ = 'Asia/Hebron'
    // 23:30 مبارح UTC = بعد نص الليل بالخليل
    expect(todayStr(new Date('2026-03-04T23:30:00Z'))).toBe('2026-03-05')
    process.env.TZ = 'America/Los_Angeles'
    expect(todayStr(new Date('2026-03-04T23:30:00Z'))).toBe('2026-03-04')
  })
  it('الحساب ما بنزاح مع التوقيت الصيفي بأي منطقة', () => {
    for (const z of ['Asia/Hebron', 'America/Los_Angeles', 'Pacific/Auckland', 'UTC']) {
      process.env.TZ = z
      let d = '2026-01-01'
      for (let i = 0; i < 365; i++) {
        const next = addDays(d, 1)
        expect(daysBetween(d, next)).toBe(1)
        d = next
      }
      expect(d).toBe('2027-01-01')
      expect(formatDate(d)).toBe('01/01/2027')
    }
  })
  it('نهاية الشهر والسنة الكبيسة', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
  })
  it('التحقق من التاريخ', () => {
    expect(isDateStr('2026-02-30')).toBe(false)
    expect(isDateStr('2026-2-3')).toBe(false)
    expect(isDateStr(null)).toBe(false)
    expect(isDateStr('2026-12-23')).toBe(true)
  })
  it('أيام الأسبوع والصياغة', () => {
    expect(weekday('2026-12-23')).toBe('الأربعاء')
    expect(weekday('1970-01-01')).toBe('الخميس')
    expect([1, 2, 3, 10, 11, 21, 103].map(countDays)).toEqual(['يوم', 'يومين', '3 أيام', '10 أيام', '11 يوم', '21 يوم', '103 أيام'])
    expect(relativeDay('2026-05-04', '2026-05-05')).toBe('مبارح')
    expect(relativeDay('2026-05-06', '2026-05-05')).toBe('بكرا')
    expect(relativeDay('2026-05-01', '2026-05-05')).toBe('من 4 أيام')
    expect(maxDate(null, '2026-01-02', '2026-01-10', undefined)).toBe('2026-01-10')
    expect(maxDate(null)).toBe(null)
  })
})
