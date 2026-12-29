// ─── Central API export ───────────────────────────────────────────────────────
// Import everything from one place in your screens:
//
//   import { getProducts, createBill, generateBillNumber } from '../api'

export { getProducts, getProductById } from './products'
export type { Product } from './products'

export { getAllStock, getStockByProductId, decrementStock, setStock } from './stock'
export type { StockItem } from './stock'

export { getBills, getLastBill, getBillByNumber, createBill, generateBillNumber } from './bills'
export type { Bill, BillItem, CreateBillPayload } from './bills'

export { checkHealth } from './health'
export type { HealthResponse } from './health'

export { API_BASE_URL } from './config'
