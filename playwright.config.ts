import { defineConfig } from '@playwright/test'

const size = (width: number, height: number) => ({ viewport: { width, height } })

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  expect: { timeout: 3000 },
  use: {
    baseURL: 'http://localhost:4173/ADS/',
    locale: 'ar',
    timezoneId: 'Asia/Hebron',
    isMobile: true,
    hasTouch: true,
    permissions: ['clipboard-read', 'clipboard-write'],
  },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/ADS/', reuseExistingServer: true },
  projects: [
    { name: '390', use: size(390, 844) },
    { name: '430', use: size(430, 932) },
  ],
})
