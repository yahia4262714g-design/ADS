import { useSyncExternalStore } from 'react'

/**
 * توجيه بالـ hash: بيشتغل على GitHub Pages وبعد أي تحديث للصفحة بدون إعدادات سيرفر.
 * كل خطوة إلها رقم بالـ history، عشان زر الرجوع يعرف إذا في صفحة قبله داخل التطبيق.
 */
const current = () => location.hash.replace(/^#/, '') || '/'
const step = () => (history.state as { step?: number } | null)?.step ?? 0

const scrolls = new Map<string, number>()
const subs = new Set<() => void>()
const emit = () => subs.forEach((s) => s())

if (typeof window !== 'undefined') {
  history.scrollRestoration = 'manual'
  addEventListener('popstate', emit)
  addEventListener('hashchange', emit)
  // كل روابط التطبيق الداخلية بتمر من navigate
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return
    const link = (e.target as Element).closest?.('a[href^="#/"]')
    if (!link) return
    e.preventDefault()
    navigate(link.getAttribute('href')!.slice(1))
  })
}

export const usePath = () =>
  useSyncExternalStore((cb) => {
    subs.add(cb)
    return () => subs.delete(cb)
  }, current)

export function navigate(path: string, opts: { replace?: boolean } = {}) {
  if (path === current()) return
  scrolls.set(current(), scrollY)
  if (opts.replace) history.replaceState({ step: step() }, '', `#${path}`)
  else history.pushState({ step: step() + 1 }, '', `#${path}`)
  emit()
}

/** رجوع حقيقي إذا في صفحة قبلها داخل التطبيق، وإلا بروح على المسار البديل. */
export function goBack(fallback: string) {
  if (step() > 0) history.back()
  else navigate(fallback, { replace: true })
}

export const savedScroll = (path: string) => scrolls.get(path) ?? 0
export const href = (path: string) => `#${path}`
