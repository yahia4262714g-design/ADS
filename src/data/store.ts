import type { Ad, Client, Contact, Dataset, DateStr, Settings } from '../lib/types'

/**
 * مجموعة تغييرات بتنحفظ كلها مع بعض أو ما بينحفظ منها إشي.
 * نفس الشكل بنفع للتراجع، وبعدين للمزامنة السحابية.
 */
export interface ChangeSet {
  putClients?: Client[]
  /** تعديل جزئي على أحدث نسخة محفوظة من الزبون */
  patchClients?: { id: string; patch: Partial<Omit<Client, 'id'>> }[]
  putContacts?: Contact[]
  putAds?: Ad[]
  /** بيحذف كمان كل تواصل وإعلانات الزبون */
  deleteClients?: string[]
  deleteContacts?: string[]
  deleteAds?: string[]
}

export interface RestorePoint {
  id: string
  createdAt: string
  reason: string
  clients: number
  data: Dataset
}

export interface AppMeta {
  /** يوم آخر نسخة احتياطية */
  lastBackup: DateStr | null
}

export interface Snapshot extends Dataset {
  meta: AppMeta
}

export class DuplicateUsernameError extends Error {
  constructor() {
    super('هذا الحساب موجود عندك من قبل')
    this.name = 'DuplicateUsernameError'
  }
}

/**
 * الواجهة الوحيدة اللي بعرفها باقي التطبيق عن التخزين.
 * لإضافة مزامنة سحابية: نسخة ثانية من هذه الواجهة، بدون لمس الشاشات.
 */
export interface DataStore {
  subscribe(onData: (s: Snapshot) => void, onError: (e: unknown) => void): () => void
  /** بينفّذ التغييرات وبيرجّع التغييرات العكسية للتراجع. */
  apply(change: ChangeSet): Promise<ChangeSet>
  saveSettings(patch: Partial<Settings>): Promise<void>
  setMeta(patch: Partial<AppMeta>): Promise<void>
  /** بيستبدل كل البيانات بعملية واحدة، وبيحفظ نقطة استرجاع قبلها بنفس العملية. */
  replaceAll(data: Dataset, reason: string): Promise<void>
  listRestorePoints(): Promise<RestorePoint[]>
}
