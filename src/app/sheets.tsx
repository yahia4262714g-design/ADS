import { Check, Copy, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { addDays } from '../lib/dates'
import { newId } from '../lib/ids'
import { fillTemplate, suggestAfterContact, type ClientView } from '../lib/rules'
import {
  CONTACT_LABEL, CONTACT_TYPES, STATUSES, STATUS_LABEL, TEMPLATE_KEYS, TEMPLATE_LABEL,
  type ContactType, type DateStr, type TemplateKey,
} from '../lib/types'
import { chatUrl } from '../lib/username'
import { InstagramIcon } from '../ui/InstagramIcon'
import { Sheet } from '../ui/Sheet'
import { Choices, DateField, FollowUpPicker, TextArea, TextField } from '../ui/fields'
import { play } from './sound'
import { useApp, type SheetState } from './state'

export function SheetHost() {
  const { sheet, view } = useApp()
  if (!sheet) return null
  const v = view(sheet.clientId)
  if (!v) return null
  const key = JSON.stringify(sheet)
  switch (sheet.kind) {
    case 'contact':
      return <ContactSheet key={key} v={v} state={sheet} />
    case 'snooze':
      return <SnoozeSheet key={key} v={v} />
    case 'message':
      return <MessageSheet key={key} v={v} initial={sheet.template} />
    case 'status':
      return <StatusSheet key={key} v={v} />
    case 'suggest':
      return <SuggestSheet key={key} v={v} state={sheet} />
  }
}

function ContactSheet({ v, state }: { v: ClientView; state: Extract<SheetState, { kind: 'contact' }> }) {
  const { today, data, change, openSheet, notify } = useApp()
  const c = v.client
  const editing = state.contactId ? v.contacts.find((x) => x.id === state.contactId) : undefined
  const [type, setType] = useState<ContactType>(
    editing?.type ?? (c.status === 'new' && !v.lastContact ? 'first' : 'followup'),
  )
  const [date, setDate] = useState<DateStr>(editing?.date ?? today)
  const [note, setNote] = useState(editing?.note ?? '')
  const [next, setNext] = useState<DateStr | null>(addDays(today, data.settings.followUpDays))
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    const row = { id: editing?.id ?? newId(), updatedAt: '', clientId: c.id, date, type, note: note.trim() }
    const undo = await change(
      { putContacts: [row], ...(editing ? {} : { patchClients: [{ id: c.id, patch: { nextFollowUp: next } }] }) },
      null,
    )
    if (!undo) return setBusy(false)
    const lead = editing ? 'تعدّل السجل' : `سجّلنا التواصل مع ${c.name}`
    notify(lead, [undo])
    const to = editing ? null : suggestAfterContact(c.status, type)
    openSheet(to ? { kind: 'suggest', clientId: c.id, to, lead } : null)
  }

  return (
    <Sheet title={editing ? 'تعديل السجل' : c.name} onClose={() => openSheet(null)}>
      {(close) => (
        <div className="space-y-5">
          <Choices
            label="شو صار؟"
            options={CONTACT_TYPES.map((t) => ({ value: t, label: CONTACT_LABEL[t] }))}
            value={type}
            onChange={setType}
          />
          {(state.withDate || editing) && (
            <DateField label="التاريخ" value={date} onChange={(d) => d && setDate(d)} today={today} max={today} />
          )}
          {!editing && (
            <FollowUpPicker
              label="متى تتابعه المرة الجاية؟"
              value={next}
              onChange={setNext}
              today={today}
              days={[3, 7, 14, data.settings.followUpDays]}
            />
          )}
          <TextField label="ملاحظة (اختياري)" value={note} onChange={setNote} enterKeyHint="done" />
          <button type="button" className="btn-primary w-full" disabled={busy} onClick={save}>
            <Check size={20} /> {editing ? 'احفظ التعديل' : 'سجّل التواصل'}
          </button>
          {editing && (
            <button
              type="button"
              className="btn -mt-2 w-full text-soft"
              onClick={async () => {
                await change({ deleteContacts: [editing.id] }, 'انحذف السجل')
                close()
              }}
            >
              احذف السجل
            </button>
          )}
        </div>
      )}
    </Sheet>
  )
}

