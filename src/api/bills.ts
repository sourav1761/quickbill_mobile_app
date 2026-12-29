import { apiFetch } from './config'

// ─── Bills API ────────────────────────────────────────────────────────────────

export interface BillItem {
  productId?: string
  name: string
  size: string
  mrp: number
  sellingPrice: number
  purchasePrice: number
  quantity: number
  total: number
  isCustom: boolean
}

export interface Bill {
  billNumber: string
  customerName: string
  whatsappNumber: string
  items: BillItem[]
  subtotal: number
  discount: number
  total: number
  totalQuantity: number
  createdAt: string
}

export interface CreateBillPayload {
  billNumber?: string
  customerName?: string
  whatsappNumber?: string
  items: BillItem[]
}

/**
 * Fetch recent bills, newest first.
 */
export async function getBills(limit = 50): Promise<{ bills: Bill[]; count: number }> {
  const data = await apiFetch(`/api/bills?limit=${limit}`)
  return data.data // { bills: [...], count: n }
}

/**
 * Fetch the most recently created bill.
 */
export async function getLastBill(): Promise<Bill> {
  const data = await apiFetch('/api/bills/last')
  return data.data
}

/**
 * Fetch a specific bill by its bill number.
 */
export async function getBillByNumber(billNumber: string): Promise<Bill> {
  const data = await apiFetch(`/api/bills/${encodeURIComponent(billNumber)}`)
  return data.data
}

// ─── Bill number generator ────────────────────────────────────────────────────
// Matches the format: INV + YY + MM + DD + 6-digit-ms-suffix
export function generateBillNumber(): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const ms = String(Date.now()).slice(-6)
  return `INV${yy}${mm}${dd}${ms}`
}

/**
 * Create a new bill.
 * The server validates items, recalculates totals and decrements stock atomically.
 */
export async function createBill(payload: CreateBillPayload): Promise<Bill> {
  const data = await apiFetch('/api/bills', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.data
}
