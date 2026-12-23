import { expect, test, type Page } from '@playwright/test'
import { go, importData } from './helpers'

// كل صوت إله طول مختلف، فمنعرفه من طوله
const LENGTH = { tap: 130, tab: 220, error: 450, remove: 500, success: 600, money: 650 }

async function spy(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { played: number[] }
    w.played = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.context.state === 'running') w.played.push(Math.round(this.buffer!.duration * 1000))
      return start.apply(this, a)
    }
  })
}
const played = (page: Page) =>
  page.evaluate(() => (window as unknown as { played: number[] }).played.splice(0)).then((l) =>
    l.map((ms) => Object.entries(LENGTH).find(([, v]) => Math.abs(v - ms) < 10)?.[0] ?? ms),
  )
const loaded = (page: Page) => page.waitForLoadState('networkidle')

test('كل حركة إلها صوتها', async ({ page }) => {
  await spy(page)
  await importData(page)
  await loaded(page)
  await played(page)

  await page.getByRole('link', { name: 'الزباين' }).click()
  await expect.poll(() => played(page)).toEqual(['tab'])
  await page.getByText('محل متأخر').click()
  await expect.poll(() => played(page)).toEqual(['tap'])

  await go(page, '/clients/late/ad/new')
  await page.getByRole('radio', { name: 'مدفوع' }).click()
  await page.getByRole('button', { name: /سجّل دفعة/ }).click()
  await expect.poll(() => played(page)).toEqual(['tap', 'tap'])
  await page.getByRole('radio', { name: 'مجاني' }).click()
  await expect.poll(() => played(page)).toEqual(['tap', 'error'])
  await page.getByRole('button', { name: 'احفظ الإعلان' }).click()
  await expect(page.getByRole('heading', { name: 'نغيّر الحالة؟' })).toBeVisible()
  expect(await played(page)).toEqual(['tap', 'money'])

  await go(page, '/clients/quiet')
  await page.getByRole('button', { name: 'حذف الزبون' }).click()
  await page.getByRole('button', { name: 'احذفه' }).click()
  await expect(page.getByRole('heading', { name: 'الزباين' })).toBeVisible()
  expect(await played(page)).toEqual(['tap', 'tap', 'remove'])
  await page.getByRole('button', { name: 'تراجع' }).click()
  await expect(page.getByText('رجّعناها')).toBeVisible()
  expect(await played(page)).toEqual(['tap', 'success'])
})

test('إطفاء الأصوات بيضل محفوظ، وبتشتغل بدون نت', async ({ page, context }) => {
  await spy(page)
  await page.goto('#/settings')
  await loaded(page)
  const toggle = page.getByRole('switch', { name: /أصوات الكبسات/ })
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect(toggle).not.toBeChecked()
  await loaded(page)
  await page.getByRole('link', { name: 'الأرقام' }).click()
  await expect(page.getByRole('heading', { name: 'الأرقام' })).toBeVisible()
  expect(await played(page)).toEqual([])

  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await go(page, '/settings')
  await page.reload()
  await toggle.click()
  await expect(toggle).toBeChecked()
  await expect.poll(() => played(page)).toEqual(['success'])
})
