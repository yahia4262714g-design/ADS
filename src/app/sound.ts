import error from '../sounds/error.wav?no-inline'
import money from '../sounds/money.wav?no-inline'
import remove from '../sounds/remove.wav?no-inline'
import success from '../sounds/success.wav?no-inline'
import tab from '../sounds/tab.wav?no-inline'
import tap from '../sounds/tap.wav?no-inline'
import { useSyncExternalStore } from 'react'
import { SOUNDS, type Sound } from '../lib/sounds'

// الأصوات معمولة بـ ElevenLabs Sound Effects v3، ومقصوصة عشان تطلع مع الكبسة بدون تأخير.
// WAV مش MP3 لأن MP3 بضيف فراغ بأول الملف.
const URLS: Record<Sound, string> = { tap, tab, success, money, remove, error }
const KEY = 'zabayni.sound'
/** إذا الصوت ما قدر يطلع خلال هالمدة، أحسن ما يطلع متأخر. */
const TOO_LATE_MS = 300

const buffers = new Map<Sound, AudioBuffer>()
const listeners = new Set<() => void>()
let ctx: AudioContext | null = null
let loading = false
let on = readPref()

function readPref() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

async function load() {
  if (loading || !('OfflineAudioContext' in window)) return
  loading = true
  // فك الملفات قبل أول كبسة، بدون ما نفتح جهاز الصوت
  const decoder = new OfflineAudioContext(1, 1, 44100)
  await Promise.all(
    SOUNDS.map(async (s) => {
      try {
        const r = await fetch(URLS[s])
        if (r.ok) buffers.set(s, await decoder.decodeAudioData(await r.arrayBuffer()))
      } catch (e) {
        console.warn('صوت ما تحمّل', s, e)
      }
    }),
  )
}

const audio = () => (ctx ??= new AudioContext({ latencyHint: 'interactive' }))

export async function play(sound: Sound) {
  const buffer = buffers.get(sound)
  if (!on || !buffer) return
  try {
    const c = audio()
    if (c.state !== 'running') {
      const asked = performance.now()
      await c.resume()
      if (performance.now() - asked > TOO_LATE_MS) return
    }
    const source = c.createBufferSource()
    source.buffer = buffer
    source.connect(c.destination)
    source.start()
  } catch {
    // الصوت إضافة، وما لازم يعطّل أي إشي
  }
}

const CLICKABLE = 'button, a[href], summary, [role="switch"]'

function onClick(e: MouseEvent) {
  const el = e.target instanceof Element ? e.target.closest(CLICKABLE) : null
  if (!el || el.matches(':disabled')) return
  void play(el.closest('nav') ? 'tab' : 'tap')
}

/** بيشغّل صوت الكبسات بكل التطبيق. بيرجّع دالة إيقاف. */
export function startSounds() {
  // ما بيوقّف الأغاني اللي شغّالة، وبيحترم زر الصامت بالآيفون
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = 'ambient'
  if (on) void load()
  // الآيفون بيعلّق الصوت لما تطلع من التطبيق، فمنفتحه من جديد لما ترجع
  const onHide = () => {
    if (!document.hidden) return
    void ctx?.close().catch(() => {})
    ctx = null
  }
  document.addEventListener('click', onClick, true)
  document.addEventListener('visibilitychange', onHide)
  return () => {
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('visibilitychange', onHide)
  }
}

export async function setSoundOn(next: boolean) {
  on = next
  listeners.forEach((l) => l())
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    // وضع التصفح الخاص: الخيار بيضل لهالمرة بس
  }
  if (!next) return
  try {
    // لازم جوا الكبسة نفسها، قبل أي انتظار، وإلا الآيفون بمنعه
    void audio().resume()
  } catch {
    return
  }
  await load()
  void play('success')
}

export const useSoundOn = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => on,
  )