function SnoozeSheet({ v }: { v: ClientView }) {
  const { today, change, openSheet } = useApp()
  const c = v.client
  return (
    <Sheet title={`أجّل ${c.name}`} onClose={() => openSheet(null)}>
      {(close) => (
        <FollowUpPicker
          label="لمتى؟"
          value={c.nextFollowUp && c.nextFollowUp > today ? c.nextFollowUp : undefined}
          today={today}
          days={[1, 3, 7, 14]}
          allowNone={c.nextFollowUp !== null}
          onChange={async (d) => {
            await change(
              { patchClients: [{ id: c.id, patch: { nextFollowUp: d } }] },
              d ? `تأجّل ${c.name}` : `انشال موعد ${c.name}`,
            )
            close()
          }}
        />
      )}
    </Sheet>
  )
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // طريقة قديمة لو المتصفح منع النسخ
    const t = document.createElement('textarea')
    t.value = text
    t.setAttribute('readonly', '')
    t.style.cssText = 'position:fixed;opacity:0;font-size:16px'
    ;(document.querySelector('dialog[open]') ?? document.body).append(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}

function MessageSheet({ v, initial }: { v: ClientView; initial: TemplateKey }) {
  const { data, openSheet } = useApp()
  const c = v.client
  const fill = (k: TemplateKey) => fillTemplate(data.settings.templates[k], c.name)
  const [key, setKey] = useState(initial)
  const [text, setText] = useState(() => fill(initial))
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  return (
    <Sheet title={`رسالة لـ${c.name}`} onClose={() => openSheet(null)}>
      <div className="space-y-4">
        <Choices
          label="نوع الرسالة"
          hideLabel
          scroll
          options={TEMPLATE_KEYS.map((k) => ({ value: k, label: TEMPLATE_LABEL[k] }))}
          value={key}
          onChange={(k) => {
            setKey(k)
            setText(fill(k))
            setState('idle')
          }}
        />
        <TextArea
          label="الرسالة (بتقدر تعدّلها قبل النسخ)"
          rows={6}
          value={text}
          onChange={(t) => {
            setText(t)
            setState('idle')
          }}
        />
        <p role="status" className="sr-only">
          {state === 'copied' ? 'انتسخت الرسالة' : ''}
        </p>
        {state === 'copied' ? (
          <div className="grid grid-cols-2 gap-3">
            <a className="btn-primary" href={chatUrl(c.username)} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} /> افتح المحادثة
            </a>
            <button
              type="button"
              className="btn-quiet"
              onClick={() => openSheet({ kind: 'contact', clientId: c.id })}
            >
              <Check size={20} /> تم التواصل
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn-primary w-full"
            disabled={!text.trim()}
            onClick={async () => {
              const ok = await copyText(text)
              setState(ok ? 'copied' : 'failed')
              void play(ok ? 'success' : 'error')
            }}
          >
            <Copy size={20} /> انسخ الرسالة
          </button>
        )}
        <p className="text-sm text-faint">
          {state === 'copied'
            ? 'انتسخت. الصقها بالمحادثة، وارجع سجّل إنك تواصلت.'
            : state === 'failed'
              ? 'ما زبط النسخ. اضغط مطوّل على النص وانسخه بإيدك.'
              : 'التطبيق بنسخ النص بس، وإنت اللي بتبعته.'}
        </p>
      </div>
    </Sheet>
  )
}

function StatusSheet({ v }: { v: ClientView }) {
  const { change, openSheet } = useApp()
  const c = v.client
  return (
    <Sheet title="حالة الزبون" onClose={() => openSheet(null)}>
      {(close) => (
        <div role="radiogroup" aria-label="حالة الزبون" className="-mx-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={s === c.status}
              className="flex min-h-12 w-full items-center justify-between rounded-xl px-3 active:bg-raised aria-checked:font-bold"
              onClick={async () => {
                if (s !== c.status) {
                  await change({ patchClients: [{ id: c.id, patch: { status: s } }] }, `صارت الحالة: ${STATUS_LABEL[s]}`)
                }
                close()
              }}
            >
              {STATUS_LABEL[s]}
              {s === c.status && <Check size={20} className="text-accent" />}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}

function SuggestSheet({ v, state }: { v: ClientView; state: Extract<SheetState, { kind: 'suggest' }> }) {
  const { change, openSheet, toast, notify } = useApp()
  const c = v.client
  return (
    <Sheet title="نغيّر الحالة؟" onClose={() => openSheet(null)}>
      {(close) => (
        <>
          <p className="mb-5 text-soft">
            {state.lead}. حالته هلأ «{STATUS_LABEL[c.status]}»، والأنسب «{STATUS_LABEL[state.to]}».
          </p>
          <div className="grid gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={async () => {
                const undo = await change({ patchClients: [{ id: c.id, patch: { status: state.to } }] }, null)
                if (undo) notify(`${state.lead}، وصارت الحالة: ${STATUS_LABEL[state.to]}`, [undo, ...(toast?.undo ?? [])])
                close()
              }}
            >
              غيّرها لـ«{STATUS_LABEL[state.to]}»
            </button>
            <button type="button" className="btn text-soft" onClick={close}>
              خليها زي ما هي
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/** الأزرار الأربعة على كل بطاقة. */
export function ClientActions({ v, template }: { v: ClientView; template: TemplateKey }) {
  const { openSheet } = useApp()
  const id = v.client.id
  const cls =
    'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs text-soft transition-colors active:bg-raised'
  return (
    <div className="grid grid-cols-4 gap-1">
      <a className={cls} href={`https://instagram.com/${v.client.username}`} target="_blank" rel="noopener noreferrer">
        <InstagramIcon size={21} /> افتح إنستغرام
      </a>
      <button type="button" className={cls} onClick={() => openSheet({ kind: 'message', clientId: id, template })}>
        <Copy size={21} strokeWidth={1.75} /> انسخ رسالة
      </button>
      <button type="button" className={`${cls} !text-accent`} onClick={() => openSheet({ kind: 'contact', clientId: id })}>
        <Check size={21} /> تم التواصل
      </button>
      <button type="button" className={cls} onClick={() => openSheet({ kind: 'snooze', clientId: id })}>
        <SnoozeIcon /> أجّل
      </button>
    </div>
  )
}

const SnoozeIcon = () => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
)
