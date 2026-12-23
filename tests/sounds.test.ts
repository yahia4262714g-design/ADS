import { expect, test } from 'vitest'
import { soundForAd, soundForChange } from '../src/lib/sounds'
import { ad, client } from './helpers'

test('الحذف إله صوته، والباقي صوت حفظ', () => {
  expect(soundForChange({ deleteClients: ['a'] })).toBe('remove')
  expect(soundForChange({ deleteAds: ['a'] })).toBe('remove')
  expect(soundForChange({ deleteContacts: ['a'] })).toBe('remove')
  expect(soundForChange({ putClients: [client()], deleteAds: [] })).toBe('success')
})

test('صوت المصاري بس لما يزيد المدفوع', () => {
  const none = ad('c')
  const some = { ...none, payments: [{ amount: 20, date: '2026-03-01' }] }
  expect(soundForAd(undefined, none)).toBe('success')
  expect(soundForAd(undefined, some)).toBe('money')
  expect(soundForAd(none, some)).toBe('money')
  expect(soundForAd(some, some)).toBe('success')
  expect(soundForAd(some, none)).toBe('success')
  expect(soundForAd(undefined, { ...some, kind: 'free' })).toBe('success')
})
