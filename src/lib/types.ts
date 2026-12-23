/** تاريخ تقويمي محلي بصيغة YYYY-MM-DD — بدون وقت وبدون منطقة زمنية. */
export type DateStr = string

export const STATUSES = [
  'new',
  'contacted',
  'replied',
  'working_free',
  'free_delivered',
  'paying',
  'refused',
  'postponed',
] as const
export type Status = (typeof STATUSES)[number]

export const STATUS_LABEL: Record<Status, string> = {
  new: 'لسا ما راسلته',
  contacted: 'راسلته',
  replied: 'رد عليّ',
  working_free: 'بشتغل على المجاني',
  free_delivered: 'استلم المجاني',
  paying: 'زبون بدفع',
  refused: 'رفض',
  postponed: 'مؤجل',
}

export const CONTACT_TYPES = ['first', 'followup', 'reply', 'call'] as const
export type ContactType = (typeof CONTACT_TYPES)[number]

export const CONTACT_LABEL: Record<ContactType, string> = {
  first: 'رسالة أولى',
  followup: 'متابعة',
  reply: 'رد منه',
  call: 'مكالمة',
}

/** كل سجل إله معرّف عالمي ووقت آخر تعديل، عشان تقدر تنضاف مزامنة سحابية بعدين. */
interface Base {
  id: string
  /** وقت آخر تعديل ISO — للدمج والمزامنة فقط، مش للعرض. */
  updatedAt: string
}

export interface Client extends Base {
  name: string
  /** اسم مستخدم إنستغرام بحروف صغيرة وبدون @ */
  username: string
  niche: string
  city: string
  phone: string
  notes: string
  status: Status
  nextFollowUp: DateStr | null
  createdDate: DateStr
}

export interface Contact extends Base {
  clientId: string
  date: DateStr
  type: ContactType
  note: string
}

export type AdKind = 'free' | 'paid'
export type AdStatus = 'in_progress' | 'delivered'

export const AD_KIND_LABEL: Record<AdKind, string> = { free: 'مجاني', paid: 'مدفوع' }
export const AD_STATUS_LABEL: Record<AdStatus, string> = {
  in_progress: 'قيد العمل',
  delivered: 'تسلّم',
}

export interface Payment {
  amount: number
  date: DateStr
}

export interface Ad extends Base {
  clientId: string
  title: string
  kind: AdKind
  durationSec: number
  /** السعر محفوظ مع الإعلان نفسه — تغيير سعر الثانية بالإعدادات ما بأثر عليه. */
  price: number
  status: AdStatus
  deliveryDate: DateStr | null
  /** المبلغ المدفوع = مجموعهم، وتاريخ الدفع = آخرهم. */
  payments: Payment[]
  link: string
  createdDate: DateStr
}

export const TEMPLATE_KEYS = ['first', 'noReply', 'afterFree', 'quiet', 'payment'] as const
export type TemplateKey = (typeof TEMPLATE_KEYS)[number]

export const TEMPLATE_LABEL: Record<TemplateKey, string> = {
  first: 'أول رسالة',
  noReply: 'متابعة بدون رد',
  afterFree: 'بعد الإعلان المجاني',
  quiet: 'رجوع زبون هادي',
  payment: 'تذكير بالدفع',
}

export interface Settings {
  ratePerSecond: number
  followUpDays: number
  quietDays: number
  templates: Record<TemplateKey, string>
}

/** كل بيانات التطبيق بلحظة معيّنة. */
export interface Dataset {
  clients: Client[]
  contacts: Contact[]
  ads: Ad[]
  settings: Settings
}
