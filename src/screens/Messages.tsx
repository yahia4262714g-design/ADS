import { useRef, useState } from 'react'
import { useApp } from '../app/state'
import { DEFAULT_TEMPLATES } from '../lib/defaults'
import { TEMPLATE_KEYS, TEMPLATE_LABEL, type TemplateKey } from '../lib/types'
import { SubHeader } from '../ui/bits'

const TAG = '{الاسم}'

export function MessagesScreen() {
  const { data, store, notify } = useApp()
  const [t, setT] = useState(data.settings.templates)

  const set = (k: TemplateKey, v: string) => {
    const next = { ...t, [k]: v }
    setT(next)
    store.saveSettings({ templates: next }).catch(() => notify('ما انحفظ النص، جرّب مرة ثانية', undefined, 'error'))
  }

  return (
    <div className="pb-[calc(var(--safe-b)+2rem)]">
      <SubHeader title="نصوص الرسائل" back="/settings" />
      <p className="mb-6 text-soft">مكان {TAG} بينحط اسم المحل لحاله. التعديل بينحفظ وإنت بتكتب.</p>
      <div className="space-y-9">
        {TEMPLATE_KEYS.map((k) => (
          <Template key={k} id={k} value={t[k]} onChange={(v) => set(k, v)} />
        ))}
      </div>
    </div>
  )
}

function Template({ id, value, onChange }: { id: TemplateKey; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const insert = () => {
    const el = ref.current!
    const at = el.selectionStart ?? value.length
    onChange(value.slice(0, at) + TAG + value.slice(el.selectionEnd ?? at))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(at + TAG.length, at + TAG.length)
    })
  }
  return (
    <section>
      <label htmlFor={`t-${id}`} className="mb-2 block text-lg font-bold">{TEMPLATE_LABEL[id]}</label>
      <textarea
        ref={ref}
        id={`t-${id}`}
        rows={5}
        className="field resize-none leading-relaxed"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {!value.includes(TAG) && <button type="button" className="chip" onClick={insert}>حط {TAG}</button>}
        {value !== DEFAULT_TEMPLATES[id] && (
          <button type="button" className="chip" onClick={() => onChange(DEFAULT_TEMPLATES[id])}>رجّع النص الأصلي</button>
        )}
      </div>
    </section>
  )
}
