import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { navigate } from '../app/router'
import { useApp } from '../app/state'
import { newId } from '../lib/ids'
import { countClients, countNoun } from '../lib/numbers'
import type { Client, Contact, DateStr, Status } from '../lib/types'
import { findDuplicate, nameFromUsername, PARSE_ERROR, parseBulk } from '../lib/username'
import { BottomBar, Handle, SubHeader } from '../ui/bits'
import { DateField, FollowUpPicker, SuggestField, TextArea } from '../ui/fields'
import { STATUS_OPTIONS, useSuggestions } from './ClientForm'

interface Row {
  username: string
  name: string
  niche: string
  status: Status
}
interface Draft {
  text: string
  rows: Row[] | null
  skipped: { line: string; why: string }[]
}

// الآيفون ممكن يسكّر التطبيق وإنت بتنسخ روابط من إنستغرام، فبنحفظ المسودة أول بأول
const KEY = 'zabayni.bulkDraft'
const EMPTY: Draft = { text: '', rows: null, skipped: [] }
function loadDraft(): Draft {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Draft>) }
  } catch {
    return EMPTY
  }
}

export function BulkScreen() {
  const { data, today, change } = useApp()
  const sug = useSuggestions()
  const [d, setD] = useState(loadDraft)
  const [city, setCity] = useState(sug.defaultCity)
  const [last, setLast] = useState<DateStr | null>(null)
  const [next, setNext] = useState<DateStr | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    try {
      if (d === EMPTY || (!d.text && !d.rows)) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, JSON.stringify(d))
    } catch {
      // المسودة رفاهية، مش مشكلة لو ما انحفظت
    }
  }, [d])

  const lines = d.text.split('\n').filter((l) => l.trim()).length

  const review = () => {
    const rows: Row[] = []
    const skipped: Draft['skipped'] = []
    for (const r of parseBulk(d.text, data.clients)) {
      if (!r.result.ok) skipped.push({ line: r.line, why: PARSE_ERROR[r.result.reason] })
      else if (r.existing) skipped.push({ line: `@${r.result.username}`, why: `موجود عندك باسم ${r.existing.name}` })
      else if (r.repeated) skipped.push({ line: `@${r.result.username}`, why: 'مكرر بالقائمة' })
      else rows.push({ username: r.result.username, name: '', niche: '', status: 'new' })
    }
    setD({ ...d, rows, skipped })
    scrollTo(0, 0)
  }

  if (!d.rows) {
    return (
      <div className="pb-24">
        <SubHeader title="إضافة قائمة" back="/add" />
        <p className="mb-4 text-soft">الصق روابط الحسابات، كل رابط بسطر. قبل الحفظ بتراجعهم واحد واحد.</p>
        <TextArea
          label={lines ? `الروابط (${countClients(lines)})` : 'الروابط'}
          rows={12}
          dir="ltr"
          className="text-left text-sm"
          placeholder={'https://instagram.com/shop_one\n@shop_two'}
          value={d.text}
          onChange={(text) => setD({ ...d, text })}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <BottomBar>
          <button type="button" className="btn-primary flex-1" disabled={!lines} onClick={review}>
            راجعهم
          </button>
        </BottomBar>
      </div>
    )
  }

  const rows = d.rows
  const setRow = (i: number, p: Partial<Row>) => setD({ ...d, rows: rows.map((r, k) => (k === i ? { ...r, ...p } : r)) })
  // ممكن ينضاف زبون من مكان ثاني والمسودة مفتوحة
  const clash = rows.filter((r) => findDuplicate(data.clients, r.username))

  const save = async () => {
    setBusy(true)
    const good = rows.filter((r) => !clash.includes(r))
    const clients: Client[] = good.map((r) => ({
      id: newId(), updatedAt: '', username: r.username, name: r.name.trim() || nameFromUsername(r.username),
      niche: r.niche.trim(), city: city.trim(), phone: '', notes: '', status: r.status,
      nextFollowUp: r.status === 'refused' ? null : next, createdDate: today,
    }))
    const contacts: Contact[] = last
      ? clients
          .filter((c) => c.status !== 'new')
          .map((c) => ({
            id: newId(), updatedAt: '', clientId: c.id, date: last,
            type: c.status === 'contacted' ? 'first' : 'followup', note: '',
          }))
      : []
    if (await change({ putClients: clients, putContacts: contacts }, `انضاف ${countClients(clients.length)}`)) {
      localStorage.removeItem(KEY)
      navigate('/clients', { replace: true })
    } else setBusy(false)
  }

  return (
    <div className="pb-24">
      <SubHeader title="راجع قبل الحفظ" back="/add" />
      {d.skipped.length > 0 && (
        <details className="card mb-5 px-4 py-3">
          <summary className="min-h-8 cursor-pointer font-medium">
            ما رح ينضاف: {countNoun(d.skipped.length, 'سطر واحد', 'سطرين', 'سطور', 'سطر')}
          </summary>
          <ul className="mt-2 space-y-2 text-sm">
            {d.skipped.map((s, i) => (
              <li key={i}>
                <bdi className="block truncate text-soft">{s.line}</bdi>
                <span className="text-faint">{s.why}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {rows.length > 0 && (
        <section className="mb-7 space-y-5" aria-label="للكل">
          <h2 className="text-lg font-bold">للكل</h2>
          <label className="block">
            <span className="mb-1.5 block text-sm text-soft">حالتهم (وبتقدر تغيّر كل واحد لحاله تحت)</span>
            <StatusSelect value="" onChange={(status) => setD({ ...d, rows: rows.map((r) => ({ ...r, status })) })} placeholder="اختار حالة للكل" />
          </label>
          <SuggestField label="المدينة" value={city} onChange={setCity} suggestions={sug.cities} />
          <DateField
            label="آخر تواصل تقريباً"
            hint="بينحسب لكل واحد حالته مش «لسا ما راسلته»."
            value={last}
            onChange={setLast}
            today={today}
            max={today}
            clearable
          />
          <FollowUpPicker label="المتابعة الجاية" value={next} onChange={setNext} today={today} days={[0, 1, 3, 7]} />
        </section>
      )}
      <h2 className="mb-3 text-lg font-bold">{rows.length ? countClients(rows.length) : 'ما في زباين جداد بالقائمة'}</h2>
      <datalist id="niches">{sug.niches.map((n) => <option key={n} value={n} />)}</datalist>
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.username} className="card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-soft">
                <Handle username={r.username} />
                {clash.includes(r) && <span className="ms-2 text-sm text-accent">صار موجود عندك</span>}
              </span>
              <button type="button" className="icon-btn -my-2 -me-2" aria-label={`شيل ${r.username}`} onClick={() => setD({ ...d, rows: rows.filter((_, k) => k !== i) })}>
                <X size={20} />
              </button>
            </div>
            <input
              className="field mb-2 !bg-ink"
              aria-label={`اسم المحل ${r.username}`}
              placeholder={`اسم المحل (${nameFromUsername(r.username)})`}
              value={r.name}
              onChange={(e) => setRow(i, { name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <StatusSelect value={r.status} onChange={(status) => setRow(i, { status })} label={`حالة ${r.username}`} />
              <input
                className="field !bg-ink"
                list="niches"
                aria-label={`مجال ${r.username}`}
                placeholder="المجال"
                value={r.niche}
                onChange={(e) => setRow(i, { niche: e.target.value })}
              />
            </div>
          </li>
        ))}
      </ul>
      <BottomBar>
        <button type="button" className="btn-quiet" onClick={() => setD({ ...d, rows: null })}>
          عدّل الروابط
        </button>
        <button type="button" className="btn-primary flex-1" disabled={busy || rows.length === clash.length} onClick={save}>
          احفظ {rows.length > clash.length ? countClients(rows.length - clash.length) : ''}
        </button>
      </BottomBar>
    </div>
  )
}

function StatusSelect({
  value, onChange, placeholder, label,
}: {
  value: Status | ''
  onChange: (s: Status) => void
  placeholder?: string
  label?: string
}) {
  return (
    <select className="field appearance-none !bg-ink" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as Status)}>
      {placeholder && <option value="" disabled>{placeholder}</option>}
      {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}
