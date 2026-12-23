import { expect, it } from 'vitest'
import { backupReminder } from '../src/lib/reminders'
import { client } from './helpers'

it('تذكير النسخة الاحتياطية', () => {
  const T = '2026-04-20'
  const one = [client({ createdDate: '2026-04-19' })]
  expect(backupReminder([], null, T)).toBe(null)
  expect(backupReminder(one, null, T)).toBe(null)
  expect(backupReminder([client({ createdDate: '2026-04-01' })], null, T)).toEqual({ days: null })
  expect(backupReminder(Array.from({ length: 5 }, () => client({ createdDate: T })), null, T)).toEqual({ days: null })
  expect(backupReminder(one, '2026-04-13', T)).toBe(null)
  expect(backupReminder(one, '2026-04-12', T)).toEqual({ days: 8 })
})
