import { CalendarDays, X } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { addDays, countDays, formatDate, relativeDay } from '../lib/dates'
import { normalize } from '../lib/filters'
import type { DateStr } from '../lib/types'

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: ReactNode
  error?: string | null
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-soft">
        {label}
      </label>
      {children(id)}
      {error ? (
        <p role="alert" className="mt-1.5 text-sm text-accent">
          {error}
        </p>
      ) : (
        hint && <div className="mt-1.5 text-sm text-faint">{hint}</div>
      )}
    </div>
  )
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: ReactNode
  error?: string | null
}

export function TextField({ label, value, onChange, hint, error, className = '', ...rest }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => (
        <input
          id={id}
          className={`field ${className}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          aria-invalid={!!error}
          {...rest}
        />
      )}
    </Field>
  )
}

export function TextArea({
  label,
  value,
  onChange,
  hint,
  className = '',
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: ReactNode
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <textarea
          id={id}
          rows={3}
          className={`field resize-none leading-relaxed ${className}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...rest}
        />
      )}
    </Field>
  )
}

/** حقل نص مع اقتراحات بكبسة وحدة تحته. */
export function SuggestField({
  suggestions,
  ...props
}: InputProps & { suggestions: string[] }) {
  const q = normalize(props.value)
  const exact = suggestions.some((s) => normalize(s) === q)
  const shown = (q && !exact ? suggestions.filter((s) => normalize(s).includes(q)) : suggestions).slice(0, 12)
  return (
    <div>
      <TextField {...props} />
      {shown.length > 0 && (
        <div className="scroll-x mt-2">
          {shown.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              aria-pressed={normalize(s) === q}
              onClick={() => props.onChange(normalize(s) === q ? '' : s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * حقل التاريخ الأصلي (عجلة الآيفون) بس العرض دايماً DD/MM/YYYY.
 * الحقل الحقيقي شفاف فوق النص.
 */
export function DateField({
  label,
  value,
  onChange,
  today,
  clearable = false,
  max,
  min,
  hint,
  error,
}: {
  label: string
  value: DateStr | null
  onChange: (d: DateStr | null) => void
  today: DateStr
  clearable?: boolean
  max?: DateStr
  min?: DateStr
  hint?: ReactNode
  error?: string | null
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => (
        <div className="field relative flex items-center gap-3">
          <CalendarDays size={20} className="shrink-0 text-faint" aria-hidden />
          <span className={value ? '' : 'text-faint'}>
            {value ? (
              <>
                <span className="ltr">{formatDate(value)}</span>
                <span className="ms-2 text-sm text-faint">{relativeDay(value, today)}</span>
              </>
            ) : (
              'اختار التاريخ'
            )}
          </span>
          <input
            id={id}
            type="date"
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            value={value ?? ''}
            max={max}
            min={min}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker()
              } catch {
                // الآيفون بيفتح العجلة لحاله
              }
            }}
            onChange={(e) => (e.target.value || clearable) && onChange(e.target.value || null)}
          />
          {clearable && value && (
            <button
              type="button"
              className="icon-btn relative -my-2 ms-auto -me-3"
              onClick={() => onChange(null)}
              aria-label={`امسح ${label}`}
            >
              <X size={18} />
            </button>
          )}
        </div>
      )}
    </Field>
  )
}

export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
  scroll = false,
  hideLabel = false,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T | null
  onChange: (v: T) => void
  scroll?: boolean
  hideLabel?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      {!hideLabel && <div className="mb-1.5 text-sm text-soft">{label}</div>}
      <div className={scroll ? 'scroll-x' : 'flex flex-wrap gap-2'}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            className="chip"
            aria-checked={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** اختيار موعد: كبسات جاهزة + تاريخ على كيفك + بدون. */
export function FollowUpPicker({
  label,
  value,
  onChange,
  today,
  days,
  allowNone = true,
}: {
  label: string
  /** undefined = لسا ما اختار */
  value: DateStr | null | undefined
  onChange: (d: DateStr | null) => void
  today: DateStr
  days: number[]
  allowNone?: boolean
}) {
  const offsets = [...new Set(days)].sort((a, b) => a - b)
  const match = offsets.find((n) => value === addDays(today, n))
  const custom = !!value && match === undefined
  const dayLabel = (n: number) => (n === 0 ? 'اليوم' : n === 1 ? 'بكرا' : `بعد ${countDays(n)}`)
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1.5 text-sm text-soft">{label}</div>
      <div className="flex flex-wrap gap-2">
        {offsets.map((n) => (
          <button key={n} type="button" className="chip" aria-pressed={match === n} onClick={() => onChange(addDays(today, n))}>
            {dayLabel(n)}
          </button>
        ))}
        <span className="chip relative focus-within:border-accent" data-on={custom}>
          <CalendarDays size={18} aria-hidden />
          {custom ? <span className="ltr">{formatDate(value)}</span> : 'تاريخ ثاني'}
          <input
            type="date"
            aria-label={`${label}: تاريخ ثاني`}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            value={value ?? ''}
            min={today}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker()
              } catch {
                // الآيفون بيفتح العجلة لحاله
              }
            }}
            onChange={(e) => e.target.value && onChange(e.target.value)}
          />
        </span>
        {allowNone && (
          <button type="button" className="chip" aria-pressed={value === null} onClick={() => onChange(null)}>
            بدون موعد
          </button>
        )}
      </div>
    </div>
  )
}
