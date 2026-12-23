import { useEffect, useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 3_600_000

/** بينّدى مرة وحدة من أعلى التطبيق، مش من كل صفحة. */
export function useAppUpdate() {
  const reg = useRef<ServiceWorkerRegistration | null>(null)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, r) => {
      reg.current = r ?? null
    },
    onRegisterError: console.error,
  })

  // التطبيق المثبّت بضل مفتوح أيام، فبنفحص كل ما ترجعله
  useEffect(() => {
    let last = Date.now()
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < HOUR) return
      last = Date.now()
      reg.current?.update().catch(() => {
        // ما في نت، بنجرّب المرة الجاية
      })
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  return { ready: needRefresh, install: () => void updateServiceWorker(true) }
}

export function UpdateBanner({ onUpdate }: { onUpdate: () => void }) {
  return (
    <div role="status" className="mt-[calc(var(--safe-t)+0.75rem)] -mb-[var(--safe-t)] flex items-center gap-3 rounded-2xl bg-raised py-1.5 ps-4 pe-1.5">
      <span className="flex-1 text-sm">
        في نسخة جديدة
        <span className="block text-xs text-faint">بياناتك بتضل زي ما هي</span>
      </span>
      <button type="button" className="btn-primary !min-h-11 !px-4" onClick={onUpdate}>
        تحديث
      </button>
    </div>
  )
}

export async function checkForUpdate(): Promise<'none' | 'found' | 'offline'> {
  const r = await navigator.serviceWorker?.getRegistration()
  if (!r) return 'none'
  try {
    await r.update()
  } catch {
    return 'offline'
  }
  return r.installing || r.waiting ? 'found' : 'none'
}
