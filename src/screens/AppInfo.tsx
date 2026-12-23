import { useState, type ReactNode } from 'react'
import { isStandalone } from '../app/platform'
import { useApp } from '../app/state'
import { checkForUpdate } from '../app/update'
import { formatDate, todayStr } from '../lib/dates'

export function AppInfo({ persisted }: { persisted: boolean | null }) {
  const { notify } = useApp()
  const [busy, setBusy] = useState(false)
  return (
    <section aria-labelledby="app">
      <h2 id="app" className="mb-2 text-xl font-bold">التطبيق</h2>
      <dl className="divide-y divide-line text-soft">
        <Info k="النسخة" v={<span className="ltr">{formatDate(todayStr(new Date(__BUILD__)))}</span>} />
        <Info k="مثبّت على الجهاز" v={isStandalone() ? 'نعم' : 'لأ، مفتوح من المتصفح'} />
        {persisted !== null && <Info k="حماية من الحذف التلقائي" v={persisted ? 'شغّالة' : 'مش مضمونة، خلي نسخة احتياطية'} />}
      </dl>
      <button
        type="button"
        className="btn-quiet mt-4 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          const r = await checkForUpdate()
          setBusy(false)
          notify(r === 'found' ? 'في نسخة جديدة، بتظهر فوق بعد لحظات' : r === 'offline' ? 'ما في نت، جرّب بعدين' : 'عندك آخر نسخة', undefined, r === 'offline' ? 'error' : null)
        }}
      >
        افحص إذا في تحديث
      </button>
    </section>
  )
}

const Info = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="flex min-h-12 items-center justify-between gap-4 py-2">
    <dt>{k}</dt>
    <dd className="text-end text-text">{v}</dd>
  </div>
)
