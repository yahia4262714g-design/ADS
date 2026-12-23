import { Component, useEffect, useLayoutEffect, type ReactNode } from 'react'
import { BackupReminder } from './app/BackupReminder'
import { InstallNote, InstallScreen, useInstallGate } from './app/Install'
import { usePersistentStorage } from './app/platform'
import { navigate, savedScroll, usePath } from './app/router'
import { SheetHost } from './app/sheets'
import { startSounds } from './app/sound'
import { TabBar, ToastHost } from './app/Shell'
import { AppProvider, takeQueuedSheet, useApp } from './app/state'
import { UpdateBanner, useAppUpdate } from './app/update'
import { useKeyboardInset } from './app/useKeyboardInset'
import { AdScreen } from './screens/Ads'
import { AppInfo } from './screens/AppInfo'
import { BulkScreen } from './screens/Bulk'
import { ClientScreen } from './screens/Client'
import { AddScreen, EditClientScreen } from './screens/ClientForm'
import { ClientsScreen } from './screens/Clients'
import { MessagesScreen } from './screens/Messages'
import { NumbersScreen } from './screens/Numbers'
import { SettingsScreen } from './screens/Settings'
import { TodayScreen } from './screens/Today'
import { Empty } from './ui/bits'

export function App() {
  return (
    <Boundary>
      <AppProvider fallback={() => <Crash />}>
        <Main />
      </AppProvider>
    </Boundary>
  )
}

const TAB_PATHS = new Set(['/', '/clients', '/numbers', '/settings'])

function Main() {
  const path = usePath()
  const { sheet, openSheet, data } = useApp()
  const hasData = data.clients.length > 0
  const gate = useInstallGate(hasData)
  const persisted = usePersistentStorage(hasData)
  const update = useAppUpdate()
  useKeyboardInset()
  useEffect(startSounds, [])

  useLayoutEffect(() => {
    openSheet(takeQueuedSheet())
    // الرجوع لصفحة رئيسية بيرجّعك لنفس المكان
    scrollTo(0, TAB_PATHS.has(path) ? savedScroll(path) : 0)
  }, [path, openSheet])

  if (gate.show) return <InstallScreen onSkip={gate.skip} />

  const tabs = TAB_PATHS.has(path)
  return (
    <>
      <main key={path} className={`mx-auto max-w-xl animate-page px-5 ${tabs ? 'pb-[calc(var(--tabs)+2rem)]' : ''}`} inert={sheet !== null}>
        {tabs && update.ready && <UpdateBanner onUpdate={update.install} />}
        <Screen path={path} persisted={persisted} />
      </main>
      {tabs && <TabBar path={path} />}
      <ToastHost raised={tabs} />
      <SheetHost />
    </>
  )
}

function Screen({ path, persisted }: { path: string; persisted: boolean | null }) {
  const { view } = useApp()
  const parts = path.split('/').filter(Boolean)
  switch (parts[0]) {
    case 'clients': {
      if (!parts[1]) return <ClientsScreen />
      const v = view(parts[1])
      if (!v) return <NotFound />
      if (!parts[2]) return <ClientScreen v={v} />
      if (parts[2] === 'edit') return <EditClientScreen v={v} />
      if (parts[2] === 'ad' && parts[3]) {
        const ad = v.ads.find((a) => a.id === parts[3])
        return ad || parts[3] === 'new' ? <AdScreen key={path} v={v} ad={ad} /> : <NotFound />
      }
      break
    }
    case 'add':
      return parts[1] === 'bulk' ? <BulkScreen /> : <AddScreen />
    case 'numbers':
      return <NumbersScreen />
    case 'settings':
      return parts[1] === 'messages' ? <MessagesScreen /> : <SettingsScreen appSection={<AppInfo persisted={persisted} />} />
    case undefined:
      return <TodayScreen banner={<><InstallNote /><BackupReminder /></>} />
  }
  return <NotFound />
}

function NotFound() {
  return (
    <div className="pt-[calc(var(--safe-t)+4rem)]">
      <Empty
        title="هاي الصفحة مش موجودة"
        body="ممكن يكون الزبون انحذف."
        action={<button type="button" className="btn-primary" onClick={() => navigate('/', { replace: true })}>ارجع لليوم</button>}
      />
    </div>
  )
}

function Crash() {
  return (
    <main className="mx-auto max-w-xl px-5 pt-[calc(var(--safe-t)+4rem)]">
      <Empty
        title="صار خطأ بفتح التطبيق"
        body="بياناتك محفوظة على الجهاز وما راحت. سكّر التطبيق وافتحه من جديد. إذا إنت بوضع التصفح الخاص، افتحه بشكل عادي."
        action={<button type="button" className="btn-primary" onClick={() => { location.hash = '/'; location.reload() }}>جرّب مرة ثانية</button>}
      />
    </main>
  )
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override componentDidCatch(e: unknown) {
    console.error(e)
  }
  override render() {
    return this.state.failed ? <Crash /> : this.props.children
  }
}

