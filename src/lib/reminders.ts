import { daysBetween } from './dates'
import type { Client, DateStr } from './types'

export const BACKUP_DAYS = 7

/** null = ما في داعي للتذكير. أول مرة بنذكّر لما يصير في إشي بحرز ينحفظ. */
export function backupReminder(
  clients: Client[],
  lastBackup: DateStr | null,
  today: DateStr,
): { days: number | null } | null {
  if (clients.length === 0) return null
  if (lastBackup) {
    const days = daysBetween(lastBackup, today)
    return days > BACKUP_DAYS ? { days } : null
  }
  const oldest = clients.reduce((m, c) => (c.createdDate < m ? c.createdDate : m), today)
  return clients.length >= 5 || daysBetween(oldest, today) > BACKUP_DAYS ? { days: null } : null
}
