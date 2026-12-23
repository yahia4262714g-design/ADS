import { DEFAULT_SETTINGS } from '../src/lib/defaults'
import type { Ad, Client, Contact, Dataset } from '../src/lib/types'

// كل البيانات هون خيالية
let n = 0
const T = '2026-01-01T00:00:00.000Z'
export const client = (p: Partial<Client> = {}): Client => {
  n++
  return {
    id: `c${n}`, updatedAt: T, name: `محل ${n}`, username: `shop_${n}`, niche: '', city: '', phone: '',
    notes: '', status: 'contacted', nextFollowUp: null, createdDate: '2026-01-01', ...p,
  }
}
export const contact = (clientId: string, date: string, p: Partial<Contact> = {}): Contact => ({
  id: `k${++n}`, updatedAt: T, clientId, date, type: 'followup', note: '', ...p,
})
export const ad = (clientId: string, p: Partial<Ad> = {}): Ad => ({
  id: `a${++n}`, updatedAt: T, clientId, title: 'إعلان', kind: 'paid', durationSec: 10, price: 50,
  status: 'delivered', deliveryDate: '2026-03-01', payments: [], link: '', createdDate: '2026-02-20', ...p,
})
export const dataset = (p: Partial<Dataset> = {}): Dataset => ({
  clients: [], contacts: [], ads: [], settings: DEFAULT_SETTINGS, ...p,
})
