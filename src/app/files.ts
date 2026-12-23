import { useCallback, useState } from 'react'
import { serializeBackup } from '../lib/backup'
import { nowIso } from '../lib/ids'
import { useApp } from './state'

type Outcome = 'shared' | 'downloaded' | 'cancelled'

/** بيفتح قائمة المشاركة بالآيفون، وإذا مش مدعومة بينزّل الملف. */
export async function deliverFile(name: string, text: string, type: string): Promise<Outcome> {
  const file = new File([text], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // غير هيك (ممنوع أو مش مدعوم): منكمّل على التنزيل
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'downloaded'
}

export function useBackup() {
  const { data, store, today, notify } = useApp()
  const [busy, setBusy] = useState(false)
  const backup = useCallback(async () => {
    setBusy(true)
    try {
      // بدون أي انتظار قبل المشاركة، لأن الآيفون بشترط تكون مباشرة بعد الكبسة
      const out = await deliverFile(`zabayni-${today}.json`, serializeBackup(data, nowIso()), 'application/json')
      if (out === 'cancelled') return
      await store.setMeta({ lastBackup: today })
      notify(out === 'shared' ? 'طلعت النسخة الاحتياطية' : 'نزلت النسخة الاحتياطية بملفات الجهاز')
    } catch (e) {
      console.error(e)
      notify('ما زبطت النسخة. جرّب مرة ثانية.', undefined, 'error')
    } finally {
      setBusy(false)
    }
  }, [data, store, today, notify])
  return { backup, busy }
}
