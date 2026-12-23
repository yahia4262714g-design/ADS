import { useEffect, useState } from 'react'

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** متصفح جوا تطبيق ثاني (إنستغرام، فيسبوك...) ما بقدر يثبّت تطبيقات. */
export const isInAppBrowser = () => /Instagram|FBAN|FBAV|Line\/|Snapchat|TikTok/i.test(navigator.userAgent)

/** يطلب من المتصفح ما يمسح البيانات لحاله. */
export function usePersistentStorage(hasData: boolean): boolean | null {
  const [granted, setGranted] = useState<boolean | null>(null)
  useEffect(() => {
    if (!hasData || !navigator.storage?.persist) return
    let live = true
    void (async () => {
      const ok = (await navigator.storage.persisted()) || (await navigator.storage.persist())
      if (live) setGranted(ok)
    })().catch(console.error)
    return () => {
      live = false
    }
  }, [hasData])
  return granted
}
