import { countDays } from '../lib/dates'
import { backupReminder } from '../lib/reminders'
import { useBackup } from './files'
import { useApp } from './state'

export function BackupReminder() {
  const { data, today } = useApp()
  const { backup, busy } = useBackup()
  const r = backupReminder(data.clients, data.meta.lastBackup, today)
  if (!r) return null
  return (
    <div className="mb-6 flex items-center gap-3 rounded-xl border border-line py-1 ps-4 pe-1 text-sm text-soft">
      <span className="flex-1">{r.days === null ? 'لسا ما عملت نسخة احتياطية' : `آخر نسخة احتياطية من ${countDays(r.days)}`}</span>
      <button type="button" className="min-h-11 rounded-lg px-3 font-medium text-accent" disabled={busy} onClick={backup}>
        احفظ نسخة
      </button>
    </div>
  )
}
