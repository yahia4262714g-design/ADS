import { ChevronDown, ClipboardPaste, ListPlus, UserCheck } from 'lucide-react'
import { useState } from 'react'
import { href, navigate } from '../app/router'
import { useApp } from '../app/state'
import { DEFAULT_CITY, NICHE_SUGGESTIONS } from '../lib/defaults'
import { addDays } from '../lib/dates'
import { distinct } from '../lib/filters'
import { newId } from '../lib/ids'
import { toWesternDigits } from '../lib/numbers'
import type { ClientView } from '../lib/rules'
import { STATUSES, STATUS_LABEL, type Client, type Contact, type DateStr, type Status } from '../lib/types'
import { findDuplicate, nameFromUsername, PARSE_ERROR, parseUsername } from '../lib/username'
import { BottomBar, Handle, StatusTag, SubHeader } from '../ui/bits'
import { Choices, DateField, FollowUpPicker, SuggestField, TextArea, TextField } from '../ui/fields'

export function useSuggestions() {
  const { data } = useApp()
  const cities = distinct(data.clients.map((c) => c.city))
  return {
    niches: distinct([...data.clients.map((c) => c.niche), ...NICHE_SUGGESTIONS]),
    cities: distinct([...cities, DEFAULT_CITY]),
    defaultCity: cities[0] ?? DEFAULT_CITY,
  }
}

export const STATUS_OPTIONS = STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))

export function AddScreen() {
  const { data, today, change } = useApp()
  const sug = useSuggestions()
  const [link, setLink] = useState('')
  const [touched, setTouched] = useState(false)
  const [name, setName] = useState('')
  const [status, setStatus] = useState<Status>('new')
  const [niche, setNiche] = useState('')
  const [city, setCity] = useState(sug.defaultCity)
  const [next, setNext] = useState<DateStr | null>(today)
  const [nextTouched, setNextTouched] = useState(false)
  const [last, setLast] = useState<DateStr | null>(null)
  const [more, setMore] = useState(false)
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const parsed = parseUsername(link)
  const dup = parsed.ok ? findDuplicate(data.clients, parsed.username) : undefined
  const error = !parsed.ok && (parsed.reason !== 'empty' || touched) && link.length > 2 ? PARSE_ERROR[parsed.reason] : null

  const pickStatus = (s: Status) => {
    setStatus(s)
    if (!nextTouched) {
      setNext(s === 'new' ? today : s === 'refused' ? null : addDays(today, data.settings.followUpDays))
    }
    if (s === 'new') setLast(null)
    else if (s === 'contacted' && !last) setLast(today)
  }

  const save = async () => {
    setTouched(true)
    if (!parsed.ok || dup) return
    setBusy(true)
    const id = newId()
    const client: Client = {
      id, updatedAt: '', username: parsed.username, name: name.trim() || nameFromUsername(parsed.username),
      niche: niche.trim(), city: city.trim(), phone: toWesternDigits(phone).trim(), notes: notes.trim(),
      status, nextFollowUp: next, createdDate: today,
    }
    const contacts: Contact[] = last
      ? [{ id: newId(), updatedAt: '', clientId: id, date: last, type: status === 'contacted' ? 'first' : 'followup', note: '' }]
      : []
    const undo = await change({ putClients: [client], putContacts: contacts }, `انضاف ${client.name}`)
    if (undo) navigate(`/clients/${id}`, { replace: true })
    else setBusy(false)
  }

  return (
    <div className="pb-24">
      <SubHeader
        title="زبون جديد"
        back="/"
        end={
          <a href={href('/add/bulk')} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-soft active:bg-raised">
            <ListPlus size={20} /> الصق قائمة
          </a>
        }
      />
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                label="رابط إنستغرام أو اسم المستخدم"
                dir="ltr"
                className="text-left"
                placeholder="@shop_name"
                value={link}
                onChange={setLink}
                onBlur={() => setTouched(true)}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                inputMode="url"
                autoFocus
              />
            </div>
            {'clipboard' in navigator && (
              <button
                type="button"
                className="btn-quiet !px-4"
                onClick={async () => {
                  try {
                    setLink(await navigator.clipboard.readText())
                  } catch {
                    // المستخدم رفض اللصق، بقدر يلصق بإيده
                  }
                }}
              >
                <ClipboardPaste size={20} /> الصق
              </button>
            )}
          </div>
          <div className="mt-2 min-h-6 text-sm" role="status">
            {dup ? (
              <DuplicateNote client={dup} />
            ) : parsed.ok ? (
              <span className="inline-flex items-center gap-2 text-soft">
                <UserCheck size={18} className="text-accent" /> الحساب: <Handle username={parsed.username} />
              </span>
            ) : (
              error && <span className="text-accent">{error}</span>
            )}
          </div>
        </div>
        <TextField
          label="اسم المحل"
          value={name}
          onChange={setName}
          placeholder={parsed.ok ? nameFromUsername(parsed.username) : ''}
          enterKeyHint="done"
        />
        <Choices label="الحالة" scroll options={STATUS_OPTIONS} value={status} onChange={pickStatus} />
        <SuggestField label="المجال" value={niche} onChange={setNiche} suggestions={sug.niches} />
        {status !== 'new' && (
          <DateField label="آخر مرة تواصلت معه" value={last} onChange={setLast} today={today} max={today} clearable />
        )}
        {status !== 'refused' && (
          <FollowUpPicker
            label={status === 'new' ? 'متى تراسله؟' : 'متى تتابعه؟'}
            value={next}
            onChange={(d) => {
              setNext(d)
              setNextTouched(true)
            }}
            today={today}
            days={[0, 1, 3, 7, data.settings.followUpDays]}
          />
        )}
        {more ? (
          <>
            <SuggestField label="المدينة" value={city} onChange={setCity} suggestions={sug.cities} />
            <TextField label="التلفون" type="tel" dir="ltr" className="text-left" value={phone} onChange={setPhone} />
            <TextArea label="ملاحظات" value={notes} onChange={setNotes} />
          </>
        ) : (
          <button type="button" className="flex min-h-11 items-center gap-2 text-soft" onClick={() => setMore(true)}>
            <ChevronDown size={20} /> المدينة ({city || 'فاضية'})، التلفون، وملاحظات
          </button>
        )}
        <BottomBar>
          <button type="submit" className="btn-primary flex-1" disabled={busy || !parsed.ok || !!dup}>
            احفظ الزبون
          </button>
        </BottomBar>
      </form>
    </div>
  )
}

