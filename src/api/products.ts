import { apiFetch } from './config'

// ─── Products API ─────────────────────────────────────────────────────────────
//
// Product shape returned by the API:
// {
//   id: string
//   name: string
//   size: string
//   mrp: number
//   sellingPrice: number
//   purchasePrice: number
//   stock: number
//   category?: string
// }

export interface Product {
  id: string
  name: string
  size: string
  mrp: number
  sellingPrice: number
  purchasePrice: number
  stock: number
  category?: string
  qrCode?: string
}

/**
 * Fetch all products.
 * Pass a search string to filter by name (server-side).
 */
export async function getProducts(search = ''): Promise<{ products: Product[]; count: number }> {
  const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''
  const data = await apiFetch(`/api/products${query}`)
  return data.data // { products: [...], count: n }
}

/**
 * Fetch a single product by its id.
 */
export async function getProductById(id: string): Promise<Product> {
  const data = await apiFetch(`/api/products/${encodeURIComponent(id)}`)
  return data.data
}
