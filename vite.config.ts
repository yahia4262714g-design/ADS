/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// لازم يطابق اسم المستودع: https://<user>.github.io/ADS/
const BASE = '/ADS/'

export default defineConfig({
  base: BASE,
  plugins: [react(), tailwindcss()],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
