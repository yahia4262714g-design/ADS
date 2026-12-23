import { devices, expect, test } from '@playwright/test'
import { go, importData } from './helpers'

const SCREENS = [
  '/', '/clients', '/clients/debt', '/clients/debt/edit', '/clients/debt/ad/new', '/clients/late',
  '/add', '/add/bulk', '/numbers', '/settings', '/settings/messages',
]

test('كل الشاشات: RTL، بدون فيض، وأحجام لمس وخطوط مناسبة', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await importData(page)
  for (const path of SCREENS) {
    await go(page, path)
    const r = await page.evaluate(() => {
      const visible = (e: Element) => {
        const b = e.getBoundingClientRect()
        return b.width > 0 && b.height > 0 && getComputedStyle(e).opacity !== '0'
      }
      return {
        dir: document.documentElement.dir,
        overflow: document.documentElement.scrollWidth - innerWidth,
        font: document.fonts.check('16px "Plex Arabic"', 'زباين 12 ₪'),
        small: [...document.querySelectorAll('button, a, summary, select, input:not([type=file])')]
          .filter(visible)
          .filter((e) => e.getBoundingClientRect().height < 43.5 && !e.closest('.field'))
          .map((e) => `${e.tagName} ${e.textContent?.slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}`),
        zoom: [...document.querySelectorAll('input, textarea, select')]
          .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
      }
    })
    expect.soft(r, path).toEqual({ dir: 'rtl', overflow: 0, font: true, small: [], zoom: 0 })
  }
  expect(errors).toEqual([])
})

test('بيشتغل بدون نت، وكل المسارات بتتحمل بعد تحديث الصفحة', async ({ page, context }) => {
  await importData(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  for (const path of SCREENS) {
    await go(page, path)
    await page.reload()
    await expect(page.locator('main h1, main h2').first()).toBeVisible()
  }
  expect(await page.evaluate(() => document.fonts.check('700 16px "Plex Arabic"', 'زباين'))).toBe(true)
  await go(page, '/add')
  await page.getByLabel('رابط إنستغرام أو اسم المستخدم').fill('@offline_demo')
  await page.getByRole('button', { name: 'احفظ الزبون' }).click()
  await expect(page.getByRole('heading', { name: 'offline demo' })).toBeVisible()
})

test.describe('سفاري آيفون (محاكاة)', () => {
  test.use({ userAgent: devices['iPhone 15']!.userAgent })
  test('خطوات التثبيت بتطلع قبل أي بيانات', async ({ page }) => {
    await page.goto('')
    await expect(page.getByRole('heading', { name: 'ثبّت زبايني قبل ما تبلّش' })).toBeVisible()
    await expect(page.getByText('إضافة إلى الشاشة الرئيسية')).toBeVisible()
    await page.getByRole('button', { name: 'كمّل بدون تثبيت' }).click()
    await expect(page.getByText('إنت فاتح من سفاري، ثبّت التطبيق')).toBeVisible()
  })
})