function DuplicateNote({ client }: { client: Client }) {
  return (
    <a href={href(`/clients/${client.id}`)} className="flex min-h-13 items-center justify-between gap-3 rounded-xl border border-accent bg-accent/10 px-4 py-2">
      <span>
        <span className="block font-bold">موجود عندك: {client.name}</span>
        <StatusTag status={client.status} />
      </span>
      <span className="font-medium text-accent">افتحه</span>
    </a>
  )
}

export function EditClientScreen({ v }: { v: ClientView }) {
  const { data, today, change } = useApp()
  const sug = useSuggestions()
  const [f, setF] = useState(v.client)
  const [link, setLink] = useState(`@${v.client.username}`)
  const [busy, setBusy] = useState(false)
  const set = (p: Partial<Client>) => setF((o) => ({ ...o, ...p }))
  const back = `/clients/${v.client.id}`
  const parsed = parseUsername(link)
  const dup = parsed.ok ? findDuplicate(data.clients, parsed.username, v.client.id) : undefined
  const error = !parsed.ok ? PARSE_ERROR[parsed.reason] : dup ? `هذا الحساب مسجّل باسم ${dup.name}` : null

  const save = async () => {
    if (!parsed.ok || dup) return
    setBusy(true)
    const patch = {
      name: f.name.trim() || nameFromUsername(parsed.username), username: parsed.username, niche: f.niche.trim(),
      city: f.city.trim(), phone: toWesternDigits(f.phone).trim(), notes: f.notes.trim(), status: f.status,
      nextFollowUp: f.nextFollowUp,
    }
    if (await change({ patchClients: [{ id: f.id, patch }] }, 'انحفظ التعديل')) navigate(back, { replace: true })
    else setBusy(false)
  }

  return (
    <div className="pb-24">
      <SubHeader title="تعديل الزبون" back={back} />
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <TextField label="اسم المحل" value={f.name} onChange={(name) => set({ name })} />
        <TextField
          label="حساب إنستغرام" dir="ltr" className="text-left" value={link} onChange={setLink} error={error}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"
        />
        <Choices label="الحالة" options={STATUS_OPTIONS} value={f.status} onChange={(status) => set({ status })} />
        <DateField label="المتابعة الجاية" value={f.nextFollowUp} onChange={(nextFollowUp) => set({ nextFollowUp })} today={today} clearable />
        <SuggestField label="المجال" value={f.niche} onChange={(niche) => set({ niche })} suggestions={sug.niches} />
        <SuggestField label="المدينة" value={f.city} onChange={(city) => set({ city })} suggestions={sug.cities} />
        <TextField label="التلفون" type="tel" dir="ltr" className="text-left" value={f.phone} onChange={(phone) => set({ phone })} />
        <TextArea label="ملاحظات" rows={4} value={f.notes} onChange={(notes) => set({ notes })} />
        <BottomBar>
          <button type="submit" className="btn-primary flex-1" disabled={busy || !!error}>احفظ التعديل</button>
        </BottomBar>
      </form>
    </div>
  )
}
