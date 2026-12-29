import { apiFetch } from './config'

// ─── Stock API ────────────────────────────────────────────────────────────────

export interface StockItem {
  id: string
  name: string
  size: string
  stock: number
}

/**
 * Fetch the full stock list.
 */
export async function getAllStock(): Promise<{ stock: StockItem[]; count: number }> {
  const data = await apiFetch('/api/stock')
  return data.data
}

/**
 * Fetch stock for a single product.
 */
export async function getStockByProductId(productId: string): Promise<StockItem> {
  const data = await apiFetch(`/api/stock/${encodeURIComponent(productId)}`)
  return data.data
}

/**
 * Decrement stock after a sale.
 */
export async function decrementStock(productId: string, quantity: number): Promise<StockItem> {
  const data = await apiFetch('/api/stock/update', {
    method: 'POST',
    body: JSON.stringify({ productId, quantity, operation: 'decrement' }),
  })
  return data.data
}

/**
 * Set stock to an exact value (useful for manual inventory correction).
 */
export async function setStock(productId: string, quantity: number): Promise<StockItem> {
  const data = await apiFetch('/api/stock/update', {
    method: 'POST',
    body: JSON.stringify({ productId, quantity, operation: 'set' }),
  })
  return data.data
}
