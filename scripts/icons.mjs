// يرسم أيقونات التطبيق: node scripts/icons.mjs
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

// حرف ز، والنقطة كأنها راس شخص
const svg = (radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#241a13"/><stop offset="1" stop-color="#0d0b0a"/></linearGradient></defs>
  <rect width="512" height="512" rx="${radius}" fill="url(#g)"/>
  <circle cx="292" cy="142" r="43" fill="#ff8b3d"/>
  <path d="M338 236C366 336 296 392 172 386" fill="none" stroke="#ff8b3d" stroke-width="60" stroke-linecap="round"/>
</svg>`

const out = new URL('../public/', import.meta.url).pathname
writeFileSync(`${out}favicon.svg`, svg(112))
const browser = await chromium.launch()
for (const [name, size, radius] of [
  ['apple-touch-icon.png', 180, 0],
  ['icon-192.png', 192, 112],
  ['icon-512.png', 512, 112],
  ['icon-maskable-512.png', 512, 0],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0;background:transparent}svg{display:block;width:${size}px}</style>${svg(radius)}`)
  await page.screenshot({ path: out + name, omitBackground: true })
}
await browser.close()
