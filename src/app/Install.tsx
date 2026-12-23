import { Share, SquarePlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { isInAppBrowser, isIos, isStandalone } from './platform'

const KEY = 'zabayni.skipInstall'

const needsInstall = () => isIos() && !isStandalone()

/** بسفاري وقبل أي بيانات: خطوات التثبيت أول إشي. */
export function useInstallGate(hasData: boolean) {
  const [skipped, setSkipped] = useState(() => {
    try {
      return sessionStorage.getItem(KEY) === '1'
    } catch {
      return false
    }
  })
  return {
    show: needsInstall() && !hasData && !skipped,
    skip: () => {
      try {
        sessionStorage.setItem(KEY, '1')
      } catch {
        // بيضل مخفي لحد ما تتسكر الصفحة
      }
      setSkipped(true)
    },
  }
}

export function InstallScreen({ onSkip }: { onSkip: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 pt-[calc(var(--safe-t)+2.5rem)] pb-[calc(var(--safe-b)+1.5rem)]">
      <img src={`${import.meta.env.BASE_URL}apple-touch-icon.png`} alt="" width="76" height="76" className="mb-6 rounded-[18px]" />
      <h1 className="text-3xl leading-tight font-bold">ثبّت زبايني قبل ما تبلّش</h1>
      <p className="mt-3 text-soft">
        لا تدخّل زباينك من هون. التطبيق المثبّت وسفاري ممكن كل واحد يحفظ بياناته لحاله، واللي بتكتبه هون ممكن ما تلاقيه بعد التثبيت.
      </p>
      <InstallSteps />
      <button type="button" className="btn mt-auto w-full text-soft" onClick={onSkip}>كمّل بدون تثبيت</button>
    </main>
  )
}

export function InstallSteps() {
  if (isInAppBrowser()) {
    return (
      <p className="card mt-7 p-4">
        إنت فاتح الصفحة من جوا تطبيق ثاني. اضغط النقاط الثلاث فوق، واختار «فتح في المتصفح» أو افتح الرابط بسفاري، وبعدها كمّل التثبيت.
      </p>
    )
  }
  return (
    <ol className="mt-7 space-y-5">
      <Step n={1}>اضغط زر المشاركة <Share size={20} className="mx-1 inline text-accent" aria-hidden /> بشريط سفاري. إذا مش ظاهر، اضغط زر النقاط الثلاث أول.</Step>
      <Step n={2}>انزل بالقائمة واختار «إضافة إلى الشاشة الرئيسية» <SquarePlus size={20} className="mx-1 inline text-accent" aria-hidden /></Step>
      <Step n={3}>اضغط «إضافة»، وسكّر سفاري.</Step>
      <Step n={4}>افتح زبايني من الأيقونة اللي نزلت على الشاشة، ودايماً ادخل منها.</Step>
    </ol>
  )
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="w-6 shrink-0 text-2xl leading-8 font-bold text-accent">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  )
}

/** تنبيه مختصر لو كمّل بسفاري. */
export function InstallNote() {
  if (!needsInstall()) return null
  return (
    <details className="mb-6 rounded-xl border border-accent/60 px-4 py-3">
      <summary className="min-h-7 cursor-pointer font-medium">إنت فاتح من سفاري، ثبّت التطبيق</summary>
      <p className="mt-2 text-sm text-soft">
        إذا دخّلت بيانات هون، اعمل نسخة احتياطية من الإعدادات قبل التثبيت، وبعدها رجّعها من التطبيق المثبّت.
      </p>
      <InstallSteps />
    </details>
  )
}
