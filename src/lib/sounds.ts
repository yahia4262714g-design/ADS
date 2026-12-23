import type { ChangeSet } from '../data/store'
import type { Ad } from './types'
import { adPaid } from './pricing'

export const SOUNDS = ['tap', 'tab', 'success', 'money', 'remove', 'error'] as const
export type Sound = (typeof SOUNDS)[number]

/** الصوت المناسب لتغيير انحفظ. */
export const soundForChange = (c: ChangeSet): Sound =>
  c.deleteClients?.length || c.deleteContacts?.length || c.deleteAds?.length ? 'remove' : 'success'

/** صوت المصاري بس لما يزيد المبلغ المدفوع. */
export const soundForAd = (before: Ad | undefined, after: Ad): Sound =>
  adPaid(after) > (before ? adPaid(before) : 0) ? 'money' : 'success'
