import { expect, type Page } from '@playwright/test'
import { serializeBackup } from '../src/lib/backup'
import { addDays, todayStr } from '../src/lib/dates'
import { DEFAULT_SETTINGS } from '../src/lib/defaults'
import type { Ad, Client, Contact, Dataset } from '../src/lib/types'

process.env.TZ = 'Asia/Hebron'
export const today = todayStr()
export const day = (n: number) => addDays(today, n)
const U = '2026-01-01T00:00:00.000Z'

/** بيانات خيالية بتغطي كل حالات شاشة اليوم. */
export function sample(): Dataset {
  let k = 0
  const c = (id: string, name: string, p: Partial<Client>): Client => ({
    id, updatedAt: U, name, username: `demo_${id}`, niche: 'ملابس', city: 'الخليل', phone: '', notes: '',
    status: 'contacted', nextFollowUp: null, createdDate: day(-90), ...p,
  })
  const t = (clientId: string, n: number): Contact => ({ id: `k${k++}`, updatedAt: U, clientId, date: day(n), type: 'followup', note: '' })
  const a = (clientId: string, p: Partial<Ad>): Ad => ({
    id: `a${k++}`, updatedAt: U, clientId, title: 'إعلان تجريبي', kind: 'paid', durationSec: 10, price: 50,
    status: 'delivered', deliveryDate: day(-10), payments: [], link: '', createdDate: day(-12), ...p,
  })
  return {
    clients: [
      c('late', 'محل متأخر', { nextFollowUp: day(-3) }),
      c('due', 'محل اليوم', { nextFollowUp: today, status: 'free_delivered' }),
      c('quiet', 'محل هادي', { status: 'paying' }),
      c('debt', 'محل عليه دين باسم طويل جداً حتى نشوف كيف بنقص', { status: 'paying', phone: '0590000001' }),
      c('no', 'محل رافض', { status: 'refused', nextFollowUp: today }),
      c('later', 'محل مؤجل', { status: 'postponed', nextFollowUp: day(5) }),
    ],
    contacts: [t('late', -8), t('due', -3), t('quiet', -40), t('debt', -2), t('no', -9)],
    ads: [
      a('due', { kind: 'free', price: 0 }),
      a('quiet', { deliveryDate: day(-45), payments: [{ amount: 50, date: day(-44) }] }),
      a('debt', { price: 150, durationSec: 30, payments: [{ amount: 50, date: day(-9) }] }),
    ],
    settings: DEFAULT_SETTINGS,
  }
}

export async function importData(page: Page, data = sample()) {
  await page.goto('#/settings')
  await page.setInputFiles('input[type=file]', {
    name: 'demo.json', mimeType: 'application/json', buffer: Buffer.from(serializeBackup(data, new Date().toISOString())),
  })
  await page.getByRole('button', { name: 'رجّع البيانات' }).click()
  await expect(page.getByText('رجعت بياناتك')).toBeVisible()
}

export const go = async (page: Page, path: string) => {
  await page.goto(`#${path}`)
  await expect(page.locator('main h1, main h2').first()).toBeVisible()
}
