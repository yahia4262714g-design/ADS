import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DexieStore } from '../data/dexieStore'
import { DuplicateUsernameError, type ChangeSet, type DataStore, type Snapshot } from '../data/store'
import { todayStr } from '../lib/dates'
import { buildViews, type ClientView } from '../lib/rules'
import { soundForChange, type Sound } from '../lib/sounds'
import type { DateStr, TemplateKey, Status } from '../lib/types'
import { play } from './sound'

export type SheetState =
  | { kind: 'contact'; clientId: string; withDate?: boolean; contactId?: string }
  | { kind: 'snooze'; clientId: string }
  | { kind: 'message'; clientId: string; template: TemplateKey }
  | { kind: 'status'; clientId: string }
  | { kind: 'suggest'; clientId: string; to: Status; lead: string }

export interface Toast {
  id: number
  message: string
  /** تغييرات عكسية بتتنفذ بالترتيب */
  undo?: ChangeSet[]
}

interface App {
  store: DataStore
  data: Snapshot
  views: ClientView[]
  view: (id: string) => ClientView | undefined
  today: DateStr
  sheet: SheetState | null
  openSheet: (s: SheetState | null) => void
  toast: Toast | null
  /** رسالة مع صوتها. null = بدون صوت. */
  notify: (message: string, undo?: ChangeSet[], sound?: Sound | null) => void
  dismissToast: () => void
  /** بينفّذ التغيير وبيعرض رسالة مع زر تراجع. بيرجّع null إذا فشل. */
  change: (c: ChangeSet, message: string | null) => Promise<ChangeSet | null>
}

// نافذة بتفتح بعد ما يخلص التنقل للصفحة الجاية
let queued: SheetState | null = null
export const queueSheet = (s: SheetState) => {
  queued = s
}
export const takeQueuedSheet = () => {
  const s = queued
  queued = null
  return s
}

const Ctx = createContext<App | null>(null)

export function useApp(): App {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp خارج AppProvider')
  return v
}

/** بيتحدث لحاله بعد نص الليل ولما ترجع تفتح التطبيق. */
function useToday(): DateStr {
  const [today, setToday] = useState(() => todayStr())
  useEffect(() => {
    const tick = () => setToday(todayStr())
    const t = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    addEventListener('focus', tick)
    addEventListener('pageshow', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
      removeEventListener('focus', tick)
      removeEventListener('pageshow', tick)
    }
  }, [])
  return today
}

const store: DataStore = new DexieStore()

export function AppProvider({ children, fallback }: { children: ReactNode; fallback: (error: unknown) => ReactNode }) {
  const [data, setData] = useState<Snapshot | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [sheet, openSheet] = useState<SheetState | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const toastId = useRef(0)
  const today = useToday()

  useEffect(() => store.subscribe(setData, setError), [])

  const notify = useCallback((message: string, undo?: ChangeSet[], sound: Sound | null = 'success') => {
    if (sound) void play(sound)
    setToast({ id: ++toastId.current, message, undo })
  }, [])
  const dismissToast = useCallback(() => setToast(null), [])

  const change = useCallback(
    async (c: ChangeSet, message: string | null) => {
      try {
        const undo = await store.apply(c)
        if (message) notify(message, [undo], soundForChange(c))
        return undo
      } catch (e) {
        console.error(e)
        notify(
          e instanceof DuplicateUsernameError
            ? 'هذا الحساب موجود عندك من قبل، ما انحفظ.'
            : 'ما انحفظ. تأكد إنه في مساحة فاضية على الجهاز وجرّب مرة ثانية.',
          undefined,
          'error',
        )
        return null
      }
    },
    [notify],
  )

  const views = useMemo(() => (data ? buildViews(data) : []), [data])
  const byId = useMemo(() => new Map(views.map((v) => [v.client.id, v])), [views])

  const value = useMemo<App | null>(
    () =>
      data && {
        store, data, views, view: (id) => byId.get(id), today, sheet, openSheet, toast, notify, dismissToast, change,
      },
    [data, views, byId, today, sheet, toast, notify, dismissToast, change],
  )

  if (error) return fallback(error)
  if (!value) return null
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
