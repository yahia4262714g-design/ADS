import { ChevronLeft, Download, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { deliverFile, useBackup } from '../app/files'
import { href } from '../app/router'
import { setSoundOn, useSoundOn } from '../app/sound'
import { useApp } from '../app/state'
import type { RestorePoint } from '../data/store'
import { adsCsv, BackupError, clientsCsv, mergeDatasets, parseBackup, type BackupFile } from '../lib/backup'
import { formatDate, relativeDay, todayStr } from '../lib/dates'
import { countAds, countClients, countNoun, formatMoney, parseAmount } from '../lib/numbers'
import type { Dataset } from '../lib/types'
import { ConfirmSheet, Sheet } from '../ui/Sheet'
import { PageTitle } from '../ui/bits'
import { TextField } from '../ui/fields'

export function SettingsScreen({ appSection }: { appSection?: ReactNode }) {
  const { data, store, views, today, notify } = useApp()
  const { backup, busy } = useBackup()
  const [incoming, setIncoming] = useState<BackupFile | null>(null)
  const [points, setPoints] = useState<RestorePoint[]>([])
  const [restore, setRestore] = useState<RestorePoint | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const s = data.settings

  useEffect(() => {
    void store.listRestorePoints().then(setPoints, console.error)
  }, [store, data])

  const csv = async (kind: 'clients' | 'ads') => {
    try {
      const text = kind === 'clients' ? clientsCsv(views) : adsCsv(views)
      const out = await deliverFile(`zabayni-${kind}-${today}.csv`, text, 'text/csv')
      if (out === 'downloaded') notify('نزل الملف بملفات الجهاز')
    } catch (e) {
      console.error(e)
      notify('ما زبط التصدير. جرّب مرة ثانية.', undefined, 'error')
    }
  }

  const readFile = async (file: File) => {
    try {
      setIncoming(parseBackup(await file.text()))
    } catch (e) {
      notify(e instanceof BackupError ? e.message : 'ما قدرت أقرأ الملف.', undefined, 'error')
    }
  }

  return (
    <>
      <PageTitle title="الإعدادات" />
      <div className="space-y-10">
        <section className="space-y-5" aria-labelledby="work">
          <h2 id="work" className="text-xl font-bold">الشغل</h2>
          <NumberSetting
            label="سعر الثانية (₪)"
            value={s.ratePerSecond}
            onSave={(ratePerSecond) => store.saveSettings({ ratePerSecond })}
            hint={(n) => `10 ثواني = ${formatMoney(n * 10)}. الإعلانات القديمة سعرها ما بتغيّر.`}
          />
          <NumberSetting
            label="المتابعة الجاية بعد كم يوم؟"
            integer
            value={s.followUpDays}
            onSave={(followUpDays) => store.saveSettings({ followUpDays })}
            hint={() => 'هذا اللي بيكون مختار لحاله لما تسجّل تواصل.'}
          />
          <NumberSetting
            label="متى بنحسب الزبون هادي؟ (أيام)"
            integer
            value={s.quietDays}
            onSave={(quietDays) => store.saveSettings({ quietDays })}
            hint={() => 'زبون بدفع، وما في تواصل ولا إعلان جديد كل هالمدة.'}
          />
          <a href={href('/settings/messages')} className="card flex min-h-14 items-center justify-between px-4 active:bg-raised">
            نصوص الرسائل الجاهزة <ChevronLeft size={20} className="text-faint" />
          </a>
        </section>

        <SoundSetting />

        <section aria-labelledby="backup">
          <h2 id="backup" className="text-xl font-bold">النسخة الاحتياطية</h2>
          <p className="mt-1 mb-4 text-soft">
            {data.meta.lastBackup
              ? <>آخر نسخة {relativeDay(data.meta.lastBackup, today)} <span className="ltr">{formatDate(data.meta.lastBackup)}</span>.</>
              : 'لسا ما عملت نسخة.'}{' '}
            بياناتك موجودة على هالجهاز بس، فخلي نسخة بمكان ثاني.
          </p>
          <button type="button" className="btn-primary w-full" disabled={busy || !data.clients.length} onClick={backup}>
            <Upload size={20} /> احفظ نسخة احتياطية
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json,text/plain"
            className="hidden"
            aria-label="ملف النسخة الاحتياطية"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void readFile(f)
            }}
          />
          <div className="card mt-3 divide-y divide-line">
            <Row icon={<Download size={20} />} label="رجّع بيانات من نسخة" onClick={() => fileInput.current?.click()} />
            <Row icon={<FileSpreadsheet size={20} />} label="ملف Excel للزباين" disabled={!data.clients.length} onClick={() => csv('clients')} />
            <Row icon={<FileSpreadsheet size={20} />} label="ملف Excel للإعلانات والدفعات" disabled={!data.ads.length} onClick={() => csv('ads')} />
          </div>
          {points.length > 0 && (
            <div className="mt-6">
              <h3 className="mb-1 font-bold">نقاط الاسترجاع</h3>
              <p className="mb-3 text-sm text-faint">بنحفظها لحالنا قبل أي استيراد أو استبدال.</p>
              <ul className="card divide-y divide-line">
                {points.map((p) => (
                  <li key={p.id}>
                    <Row
                      icon={<RotateCcw size={20} />}
                      label={<>{p.reason}<span className="block text-sm text-faint">{when(p.createdAt)}، {countClients(p.clients)}</span></>}
                      onClick={() => setRestore(p)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        {appSection}
      </div>

      {incoming && <ImportSheet file={incoming} onClose={() => setIncoming(null)} />}
      {restore && (
        <ConfirmSheet
          title="ترجع لهاي النقطة؟"
          body={`بترجع البيانات زي ما كانت ${when(restore.createdAt)} (${countClients(restore.clients)}). بنحفظ الوضع الحالي كنقطة استرجاع كمان، فبتقدر ترجعله.`}
          confirm="رجّعها"
          onClose={() => setRestore(null)}
          onConfirm={async () => {
            try {
              await store.replaceAll(restore.data, 'قبل الرجوع لنقطة قديمة')
              notify('رجعت البيانات')
            } catch (e) {
              console.error(e)
              notify('ما زبط الرجوع. بياناتك الحالية زي ما هي.', undefined, 'error')
            }
          }}
        />
      )}
    </>
  )
}

function SoundSetting() {
  const on = useSoundOn()
  return (
    <section aria-labelledby="sound">
      <h2 id="sound" className="mb-4 text-xl font-bold">الأصوات</h2>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className="card flex min-h-14 w-full items-center justify-between gap-4 px-4 py-3 text-start"
        onClick={() => void setSoundOn(!on)}
      >
        <span>
          أصوات الكبسات
          <span className="block text-sm text-faint">ما بتطلع إذا الآيفون على الصامت.</span>
        </span>
        <span className={`flex h-8 w-13 shrink-0 items-center rounded-full p-1 transition-colors ${on ? 'justify-end bg-accent' : 'bg-line'}`}>
          <span className={`size-6 rounded-full ${on ? 'bg-accent-ink' : 'bg-soft'}`} />
        </span>
      </button>
    </section>
  )
}

const countContacts = (n: number) => countNoun(n, 'تواصل واحد', 'تواصلين', 'تواصل', 'تواصل')

function when(iso: string): string {
  const d = new Date(iso)
  return `${formatDate(todayStr(d))} الساعة ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

function Row({ icon, label, onClick, disabled }: { icon: ReactNode; label: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-start disabled:opacity-40" disabled={disabled} onClick={onClick}>
      <span className="text-faint">{icon}</span>
      <span className="flex-1">{label}</span>
    </button>
  )
}

function NumberSetting({
  label, value, onSave, hint, integer = false,
}: {
  label: string
  value: number
  onSave: (n: number) => Promise<void>
  hint: (n: number) => string
  integer?: boolean
}) {
  const { notify } = useApp()
  const [text, setText] = useState(String(value))
  // لو تغيّرت القيمة من برا (استيراد نسخة مثلاً)
  useEffect(() => setText((t) => (parseAmount(t) === value ? t : String(value))), [value])
  const n = parseAmount(text)
  const ok = n !== null && n > 0 && n <= 9999 && (!integer || Number.isInteger(n))
  return (
    <TextField
      label={label}
      inputMode={integer ? 'numeric' : 'decimal'}
      enterKeyHint="done"
      value={text}
      error={ok ? null : integer ? 'اكتب رقم صحيح أكبر من صفر' : 'اكتب رقم أكبر من صفر'}
      hint={ok ? hint(n) : undefined}
      onChange={setText}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        if (!ok) setText(String(value))
        else if (n !== value) onSave(n).then(() => notify('انحفظ'), () => notify('ما انحفظ، جرّب مرة ثانية', undefined, 'error'))
      }}
    />
  )
}

function ImportSheet({ file, onClose }: { file: BackupFile; onClose: () => void }) {
  const { data, store, notify } = useApp()
  const [replacing, setReplacing] = useState(false)
  const [busy, setBusy] = useState(false)
  const inc = file.data
  const { meta: _meta, ...current } = data
  const { data: merged, summary: m } = mergeDatasets(current, inc)
  const empty = current.clients.length === 0
  const adds = [
    m.newClients && countClients(m.newClients),
    m.newAds && countAds(m.newAds),
    m.newContacts && countContacts(m.newContacts),
  ].filter((x) => typeof x === 'string')
  const updates = [
    m.updatedClients && countClients(m.updatedClients),
    m.updatedAds && countAds(m.updatedAds),
  ].filter((x) => typeof x === 'string')

  const apply = async (next: Dataset, reason: string, done: string, close: () => void) => {
    setBusy(true)
    try {
      await store.replaceAll(next, reason)
      notify(done)
      close()
    } catch (e) {
      console.error(e)
      notify('ما زبط الاستيراد. بياناتك الحالية زي ما هي.', undefined, 'error')
      close()
    }
  }

  return (
    <Sheet title={replacing ? 'تستبدل كل البيانات؟' : 'شو جوا الملف'} onClose={onClose}>
      {(close) =>
        replacing ? (
          <>
            <p className="mb-5 text-soft">
              بنشيل {countClients(current.clients.length)} الموجودين هلأ وبنحط {countClients(inc.clients.length)} من الملف. قبلها بنحفظ نقطة استرجاع بتلاقيها هون بالإعدادات.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="btn border border-line" disabled={busy} onClick={() => apply(inc, 'قبل استبدال البيانات', 'تبدّلت البيانات', close)}>
                استبدل
              </button>
              <button type="button" className="btn-primary" disabled={busy} onClick={() => setReplacing(false)}>ارجع</button>
            </div>
          </>
        ) : (
          <>
            {file.exportedAt && <p className="mb-3 text-soft">نسخة من {when(file.exportedAt)}</p>}
            <dl className="mb-3 grid grid-cols-3 divide-x divide-line border-y border-line py-3 text-center">
              <Count n={inc.clients.length} label="زباين" />
              <Count n={inc.contacts.length} label="تواصل" />
              <Count n={inc.ads.length} label="إعلانات" />
            </dl>
            {!empty && (
              <p className="mb-5 text-center text-sm text-faint">
                عندك هلأ {countClients(current.clients.length)}، {countContacts(current.contacts.length)}، {countAds(current.ads.length)}
              </p>
            )}
            {empty ? (
              <button type="button" className="btn-primary mt-2 w-full" disabled={busy} onClick={() => apply(inc, '', 'رجعت بياناتك', close)}>
                رجّع البيانات
              </button>
            ) : (
              <div className="space-y-3">
                <p className="text-soft">
                  {adds.length || m.updatedClients || m.updatedAds
                    ? `الدمج ${[adds.length && `بضيف ${adds.join(' و')}`, updates.length && `بحدّث ${updates.join(' و')}`].filter(Boolean).join('، و')}. ما بحذف إشي.`
                    : 'كل اللي بالملف موجود عندك، ما في إشي جديد.'}
                </p>
                <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => apply(merged, 'قبل دمج نسخة', 'اندمجت البيانات', close)}>
                  ادمج مع اللي عندي
                </button>
                <button type="button" className="btn w-full text-soft" disabled={busy} onClick={() => setReplacing(true)}>
                  استبدل كل اللي عندي
                </button>
              </div>
            )}
          </>
        )
      }
    </Sheet>
  )
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm text-faint">{label}</dt>
      <dd className="text-2xl font-bold">{n}</dd>
    </div>
  )
}
