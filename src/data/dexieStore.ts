import Dexie, { liveQuery, type EntityTable, type Table } from 'dexie'
import { DEFAULT_SETTINGS } from '../lib/defaults'
import { newId, nowIso } from '../lib/ids'
import type { Ad, Client, Contact, Dataset, Settings } from '../lib/types'
import {
  DuplicateUsernameError,
  type AppMeta,
  type ChangeSet,
  type DataStore,
  type RestorePoint,
  type Snapshot,
} from './store'

const KEEP_RESTORE_POINTS = 3

class ZabayniDB extends Dexie {
  clients!: EntityTable<Client, 'id'>
  contacts!: EntityTable<Contact, 'id'>
  ads!: EntityTable<Ad, 'id'>
  kv!: Table<{ key: string; value: unknown }, string>
  restorePoints!: EntityTable<RestorePoint, 'id'>

  constructor(name: string) {
    super(name)
    // ممنوع تعديل نسخة منشورة: أي تغيير بالشكل بينضاف كنسخة جديدة مع upgrade
    this.version(1).stores({
      clients: 'id, &username',
      contacts: 'id, clientId',
      ads: 'id, clientId',
      kv: 'key',
      restorePoints: 'id, createdAt',
    })
  }
}

export const mergeSettings = (s: Partial<Settings> | undefined): Settings => ({
  ...DEFAULT_SETTINGS,
  ...s,
  templates: { ...DEFAULT_SETTINGS.templates, ...s?.templates },
})

export class DexieStore implements DataStore {
  private db: ZabayniDB

  constructor(name = 'zabayni') {
    this.db = new ZabayniDB(name)
  }

  private async read(): Promise<Snapshot> {
    const [clients, contacts, ads, settings, meta] = await Promise.all([
      this.db.clients.toArray(),
      this.db.contacts.toArray(),
      this.db.ads.toArray(),
      this.db.kv.get('settings'),
      this.db.kv.get('meta'),
    ])
    return {
      clients,
      contacts,
      ads,
      settings: mergeSettings(settings?.value as Partial<Settings> | undefined),
      meta: { lastBackup: null, ...(meta?.value as Partial<AppMeta> | undefined) },
    }
  }

  subscribe(onData: (s: Snapshot) => void, onError: (e: unknown) => void) {
    const sub = liveQuery(() => this.read()).subscribe({ next: onData, error: onError })
    return () => sub.unsubscribe()
  }

  async apply(change: ChangeSet): Promise<ChangeSet> {
    const { clients, contacts, ads } = this.db
    try {
      return await this.db.transaction('rw', clients, contacts, ads, async () => {
        const inv: Required<Omit<ChangeSet, 'patchClients'>> = {
          putClients: [], putContacts: [], putAds: [],
          deleteClients: [], deleteContacts: [], deleteAds: [],
        }
        const updatedAt = nowIso()

        for (const id of change.deleteClients ?? []) {
          const c = await clients.get(id)
          if (!c) continue
          inv.putClients.push(c)
          inv.putContacts.push(...(await contacts.where('clientId').equals(id).toArray()))
          inv.putAds.push(...(await ads.where('clientId').equals(id).toArray()))
          await contacts.where('clientId').equals(id).delete()
          await ads.where('clientId').equals(id).delete()
          await clients.delete(id)
        }
        for (const id of change.deleteContacts ?? []) {
          const x = await contacts.get(id)
          if (x) inv.putContacts.push(x)
          await contacts.delete(id)
        }
        for (const id of change.deleteAds ?? []) {
          const x = await ads.get(id)
          if (x) inv.putAds.push(x)
          await ads.delete(id)
        }
        for (const c of change.putClients ?? []) {
          const old = await clients.get(c.id)
          if (old) inv.putClients.push(old)
          else inv.deleteClients.push(c.id)
          await clients.put({ ...c, updatedAt })
        }
        for (const { id, patch } of change.patchClients ?? []) {
          const old = await clients.get(id)
          if (!old) continue
          if (!inv.putClients.some((c) => c.id === id)) inv.putClients.push(old)
          await clients.put({ ...old, ...patch, id, updatedAt })
        }
        for (const x of change.putContacts ?? []) {
          const old = await contacts.get(x.id)
          if (old) inv.putContacts.push(old)
          else inv.deleteContacts.push(x.id)
          await contacts.put({ ...x, updatedAt })
        }
        for (const x of change.putAds ?? []) {
          const old = await ads.get(x.id)
          if (old) inv.putAds.push(old)
          else inv.deleteAds.push(x.id)
          await ads.put({ ...x, updatedAt })
        }
        return inv
      })
    } catch (e) {
      if (e instanceof Dexie.DexieError && e.name === 'ConstraintError') throw new DuplicateUsernameError()
      throw e
    }
  }

  async saveSettings(patch: Partial<Settings>) {
    await this.db.transaction('rw', this.db.kv, async () => {
      const cur = mergeSettings((await this.db.kv.get('settings'))?.value as Partial<Settings> | undefined)
      await this.db.kv.put({ key: 'settings', value: { ...cur, ...patch } })
    })
  }

  async setMeta(patch: Partial<AppMeta>) {
    await this.db.transaction('rw', this.db.kv, async () => {
      const cur = (await this.db.kv.get('meta'))?.value as Partial<AppMeta> | undefined
      await this.db.kv.put({ key: 'meta', value: { ...cur, ...patch } })
    })
  }

  async replaceAll(data: Dataset, reason: string) {
    const { clients, contacts, ads, kv, restorePoints } = this.db
    await this.db.transaction('rw', [clients, contacts, ads, kv, restorePoints], async () => {
      const { meta: _meta, ...current } = await this.read()
      if (current.clients.length > 0) {
        await restorePoints.add({
          id: newId(),
          createdAt: nowIso(),
          reason,
          clients: current.clients.length,
          data: current,
        })
        const extra = await restorePoints.orderBy('createdAt').reverse().offset(KEEP_RESTORE_POINTS).primaryKeys()
        await restorePoints.bulkDelete(extra)
      }
      await Promise.all([clients.clear(), contacts.clear(), ads.clear()])
      await clients.bulkAdd(data.clients)
      await contacts.bulkAdd(data.contacts)
      await ads.bulkAdd(data.ads)
      await kv.put({ key: 'settings', value: data.settings })
    })
  }

  listRestorePoints() {
    return this.db.restorePoints.orderBy('createdAt').reverse().toArray()
  }

  close() {
    this.db.close()
  }
}
