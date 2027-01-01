/**
 * NewBillScreen.tsx
 *
 * Full billing screen for QuickBill.
 * UI  : New app design — white cards, #007AFF primary, #F2F2F7 background, iOS aesthetic.
 * Logic: Complete port of the old billing app's features.
 *
 * Printer stack: react-native-receipt-printer + react-native-bluetooth-classic
 * Scanner stack: react-native-data-scanner
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  AppState,
} from 'react-native'

import AsyncStorage from '@react-native-async-storage/async-storage'
import { SafeAreaView } from 'react-native-safe-area-context'
import Toast from 'react-native-toast-message'
import Ionicons from 'react-native-vector-icons/Ionicons'

// ── New app's printer library ──────────────────────────────────────────────────
import {
  ensureReady,
  getBondedDevices,
  startScan,
  stopScan,
  connect as btConnect,
  disconnect as btDisconnect,
  isConnected as btIsConnected,
  getConnectedDevice,
  print as btPrint,
  ReceiptBuilder,
  type BluetoothDevice,
} from 'react-native-receipt-printer'

// ── New app's QR scanner (imperative, presents native system scanner UI) ───────
// DataScanner.scanBarcode() opens the system camera scanner and resolves with
// { value, format } when a code is scanned.
import { DataScanner } from 'react-native-data-scanner'

// ── New app's API layer ────────────────────────────────────────────────────────
import { getProducts, getProductById, generateBillNumber } from '../api'
import type { Product, BillItem } from '../api'
import { enqueueBill, flushBillQueue, getPendingCount } from '../services/billQueue'
import { loadShopSettings } from './SettingsScreen'
import type { ShopSettings } from './SettingsScreen'
import { loadDesigns, saveDesigns, loadActiveDesignId, saveActiveDesignId } from '../services/billDesigns'
import type { BillDesign } from '../services/billDesigns'

// ─── Constants ────────────────────────────────────────────────────────────────

const STORAGE_KEYS = {
  PRODUCTS: 'billing_products_cache',
  PRODUCTS_UPDATED_AT: 'billing_products_updated_at',
  LAST_BILL: 'billing_last_bill',
  CART_ITEMS: 'billing_cart_items',
  SAVED_PRINTER: 'billing_saved_printer', // { address, name }
}

const AUTO_PRINTER_ADDRESS = '10:23:81:B5:F8:DD'
const AUTO_PRINTER_NAME = 'printer001'

const ITEM_SUGGESTIONS = [
  'Clutcher', 'Rubber band', 'Hair pin', 'Deo', 'Perfume', 'Lip balm',
  'Shampoo', 'Soap', 'Body lotion', 'Face cream', 'Powder', 'Makeup kit',
  'Eyeliner', 'Mascara', 'Compact powder', 'Glycerine', 'Rose water',
  'Nail paint remover', 'Baby diaper', 'Face mask', 'Face pack', 'Scrub',
  'Face wash', 'D tan pack', 'Bangles', 'Earrings', 'Mangalsutra', 'Watch',
  'Saree pin', 'Chain', 'Hair colour', 'Lipstick', 'Purse', 'Ring', 'Cap',
  'Kajal', 'Makeup brush', 'Pad', 'Necklace', 'Bracelet', 'Belt', 'Wallet',
  'Rumal', 'Socks', 'Goggles', 'Lux sando', 'Lux un.PL', 'Lux un.PR',
  'Lux bn.', 'Pooja R. Set', 'Pooja R. Bra', 'Pooja R. Panty',
]

// ─── Types ────────────────────────────────────────────────────────────────────

interface CartItem {
  id: string
  productId: string
  name: string
  size: string
  mrp: number
  rcp: number          // selling price
  purchasePrice: number
  qty: number
  isCustom: boolean
  qrCode?: string
  discountPercent?: number
}

interface CustomItemForm {
  name: string
  mrp: string
  rcp: string
  discount: string
  qty: string
}

interface BillPayload {
  billNumber: string
  customerName: string
  whatsappNumber: string
  items: BillItem[]
  subtotal: number
  discount: number
  total: number
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function NewBillScreen() {

  // Product data
  const [products, setProducts] = useState<Product[]>([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([])

  // Cart
  const [items, setItems] = useState<CartItem[]>([])

  // Manual code entry
  const [scanCode, setScanCode] = useState('')

  // Scanner
  const [scannerActive, setScannerActive] = useState(false)

  // Custom item form
  const [showCustomItemForm, setShowCustomItemForm] = useState(false)
  const [customItem, setCustomItem] = useState<CustomItemForm>({
    name: '', mrp: '', rcp: '', discount: '30', qty: '1',
  })
  const [nameSuggestions, setNameSuggestions] = useState<string[]>([])
  // Custom item editing
  const [editingCustomIndex, setEditingCustomIndex] = useState<number | null>(null)
  const [editCustomItem, setEditCustomItem] = useState<CustomItemForm>({
    name: '', mrp: '', rcp: '', discount: '30', qty: '1',
  })
  const [editCustomVisible, setEditCustomVisible] = useState(false)

  // WhatsApp
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [recoveryPhone, setRecoveryPhone] = useState('')

  // Bill / backend state
  const [lastSavedBill, setLastSavedBill] = useState<BillPayload | null>(null)
  const [backendOk, setBackendOk] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)

  // Printer UI state
  const [printerModalVisible, setPrinterModalVisible] = useState(false)
  const [pairedDevices, setPairedDevices] = useState<BluetoothDevice[]>([])
  const [scanningDevices, setScanningDevices] = useState(false)
  const [connectedPrinterName, setConnectedPrinterName] = useState<string | null>(null)
  const [connectingAddress, setConnectingAddress] = useState<string | null>(null)
  const connectedAddressRef = useRef<string | null>(null)
  const [printing, setPrinting] = useState(false)
  const printLockRef = useRef(false)

  // BT warning
  const [btWarningVisible, setBtWarningVisible] = useState(false)
  const [btWarnDismissed, setBtWarnDismissed] = useState(false)

  // Bill designs — 3 saved designs + which one is active
  const [designs, setDesigns] = useState<BillDesign[]>([])
  const [activeDesignId, setActiveDesignId] = useState<string>('design_1')
  const [designModalVisible, setDesignModalVisible] = useState(false)
  const [editingDesign, setEditingDesign] = useState<BillDesign | null>(null)

  // Derived: the currently selected design's settings
  const shopSettings: ShopSettings | null =
    designs.find(d => d.id === activeDesignId)?.settings ?? designs[0]?.settings ?? null

  // ─── Computed totals ────────────────────────────────────────────────────────

  const grandTotals = useMemo(() => {
    let mrpTotal = 0
    let rcpTotal = 0
    let totalQty = 0
    items.forEach(item => {
      mrpTotal += Number(item.mrp) * Number(item.qty)
      rcpTotal += Number(item.rcp) * Number(item.qty)
      totalQty += Number(item.qty)
    })
    return {
      mrpTotal,
      rcpTotal,
      discountAmount: mrpTotal - rcpTotal,
      finalPayable: rcpTotal,
      totalQty,
    }
  }, [items])

  // ─── Product search filter ──────────────────────────────────────────────────

  useEffect(() => {
    if (!searchTerm.trim()) { setFilteredProducts([]); return }
    const q = searchTerm.toLowerCase().trim()
    const filtered = products.filter(p => {
      const name = (p.name || '').toLowerCase()
      const size = (p.size || '').toLowerCase()
      const qr = (p.qrCode || '').toLowerCase()
      const id = (p.id || '').toLowerCase()
      return name.includes(q) || size.includes(q) || qr.includes(q) || id.includes(q)
    }).slice(0, 20)
    setFilteredProducts(filtered)
  }, [searchTerm, products])

  // ─── Persist / restore cart ─────────────────────────────────────────────────

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.CART_ITEMS, JSON.stringify(items)).catch(() => {})
  }, [items])

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEYS.CART_ITEMS).then(saved => {
      if (saved) { try { setItems(JSON.parse(saved)) } catch (_) {} }
    }).catch(() => {})
  }, [])

  // ─── On mount ──────────────────────────────────────────────────────────────

  useEffect(() => {
    loadProductsFast()
    loadLastBill()
    autoConnectPrinter()
    // Load all 3 designs + active design id
    Promise.all([loadDesigns(), loadActiveDesignId()]).then(([d, id]) => {
      setDesigns(d)
      setActiveDesignId(id)
    })
    flushBillQueue()
      .then(async () => { setBackendOk(true); setPendingCount(await getPendingCount()) })
      .catch(() => {})

    // Auto-retry every 60 seconds while app is open — catches server coming back online
    const retryInterval = setInterval(() => {
      flushBillQueue()
        .then(async () => { setBackendOk(true); await refreshPendingCount() })
        .catch(() => {})
    }, 60_000)

    // Auto-reconnect printer every 30 seconds if disconnected
    const printerInterval = setInterval(() => {
      if (!btIsConnected()) {
        autoConnectPrinter(true) // silent = true, no toast on background reconnect
      }
    }, 30_000)

    // When user comes back to app (from background) — try reconnect immediately
    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active' && !btIsConnected()) {
        autoConnectPrinter(true)
      }
    })

    return () => {
      clearInterval(retryInterval)
      clearInterval(printerInterval)
      appStateSub.remove()
    }
  }, [])

  // BT warning: show 2.5 s after mount if not connected and not dismissed
  useEffect(() => {
    if (btWarnDismissed) return
    const t = setTimeout(() => {
      if (!connectedAddressRef.current) setBtWarningVisible(true)
    }, 2500)
    return () => clearTimeout(t)
  }, [btWarnDismissed])

  // ─── Refresh pending count ──────────────────────────────────────────────────

  const refreshPendingCount = async () => setPendingCount(await getPendingCount())

  // ─── Auto-connect printer ──────────────────────────────────────────────────
  // On first connect: saves printer address+name to AsyncStorage permanently.
  // On every reconnect attempt: reads saved printer and tries silently.

  const autoConnectPrinter = async (silent = false) => {
    try {
      const ready = await ensureReady()
      if (!ready.ready) return

      // Read saved printer from storage, fall back to hardcoded default
      let address = AUTO_PRINTER_ADDRESS
      let name = AUTO_PRINTER_NAME
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEYS.SAVED_PRINTER)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (parsed?.address) { address = parsed.address; name = parsed.name || address }
        }
      } catch {}

      // Check if printer is in range by scanning bonded devices
      const bonded = await getBondedDevices()
      const inRange = bonded.some(d => d.address === address)
      if (!inRange) return // printer not nearby — do nothing

      await btConnect(address)
      connectedAddressRef.current = address
      setConnectedPrinterName(name)
      setBtWarnDismissed(false)
      if (!silent) {
        Toast.show({ type: 'success', text1: '🖨️ Printer connected', text2: name })
      }
    } catch {
      connectedAddressRef.current = null
      setConnectedPrinterName(null)
    }
  }

  // ─── Load products ─────────────────────────────────────────────────────────

  const loadProductsFast = async () => {
    setLoadingProducts(true)
    try {
      const cached = await AsyncStorage.getItem(STORAGE_KEYS.PRODUCTS)
      if (cached) setProducts(JSON.parse(cached))
      const { products: fresh } = await getProducts()
      setProducts(fresh)
      await AsyncStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(fresh))
      await AsyncStorage.setItem(STORAGE_KEYS.PRODUCTS_UPDATED_AT, new Date().toISOString())
      Toast.show({ type: 'success', text1: '✅ Products synced', text2: `${fresh.length} products ready` })
    } catch {
      const cached = await AsyncStorage.getItem(STORAGE_KEYS.PRODUCTS)
      if (cached) {
        setProducts(JSON.parse(cached))
        Toast.show({ type: 'info', text1: 'Using cached products', text2: 'Backend offline' })
      } else {
        Toast.show({ type: 'error', text1: 'Failed to load products' })
      }
    } finally {
      setLoadingProducts(false)
    }
  }

  // ─── Last bill persistence ─────────────────────────────────────────────────

  const loadLastBill = async () => {
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEYS.LAST_BILL)
      if (saved) setLastSavedBill(JSON.parse(saved))
    } catch {}
  }

  const saveLastBill = async (bill: BillPayload) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.LAST_BILL, JSON.stringify(bill))
      setLastSavedBill(bill)
    } catch {}
  }

  // ─── Find product locally ──────────────────────────────────────────────────

  const findProductLocally = (code: string): Product | undefined => {
    const c = (code || '').trim()
    return products.find(p =>
      p.id === c ||
      (p.qrCode ?? '') === c ||
      p.id.toLowerCase() === c.toLowerCase() ||
      (p.qrCode ?? '').toLowerCase() === c.toLowerCase(),
    )
  }

  // ─── Add product to cart ───────────────────────────────────────────────────

  const addProductToCart = useCallback((product: Product) => {
    setItems(prev => {
      const idx = prev.findIndex(item => item.id === product.id)
      if (idx >= 0) {
        const updated = [...prev]
        updated[idx] = { ...updated[idx], qty: updated[idx].qty + 1 }
        Toast.show({ type: 'success', text1: 'Quantity increased', text2: product.name })
        return updated
      }
      const newItem: CartItem = {
        id: product.id,
        productId: product.id,
        name: product.name,
        size: product.size || '-',
        mrp: Number(product.mrp || 0),
        rcp: Number(product.sellingPrice || 0),
        purchasePrice: Number(product.purchasePrice || 0),
        qty: 1,
        isCustom: false,
        qrCode: product.qrCode ?? '',
      }
      Toast.show({ type: 'success', text1: 'Added to bill', text2: product.name })
      return [...prev, newItem]
    })
  }, [])

  // ─── Scan / code lookup ────────────────────────────────────────────────────

  const handleScanOrCode = async (rawCode: string) => {
    if (!rawCode) return
    let code = rawCode.trim()
    // If QR value is JSON extract the product id
    try {
      const parsed = JSON.parse(code)
      if (parsed?.id) code = parsed.id
      else if (parsed?.productId) code = parsed.productId
    } catch (_) {}

    // 1) Local cache first (fast path)
    const local = findProductLocally(code)
    if (local) { addProductToCart(local); setScanCode(''); return }

    // 2) Backend fallback
    try {
      const product = await getProductById(code)
      if (product) { addProductToCart(product); setScanCode('') }
      else Toast.show({ type: 'error', text1: 'Product not found' })
    } catch {
      Toast.show({ type: 'error', text1: 'Product not found', text2: 'Check QR / code' })
    }
  }

  const handleManualAdd = async () => {
    if (!scanCode.trim()) { Toast.show({ type: 'error', text1: 'Enter product code' }); return }
    await handleScanOrCode(scanCode)
  }

  const handleSearchAdd = (product: Product) => {
    addProductToCart(product)
    setSearchTerm('')
    setFilteredProducts([])
    Keyboard.dismiss()
  }

  // ─── Custom item ───────────────────────────────────────────────────────────

  const handleAddCustomItem = () => {
    if (!customItem.name.trim() || !customItem.mrp || Number(customItem.mrp) <= 0) {
      Toast.show({ type: 'error', text1: 'Enter valid custom item' }); return
    }
    const mrp = parseFloat(customItem.mrp)
    const qty = parseInt(customItem.qty || '1', 10)
    let rcp: number, discountPercent: number
    if (customItem.rcp && parseFloat(customItem.rcp) > 0) {
      rcp = parseFloat(customItem.rcp)
      discountPercent = Math.round(((mrp - rcp) / mrp) * 100)
    } else {
      discountPercent = parseFloat(customItem.discount || '30')
      rcp = mrp - (mrp * discountPercent) / 100
    }
    const newItem: CartItem = {
      id: `custom-${Date.now()}`,
      productId: 'manual',
      name: customItem.name.trim(),
      size: '-',
      mrp,
      rcp,
      purchasePrice: 0,
      qty,
      isCustom: true,
      discountPercent,
    }
    setItems(prev => [...prev, newItem])
    setCustomItem({ name: '', mrp: '', rcp: '', discount: '30', qty: '1' })
    setNameSuggestions([])
    Toast.show({ type: 'success', text1: 'Custom item added', text2: newItem.name })
  }

  // ─── Cart operations ───────────────────────────────────────────────────────

  const updateQuantity = (index: number, newQty: number) => {
    if (newQty < 1) { removeItem(index); return }
    setItems(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], qty: newQty }
      return updated
    })
  }

  const removeItem = (index: number) => {
    const name = items[index]?.name ?? 'Item'
    setItems(prev => prev.filter((_, i) => i !== index))
    Toast.show({ type: 'success', text1: 'Removed', text2: name })
  }

  // ─── Custom item editing ───────────────────────────────────────────────────

  const openEditCustomItem = (index: number) => {
    const item = items[index]
    if (!item || !item.isCustom) return
    setEditingCustomIndex(index)
    setEditCustomItem({
      name: item.name,
      mrp: String(item.mrp),
      rcp: String(item.rcp),
      discount: item.discountPercent ? String(item.discountPercent) : '30',
      qty: String(item.qty),
    })
    setEditCustomVisible(true)
  }

  const handleSaveEditCustomItem = () => {
    if (editingCustomIndex === null) return
    if (!editCustomItem.name.trim() || !editCustomItem.mrp || Number(editCustomItem.mrp) <= 0) {
      Toast.show({ type: 'error', text1: 'Enter valid custom item' }); return
    }
    const mrp = parseFloat(editCustomItem.mrp)
    const qty = parseInt(editCustomItem.qty || '1', 10)
    let rcp: number, discountPercent: number
    if (editCustomItem.rcp && parseFloat(editCustomItem.rcp) > 0) {
      rcp = parseFloat(editCustomItem.rcp)
      discountPercent = Math.round(((mrp - rcp) / mrp) * 100)
    } else {
      discountPercent = parseFloat(editCustomItem.discount || '30')
      rcp = mrp - (mrp * discountPercent) / 100
    }
    setItems(prev => {
      const updated = [...prev]
      updated[editingCustomIndex] = {
        ...updated[editingCustomIndex],
        name: editCustomItem.name.trim(),
        mrp,
        rcp,
        qty,
        discountPercent,
      }
      return updated
    })
    setEditCustomVisible(false)
    setEditingCustomIndex(null)
    Toast.show({ type: 'success', text1: 'Custom item updated' })
  }

  const clearCart = () => {    if (items.length === 0) return
    Alert.alert('Clear Cart', 'Remove all items?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => setItems([]) },
    ])
  }

  // ─── Build bill payload ────────────────────────────────────────────────────

  const buildBillPayload = (): BillPayload => {
    const formattedItems: BillItem[] = items.map(item => {
      const payload: BillItem = {
        name: item.name || '',
        size: item.size || '',
        mrp: Number(item.mrp) || 0,
        sellingPrice: Number(item.rcp) || 0,
        purchasePrice: Number(item.purchasePrice) || 0,
        quantity: Number(item.qty) || 1,
        total: (Number(item.rcp) || 0) * (Number(item.qty) || 1),
        isCustom: item.isCustom || false,
      }
      if (
        item.productId &&
        item.productId !== 'manual' &&
        item.productId !== 'undefined' &&
        item.productId !== 'null'
      ) {
        payload.productId = item.productId
      }
      return payload
    })
    return {
      billNumber: generateBillNumber(),
      customerName: '',
      whatsappNumber: '',
      items: formattedItems,
      subtotal: Number(grandTotals.mrpTotal) || 0,
      discount: Number(grandTotals.discountAmount) || 0,
      total: Number(grandTotals.finalPayable) || 0,
    }
  }

  const saveBillToBackend = async (payload: BillPayload) => {
    await enqueueBill(payload)
    await refreshPendingCount()
    flushBillQueue()
      .then(async () => { setBackendOk(true); await refreshPendingCount() })
      .catch(() => {})
  }

  const resetBillingPage = () => {
    setItems([])
    AsyncStorage.removeItem(STORAGE_KEYS.CART_ITEMS).catch(() => {})
    setWhatsappNumber('')
    setScanCode('')
    setSearchTerm('')
    setFilteredProducts([])
    setShowCustomItemForm(false)
    setCustomItem({ name: '', mrp: '', rcp: '', discount: '30', qty: '1' })
    setNameSuggestions([])
    // lastSavedBill kept — used by Reprint
  }

  // ─── Design helpers ────────────────────────────────────────────────────────

  const selectDesign = async (id: string) => {
    setActiveDesignId(id)
    await saveActiveDesignId(id)
  }

  const openEditDesign = (design: BillDesign) => {
    setEditingDesign({ ...design, settings: { ...design.settings } })
    setDesignModalVisible(true)
  }

  const saveEditDesign = async () => {
    if (!editingDesign) return
    const updated = designs.map(d => d.id === editingDesign.id ? editingDesign : d)
    setDesigns(updated)
    await saveDesigns(updated)
    // If we edited the active design, it's already reflected via derived shopSettings
    setDesignModalVisible(false)
    Toast.show({ type: 'success', text1: `✅ "${editingDesign.label}" saved`, text2: 'Bill will now use this design' })
  }

  const updateEditingDesign = (key: keyof ShopSettings, value: string | boolean) => {
    if (!editingDesign) return
    setEditingDesign(prev => prev ? { ...prev, settings: { ...prev.settings, [key]: value } } : prev)
  }

  // ─── WhatsApp message builder ──────────────────────────────────────────────

  const buildWhatsAppMessage = (payload: BillPayload): string => {
    // Always re-read latest settings so changes from Settings screen are reflected
    const s = shopSettings
    const W = 32
    const centre = (str: string) => {
      const t = str.substring(0, W)
      const pad = Math.max(0, Math.floor((W - t.length) / 2))
      return ' '.repeat(pad) + t
    }
    const lr = (left: string, right: string) => {
      const gap = W - left.length - right.length
      return left + ' '.repeat(Math.max(1, gap)) + right
    }
    const buildItemRow = (name: string, mrp: string, qty: string, rcp: string): string => {
      if (s?.showMrp !== false) {
        const n = name.length > 13 ? name.substring(0, 12) + '.' : name.padEnd(13)
        return n + ' ' + mrp.padStart(5) + ' ' + qty.padStart(3) + ' ' + rcp.padStart(7)
      } else {
        const n = name.length > 18 ? name.substring(0, 17) + '.' : name.padEnd(18)
        return n + ' ' + qty.padStart(3) + ' ' + rcp.padStart(8)
      }
    }
    const sep  = '-'.repeat(W)
    const sep2 = '='.repeat(W)
    const now  = new Date()
    const date = now.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    const billItems  = payload.items || []
    const totalItems = billItems.reduce((acc, i) => acc + Number(i.quantity || 1), 0)
    const itemLines  = billItems.map(i => {
      const qty = Number(i.quantity || 1)
      return buildItemRow(
        i.name || '',
        (Number(i.mrp || 0) * qty).toFixed(0),
        String(qty),
        (Number(i.sellingPrice || 0) * qty).toFixed(0),
      )
    }).join('\n')

    const shopName    = s?.shopName    || 'RAJSHREE COLLECTION'
    const shopSubName = s?.shopSubName || 'JAY SHREE SETHJI'
    const shopAddress = s?.shopAddress || 'Main Road Rangwasa'
    const shopPhone   = s?.shopPhone   || '9926595595'
    const shopPhone2  = s?.shopPhone2  || ''
    const footer1     = s?.footerLine1 || "Kids Wear | Women's Wear | Men's Wear"
    const footer2     = s?.footerLine2 || 'Imitation Jewellery | Perfumes | Sarees'
    const footer3     = s?.footerLine3 || 'A Complete Family Store'
    const showDiscount = s?.showDiscount !== false
    const rcpLabel     = s?.rcpLabel || 'RCP'

    const rows: (string | null)[] = [
      sep2,
      shopSubName ? centre(shopSubName) : null,
      centre(shopName),
      shopAddress ? centre(shopAddress) : null,
      (shopPhone && shopPhone2)
        ? centre(shopPhone + '  |  ' + shopPhone2)
        : shopPhone ? centre('Ph: ' + shopPhone) : null,
      sep2,
      lr('Bill No:', payload.billNumber),
      lr('Date:', date),
      lr('Time:', time),
      lr('Items:', String(totalItems)),
      sep,
      buildItemRow('ITEM', 'MRP', 'QTY', rcpLabel),
      sep,
      itemLines,
      sep,
      lr('Total MRP:', '₹' + Number(payload.subtotal || 0).toFixed(0)),
      showDiscount && Number(payload.discount) > 0
        ? lr('Discount:', '-₹' + Number(payload.discount || 0).toFixed(0))
        : null,
      sep2,
      lr('PAYABLE:', '₹' + Number(payload.total || 0).toFixed(0)),
      sep2,
      centre('THANK YOU! Visit Again'),
      sep,
      footer1 ? centre(footer1) : null,
      footer2 ? centre(footer2) : null,
      footer3 ? centre(footer3) : null,
      sep2,
    ]
    return '```\n' + rows.filter(Boolean).join('\n') + '\n```'
  }

  const openWhatsApp = (phone: string, payload: BillPayload) => {
    const url = `https://wa.me/91${phone}?text=${encodeURIComponent(buildWhatsAppMessage(payload))}`
    Linking.openURL(url).catch(() => Toast.show({ type: 'error', text1: 'Could not open WhatsApp' }))
  }

  // ─── Print via react-native-receipt-printer ────────────────────────────────
  // Uses ReceiptBuilder (fluent API) + print() from the new library.
  // The printed bill layout exactly matches the old app's ESC/POS output.

  const doPrint = async (bill: BillPayload) => {
    try {
      // Ensure BT is on + permissions granted
      const ready = await ensureReady()
      if (!ready.ready) {
        throw new Error(
          ready.reason === 'bluetooth_disabled' ? 'Bluetooth is OFF.' :
          ready.reason === 'permission_denied' ? 'Bluetooth permission denied.' :
          ready.reason === 'permission_blocked' ? 'Bluetooth permission blocked. Enable in Settings.' :
          'Bluetooth not available.',
        )
      }

      // Re-connect if needed
      if (!btIsConnected()) {
        const address = connectedAddressRef.current
        if (!address) throw new Error('No printer selected.')
        await btConnect(address)
      }

      const now = new Date()
      const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
      const billItems = bill.items || []
      const billNo = bill.billNumber || 'N/A'
      const totalQty = billItems.reduce((s, i) => s + Number(i.quantity || 1), 0)

      // Column widths for 80mm / 48-char line: ITEM(20) MRP(5) QTY(9) PRICE(14) = 48
      const ITEM_W = 20, MRP_W = 5, QTY_W = 9, PRICE_W = 14
      const fmtRow = (item: string, mrp: string, qty: string, price: string) => {
        const name = item.length > ITEM_W ? item.substring(0, ITEM_W - 2) + '..' : item
        const qtyCentered = ' '.repeat(Math.max(0, QTY_W - qty.length)) + qty
        return name.padEnd(ITEM_W) + mrp.padStart(MRP_W) + qtyCentered + price.padStart(PRICE_W)
      }

      const builder = new ReceiptBuilder({ paperWidth: 80 })

      // ── HEADER — from ShopSettings ──
      const s = shopSettings
      const shopName    = s?.shopName    || 'RAJSHREE COLLECTION'
      const shopSubName = s?.shopSubName || 'JAY SHREE SETHJI'
      const shopAddress = s?.shopAddress || 'Main Road Rangwasa'
      const shopPhone   = s?.shopPhone   || '9926595595'
      const shopPhone2  = s?.shopPhone2  || ''
      const footer1     = s?.footerLine1 || "Kids Wear | Women's Wear | Men's Wear"
      const footer2     = s?.footerLine2 || 'Imitation Jewellery | Perfumes | Sarees'
      const footer3     = s?.footerLine3 || 'A Complete Family Store'
      const showMrp      = s?.showMrp !== false
      const showDiscount = s?.showDiscount !== false
      const rcpLabel     = s?.rcpLabel || 'RCP'

      if (shopSubName) builder.text(shopSubName, { align: 'center', bold: true })
      builder
        .text(shopName, { align: 'center', size: 'large', bold: true })
        .text(shopAddress, { align: 'center' })
      if (shopPhone && shopPhone2) {
        // Both numbers on one line: "9926595595  |  9876543210"
        builder.text(shopPhone + '  |  ' + shopPhone2, { align: 'center' })
      } else if (shopPhone) {
        builder.text('Phone: ' + shopPhone, { align: 'center' })
      }
      builder.divider()

      // ── BILL INFO ──
      // 80mm = 48 chars per line; left col 24, right col 24
      builder
        .text(('Bill No: ' + billNo).padEnd(24) + ('Time: ' + timeStr).padStart(24))
        .text(('Date: ' + dateStr).padEnd(24) + ('Items: ' + totalQty).padStart(24))
        .divider()

      // ── COLUMN HEADERS ──
      builder
        .text(fmtRow('ITEM', showMrp ? 'MRP' : '', 'QTY', rcpLabel), { bold: true })
        .divider()

      // ── ITEMS ──
      for (const item of billItems) {
        const qty = Number(item.quantity || 1)
        const mrp = showMrp ? (Number(item.mrp || 0) * qty).toFixed(0) : ''
        const price = (Number(item.sellingPrice || 0) * qty).toFixed(0)
        builder.text(fmtRow(item.name || '', mrp, String(qty), price))
        builder.text('--')
      }

      // ── TOTALS ──
      builder
        .divider({ char: '=' })
        .text('Total MRP:'.padEnd(36) + Number(bill.subtotal || 0).toFixed(2).padStart(12))
      if (showDiscount) {
        builder.text('Discount:'.padEnd(36) + Number(bill.discount || 0).toFixed(2).padStart(12))
      }
      builder
        .divider({ char: '=' })
        .text('PAYABLE:'.padEnd(24) + Number(bill.total || 0).toFixed(2).padStart(24), { bold: true })
        .divider({ char: '=' })

      // ── FOOTER — from ShopSettings ──
      builder
        .text('THANK YOU!', { align: 'center', bold: true })
        .text('Visit Again', { align: 'center' })
        .divider()
      if (footer1) builder.text(footer1, { align: 'center' })
      if (footer2) builder.text(footer2, { align: 'center' })
      if (footer3) builder.text(footer3, { align: 'center' })
      builder
        .divider()
        .spacer(6)
        .cut()

      await btPrint(builder.build())
      Toast.show({ type: 'success', text1: 'Printed!', text2: bill.billNumber })

    } catch (err: any) {
      // If BT dropped, mark as disconnected
      if (!btIsConnected()) {
        connectedAddressRef.current = null
        setConnectedPrinterName(null)
      }
      Alert.alert(
        'Print Failed',
        (err?.message || 'Printing failed.') + '\n\nReconnect printer and try again.',
      )
    }
  }

  // ─── Action buttons ────────────────────────────────────────────────────────

  const handlePrintOnly = async () => {
    if (printLockRef.current) return
    printLockRef.current = true
    if (items.length === 0) { printLockRef.current = false; Toast.show({ type: 'error', text1: 'No items in bill' }); return }
    if (!connectedAddressRef.current) { printLockRef.current = false; setBtWarningVisible(true); return }
    setPrinting(true)
    try {
      const bill = buildBillPayload()
      await saveLastBill(bill)
      saveBillToBackend(bill) // fire-and-forget
      await doPrint(bill)
      resetBillingPage()
    } finally { printLockRef.current = false; setPrinting(false) }
  }

  const handleWhatsAppOnly = async () => {
    if (printLockRef.current) return
    printLockRef.current = true
    const phone = whatsappNumber.trim().replace(/\D/g, '')
    if (!phone || phone.length < 10) { printLockRef.current = false; Toast.show({ type: 'error', text1: 'Enter WhatsApp number' }); return }
    if (items.length === 0) { printLockRef.current = false; Toast.show({ type: 'error', text1: 'No items in bill' }); return }
    try {
      const bill = buildBillPayload()
      await saveLastBill(bill)
      saveBillToBackend(bill) // fire-and-forget
      openWhatsApp(phone, bill)
      resetBillingPage()
    } finally { printLockRef.current = false }
  }

  const handlePrintAndWhatsApp = async () => {
    if (printLockRef.current) return
    printLockRef.current = true
    const phone = whatsappNumber.trim().replace(/\D/g, '')
    if (!phone || phone.length < 10) { printLockRef.current = false; Toast.show({ type: 'error', text1: 'Enter WhatsApp number' }); return }
    if (items.length === 0) { printLockRef.current = false; Toast.show({ type: 'error', text1: 'No items in bill' }); return }
    if (!connectedAddressRef.current) { printLockRef.current = false; setBtWarningVisible(true); return }
    setPrinting(true)
    try {
      const bill = buildBillPayload()
      await saveLastBill(bill)
      saveBillToBackend(bill) // fire-and-forget
      openWhatsApp(phone, bill)
      await doPrint(bill)
      resetBillingPage()
    } finally { printLockRef.current = false; setPrinting(false) }
  }

  // ─── Bluetooth / Printer modal ─────────────────────────────────────────────

  const openPrinterModal = async () => {
    setPrinterModalVisible(true)
    await scanForDevices()
  }

  const scanForDevices = async () => {
    setScanningDevices(true)
    const found: Record<string, BluetoothDevice> = {}

    try {
      const ready = await ensureReady()
      if (!ready.ready) {
        Toast.show({ type: 'error', text1: 'Bluetooth not ready', text2: ready.reason })
        return
      }

      // Load bonded (paired) devices instantly
      const bonded = await getBondedDevices()
      bonded.forEach(d => { found[d.address] = d })
      setPairedDevices(Object.values(found))

      // Also scan for nearby (may find non-bonded devices)
      await startScan(
        (device) => {
          found[device.address] = device
          setPairedDevices(Object.values(found))
        },
        { timeoutMs: 8000 },
      )
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Bluetooth Error', text2: err?.message || 'Could not scan' })
    } finally {
      setScanningDevices(false)
    }
  }

  const connectPrinterOnly = async (device: BluetoothDevice) => {
    if (!device?.address) return
    setConnectingAddress(device.address)
    // Disconnect existing connection first
    if (btIsConnected()) { try { await btDisconnect() } catch (_) {} }
    connectedAddressRef.current = null
    setConnectedPrinterName(null)
    try {
      await btConnect(device.address)
      connectedAddressRef.current = device.address
      setConnectedPrinterName(device.name || device.address)
      setBtWarnDismissed(false)
      // Save this printer so auto-reconnect uses it from now on
      await AsyncStorage.setItem(
        STORAGE_KEYS.SAVED_PRINTER,
        JSON.stringify({ address: device.address, name: device.name || device.address }),
      )
      setPrinterModalVisible(false)
      Toast.show({ type: 'success', text1: 'Printer Connected!', text2: device.name || device.address })
    } catch (err: any) {
      connectedAddressRef.current = null
      setConnectedPrinterName(null)
      Alert.alert('Connection Failed', (err?.message || 'Could not connect.') + '\n\nMake sure printer is ON and in range.')
    } finally {
      setConnectingAddress(null)
    }
  }

  // ─── QR / Barcode scanning via DataScanner (imperative, native UI) ────────────
  // DataScanner.scanBarcode() presents the system camera scanner UI,
  // resolves with { value, format } when a code is scanned, or throws on cancel.

  const handleScanBarcode = async () => {
    if (scannerActive) return
    setScannerActive(true)
    try {
      const result = await DataScanner.scanBarcode()
      if (result?.value) {
        await handleScanOrCode(result.value)
      }
    } catch (err: any) {
      // User cancelled or scanner unavailable — only show error if it's not a cancellation
      if (err?.message && !err.message.toLowerCase().includes('cancel')) {
        Toast.show({ type: 'error', text1: 'Scanner error', text2: err.message })
      }
    } finally {
      setScannerActive(false)
    }
  }

  // ─── Render cart item ──────────────────────────────────────────────────────

  const renderCartItem = ({ item, index }: { item: CartItem; index: number }) => (
    <View style={styles.cartItemRow}>
      <View style={styles.cartItemInfo}>
        <Text style={styles.cartItemName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.cartItemMeta}>{item.isCustom ? 'Custom Item' : item.size || '-'}</Text>
        {item.isCustom && item.discountPercent ? (
          <Text style={styles.cartItemDiscount}>
            Disc: {item.discountPercent}% (₹{(Number(item.mrp) - Number(item.rcp)).toFixed(0)} off)
          </Text>
        ) : null}
      </View>

      {/* Edit button — only for custom items */}
      {item.isCustom && (
        <TouchableOpacity onPress={() => openEditCustomItem(index)} style={styles.editBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="pencil-outline" size={16} color="#007AFF" />
        </TouchableOpacity>
      )}

      <View style={styles.qtyControl}>
        <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQuantity(index, item.qty - 1)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="remove" size={16} color="#007AFF" />
        </TouchableOpacity>
        <Text style={styles.qtyValue}>{item.qty}</Text>
        <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQuantity(index, item.qty + 1)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="add" size={16} color="#007AFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.cartItemPrice}>
        <Text style={styles.cartItemMrp}>₹{(Number(item.mrp) * Number(item.qty)).toFixed(0)}</Text>
        <Text style={styles.cartItemRcp}>₹{(Number(item.rcp) * Number(item.qty)).toFixed(0)}</Text>
      </View>

      <TouchableOpacity onPress={() => removeItem(index)} style={styles.deleteBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Ionicons name="trash-outline" size={18} color="#FF3B30" />
      </TouchableOpacity>
    </View>
  )

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />

      {/* ── TOP BAR ── */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={[styles.chip, connectedPrinterName ? styles.chipGreen : styles.chipGray]}
          onPress={openPrinterModal}
          activeOpacity={0.7}
        >
          <Ionicons
            name={connectedPrinterName ? 'bluetooth' : 'bluetooth-outline'}
            size={13}
            color={connectedPrinterName ? '#30B566' : '#8E8E93'}
          />
          <Text style={[styles.chipText, connectedPrinterName ? styles.chipTextGreen : styles.chipTextGray]} numberOfLines={1}>
            {connectingAddress ? 'Connecting…' : connectedPrinterName ?? 'No Printer'}
          </Text>
          {connectedPrinterName && <View style={styles.onlineDot} />}
        </TouchableOpacity>

        <TouchableOpacity style={styles.chipBlue} onPress={loadProductsFast} activeOpacity={0.7}>
          {loadingProducts
            ? <ActivityIndicator size={12} color="#007AFF" />
            : <Ionicons name="refresh-outline" size={13} color="#007AFF" />
          }
          <Text style={styles.chipTextBlue}>{loadingProducts ? 'Syncing…' : `Sync (${products.length})`}</Text>
        </TouchableOpacity>

        <View style={styles.chipCount}>
          <Text style={styles.chipCountLabel}>Items</Text>
          <Text style={styles.chipCountValue}>{grandTotals.totalQty}</Text>
        </View>
      </View>

      {/* ── MAIN SCROLL ── */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        {/* ── PRODUCT SEARCH ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Search Products</Text>
          <View style={styles.searchRow}>
            <Ionicons name="search-outline" size={18} color="#8E8E93" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, size, code…"
              placeholderTextColor="#C7C7CC"
              value={searchTerm}
              onChangeText={setSearchTerm}
              returnKeyType="search"
            />
            {searchTerm.length > 0 && (
              <TouchableOpacity onPress={() => { setSearchTerm(''); setFilteredProducts([]) }}>
                <Ionicons name="close-circle" size={18} color="#C7C7CC" />
              </TouchableOpacity>
            )}
          </View>

          {filteredProducts.length > 0 && (
            <View style={styles.searchResults}>
              {filteredProducts.map(p => (
                <TouchableOpacity key={p.id} style={styles.searchResultItem} onPress={() => handleSearchAdd(p)} activeOpacity={0.7}>
                  <View style={styles.searchResultLeft}>
                    <Text style={styles.searchResultName}>{p.name}</Text>
                    <Text style={styles.searchResultMeta}>{p.size || '-'} · Stock: {p.stock ?? '–'}</Text>
                  </View>
                  <View style={styles.searchResultRight}>
                    <Text style={styles.searchResultRcp}>₹{p.sellingPrice}</Text>
                    <Text style={styles.searchResultMrp}>MRP ₹{p.mrp}</Text>
                  </View>
                  <View style={styles.searchAddIcon}>
                    <Ionicons name="add" size={18} color="#007AFF" />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.manualRow}>
            <TextInput
              style={styles.manualInput}
              placeholder="Enter product code / ID"
              placeholderTextColor="#C7C7CC"
              value={scanCode}
              onChangeText={setScanCode}
              returnKeyType="done"
              onSubmitEditing={handleManualAdd}
            />
            <TouchableOpacity style={styles.manualAddBtn} onPress={handleManualAdd} activeOpacity={0.8}>
              <Text style={styles.manualAddBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── QR SCANNER ── */}
        <TouchableOpacity style={[styles.scanBtn, scannerActive && styles.btnDisabled]} onPress={handleScanBarcode} disabled={scannerActive} activeOpacity={0.8}>
          <View style={styles.scanBtnIcon}>
            {scannerActive
              ? <ActivityIndicator size="small" color="#007AFF" />
              : <Ionicons name="qr-code-outline" size={22} color="#007AFF" />
            }
          </View>
          <Text style={styles.scanBtnText}>
            {scannerActive ? 'Opening Scanner…' : 'Open QR / Barcode Scanner'}
          </Text>
          {!scannerActive && <Ionicons name="chevron-forward" size={18} color="#C7C7CC" />}
        </TouchableOpacity>

        {/* ── CUSTOM ITEM ── */}
        <View style={styles.card}>
          <TouchableOpacity style={styles.cardTitleRow} onPress={() => setShowCustomItemForm(v => !v)} activeOpacity={0.7}>
            <View style={styles.cardTitleLeft}>
              <View style={styles.cardTitleIcon}>
                <Ionicons name="create-outline" size={18} color="#007AFF" />
              </View>
              <Text style={styles.cardTitle}>Add Custom Item</Text>
            </View>
            <Ionicons name={showCustomItemForm ? 'chevron-up' : 'chevron-down'} size={18} color="#8E8E93" />
          </TouchableOpacity>

          {showCustomItemForm && (
            <View style={styles.customForm}>
              <View style={styles.customFieldWrap}>
                <TextInput
                  style={styles.formInput}
                  placeholder="Item Name"
                  placeholderTextColor="#C7C7CC"
                  value={customItem.name}
                  onChangeText={t => {
                    setCustomItem(p => ({ ...p, name: t }))
                    if (t.trim().length > 0) {
                      const q = t.toLowerCase()
                      setNameSuggestions(ITEM_SUGGESTIONS.filter(s => s.toLowerCase().split(' ').some(w => w.startsWith(q))))
                    } else {
                      setNameSuggestions([])
                    }
                  }}
                />
                {nameSuggestions.length > 0 && (
                  <View style={styles.suggestionBox}>
                    {nameSuggestions.slice(0, 8).map((s, i) => (
                      <TouchableOpacity
                        key={i}
                        style={[styles.suggestionItem, i === Math.min(7, nameSuggestions.length - 1) && { borderBottomWidth: 0 }]}
                        onPress={() => { setCustomItem(p => ({ ...p, name: s })); setNameSuggestions([]) }}
                      >
                        <Text style={styles.suggestionText}>{s}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
              <TextInput style={styles.formInput} placeholder="MRP (₹)" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={customItem.mrp} onChangeText={t => setCustomItem(p => ({ ...p, mrp: t, rcp: '' }))} />
              <View style={styles.formRow}>
                <TextInput style={[styles.formInput, { flex: 1 }]} placeholder="Selling Price (₹)" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={customItem.rcp} onChangeText={t => setCustomItem(p => ({ ...p, rcp: t, discount: '' }))} />
                <Text style={styles.orLabel}>OR</Text>
                <TextInput style={[styles.formInput, { flex: 1 }]} placeholder="Discount %" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={customItem.discount} onChangeText={t => setCustomItem(p => ({ ...p, discount: t, rcp: '' }))} />
              </View>
              <TextInput style={styles.formInput} placeholder="Quantity" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={customItem.qty} onChangeText={t => setCustomItem(p => ({ ...p, qty: t }))} />
              <TouchableOpacity style={styles.addCustomBtn} onPress={handleAddCustomItem} activeOpacity={0.8}>
                <Ionicons name="add-circle-outline" size={18} color="#fff" />
                <Text style={styles.addCustomBtnText}>Add Custom Item</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── BILL ITEMS ── */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <View style={styles.cardTitleLeft}>
              <View style={[styles.cardTitleIcon, { backgroundColor: '#E8F8EF' }]}>
                <Ionicons name="receipt-outline" size={18} color="#30B566" />
              </View>
              <Text style={styles.cardTitle}>Bill Items ({grandTotals.totalQty})</Text>
            </View>
            {items.length > 0 && (
              <TouchableOpacity onPress={clearCart} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.clearText}>Clear All</Text>
              </TouchableOpacity>
            )}
          </View>

          {items.length === 0 ? (
            <View style={styles.emptyCart}>
              <Ionicons name="cart-outline" size={40} color="#C7C7CC" />
              <Text style={styles.emptyCartText}>No items added yet</Text>
              <Text style={styles.emptyCartSub}>Search or scan a product above</Text>
            </View>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item, index) => `${item.id}-${index}`}
              renderItem={renderCartItem}
              scrollEnabled={false}
              ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
            />
          )}
        </View>

        {/* ── BILL SUMMARY ── */}
        <View style={styles.summaryCard}>
          <Text style={styles.cardTitle}>Bill Summary</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total MRP</Text>
            <Text style={styles.summaryValue}>₹{grandTotals.mrpTotal.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Selling Price</Text>
            <Text style={[styles.summaryValue, { color: '#30B566' }]}>₹{grandTotals.rcpTotal.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Discount Saved</Text>
            <Text style={[styles.summaryValue, { color: '#FF9500' }]}>₹{grandTotals.discountAmount.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.payableRow}>
            <Text style={styles.payableLabel}>Amount Payable</Text>
            <Text style={styles.payableValue}>₹{grandTotals.finalPayable.toFixed(2)}</Text>
          </View>
        </View>

        {/* ── DESIGN SELECTOR ── */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <View style={styles.cardTitleLeft}>
              <View style={[styles.cardTitleIcon, { backgroundColor: '#F3EEFF' }]}>
                <Ionicons name="color-palette-outline" size={18} color="#AF52DE" />
              </View>
              <Text style={styles.cardTitle}>Bill Design</Text>
            </View>
            <Text style={styles.designHint}>Tap to select · Long press to edit</Text>
          </View>

          <View style={styles.designRow}>
            {designs.map(design => {
              const isActive = design.id === activeDesignId
              return (
                <TouchableOpacity
                  key={design.id}
                  style={[styles.designCard, isActive && styles.designCardActive]}
                  onPress={() => selectDesign(design.id)}
                  onLongPress={() => openEditDesign(design)}
                  activeOpacity={0.75}
                >
                  {isActive && (
                    <View style={styles.designActiveDot}>
                      <Ionicons name="checkmark-circle" size={16} color="#007AFF" />
                    </View>
                  )}
                  <View style={[styles.designIconBox, isActive && styles.designIconBoxActive]}>
                    <Ionicons name="receipt-outline" size={20} color={isActive ? '#007AFF' : '#8E8E93'} />
                  </View>
                  <Text style={[styles.designLabel, isActive && styles.designLabelActive]} numberOfLines={1}>
                    {design.label}
                  </Text>
                  <Text style={styles.designShopName} numberOfLines={1}>
                    {design.settings.shopName || '—'}
                  </Text>
                  {design.settings.shopPhone ? (
                    <Text style={styles.designPhone} numberOfLines={1}>
                      {design.settings.shopPhone}
                      {design.settings.shopPhone2 ? ' | ' + design.settings.shopPhone2 : ''}
                    </Text>
                  ) : null}
                  <View style={styles.designTags}>
                    {design.settings.showMrp && (
                      <View style={styles.designTag}><Text style={styles.designTagText}>MRP</Text></View>
                    )}
                    {design.settings.showDiscount && (
                      <View style={styles.designTag}><Text style={styles.designTagText}>Disc</Text></View>
                    )}
                    <View style={[styles.designTag, { backgroundColor: '#E8F8EF' }]}>
                      <Text style={[styles.designTagText, { color: '#30B566' }]}>{design.settings.rcpLabel || 'RCP'}</Text>
                    </View>
                  </View>
                  <TouchableOpacity style={styles.designEditBtn} onPress={() => openEditDesign(design)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                    <Ionicons name="pencil-outline" size={13} color="#8E8E93" />
                  </TouchableOpacity>
                </TouchableOpacity>
              )
            })}
          </View>

          {designs.find(d => d.id === activeDesignId) && (
            <View style={styles.activeDesignInfo}>
              <Ionicons name="information-circle-outline" size={14} color="#007AFF" />
              <Text style={styles.activeDesignInfoText}>
                Printing with: <Text style={{ fontWeight: '700' }}>{designs.find(d => d.id === activeDesignId)?.label}</Text>
                {' — '}{designs.find(d => d.id === activeDesignId)?.settings.shopName}
              </Text>
            </View>
          )}
        </View>

        {/* ── ACTIONS ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Finalise Bill</Text>

          <TextInput
            style={styles.formInput}
            placeholder="Customer WhatsApp number (optional)"
            placeholderTextColor="#C7C7CC"
            value={whatsappNumber}
            onChangeText={setWhatsappNumber}
            keyboardType="phone-pad"
            maxLength={10}
          />

          <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPrimary, printing && styles.btnDisabled]} onPress={handlePrintOnly} disabled={printing} activeOpacity={0.85}>
            {printing ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="print-outline" size={18} color="#fff" />}
            <Text style={styles.actionBtnTextWhite}>{printing ? 'Printing…' : 'Print Bill'}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.actionBtn, styles.actionBtnWhatsApp, printing && styles.btnDisabled]} onPress={handleWhatsAppOnly} disabled={printing} activeOpacity={0.85}>
            <Ionicons name="logo-whatsapp" size={18} color="#fff" />
            <Text style={styles.actionBtnTextWhite}>Send on WhatsApp</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPurple, printing && styles.btnDisabled]} onPress={handlePrintAndWhatsApp} disabled={printing} activeOpacity={0.85}>
            <Ionicons name="print-outline" size={16} color="#fff" />
            <Text style={styles.actionBtnTextWhite}>Print + Send WhatsApp</Text>
          </TouchableOpacity>

          {lastSavedBill && (
            <TouchableOpacity
              style={[styles.actionBtn, styles.actionBtnOutlineAmber, printing && styles.btnDisabled]}
              onPress={async () => {
                if (printing) return
                if (!connectedAddressRef.current) { setBtWarningVisible(true); return }
                setPrinting(true)
                try { await doPrint(lastSavedBill) } finally { setPrinting(false) }
              }}
              disabled={printing}
              activeOpacity={0.85}
            >
              <Ionicons name="refresh-outline" size={16} color="#FF9500" />
              <Text style={styles.actionBtnTextAmber} numberOfLines={1}>
                Reprint Last Bill ({lastSavedBill.billNumber})
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── RECOVERY CARD ── */}
        {lastSavedBill && (
          <View style={styles.recoveryCard}>
            <View style={styles.recoveryHeader}>
              <Ionicons name="alert-circle-outline" size={16} color="#FF9500" />
              <Text style={styles.recoveryTitle}>Print Failed? Send via WhatsApp</Text>
            </View>
            <Text style={styles.recoverySubtitle}>
              Bill {lastSavedBill.billNumber} is already saved.{'\n'}
              Enter number and send — no duplicate save.
            </Text>
            <View style={styles.recoveryRow}>
              <TextInput
                style={styles.recoveryInput}
                placeholder="WhatsApp number"
                placeholderTextColor="#C7C7CC"
                keyboardType="phone-pad"
                maxLength={10}
                value={recoveryPhone}
                onChangeText={setRecoveryPhone}
              />
              <TouchableOpacity
                style={styles.recoveryBtn}
                onPress={() => {
                  const phone = recoveryPhone.trim().replace(/\D/g, '')
                  if (!phone || phone.length < 10) { Toast.show({ type: 'error', text1: 'Enter valid WhatsApp number' }); return }
                  openWhatsApp(phone, lastSavedBill)
                  setRecoveryPhone('')
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="logo-whatsapp" size={16} color="#fff" />
                <Text style={styles.recoveryBtnText}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ── BACKEND STATUS ── */}
        <View style={[styles.statusBar, !backendOk && styles.statusBarOffline]}>
          <View style={[styles.statusDot, !backendOk && styles.statusDotOffline]} />
          <Text style={[styles.statusText, !backendOk && styles.statusTextOffline]}>
            {backendOk ? 'Backend Connected' : 'Backend Pending'}
          </Text>
          <Text style={styles.statusUrl} numberOfLines={1}>mobile-app-api-qynv.onrender.com</Text>
          {pendingCount > 0 && (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>⏳ {pendingCount}</Text>
            </View>
          )}
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* ── DESIGN EDIT MODAL ── */}
      <Modal visible={designModalVisible} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F2F2F7' }}>
          <View style={styles.sheetHeader}>
            <TouchableOpacity onPress={() => setDesignModalVisible(false)}>
              <Text style={{ fontSize: 16, color: '#FF3B30', fontWeight: '500' }}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.sheetTitle}>{editingDesign?.label || 'Edit Design'}</Text>
            <TouchableOpacity onPress={saveEditDesign}>
              <Text style={{ fontSize: 16, color: '#007AFF', fontWeight: '700' }}>Save</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">

            {/* Design label */}
            <Text style={styles.designModalSection}>Design Name</Text>
            <TextInput
              style={styles.designModalInput}
              value={editingDesign?.label || ''}
              onChangeText={t => setEditingDesign(prev => prev ? { ...prev, label: t } : prev)}
              placeholder="e.g. Main Bill, Gift Bill…"
              placeholderTextColor="#C7C7CC"
              maxLength={20}
            />

            {/* Shop info */}
            <Text style={styles.designModalSection}>Shop Details</Text>
            {([
              { key: 'shopName',    label: 'Shop Name',      ph: 'RAJSHREE COLLECTION' },
              { key: 'shopSubName', label: 'Sub Name/Brand', ph: 'JAY SHREE SETHJI' },
              { key: 'shopAddress', label: 'Address',        ph: 'Main Road, City' },
              { key: 'shopPhone',   label: 'Phone 1',        ph: '9926595595', kbType: 'phone-pad' },
              { key: 'shopPhone2',  label: 'Phone 2 (opt.)', ph: 'Second number', kbType: 'phone-pad' },
              { key: 'rcpLabel',    label: 'Price Column Label', ph: 'RCP or PRICE' },
            ] as Array<{ key: keyof ShopSettings; label: string; ph: string; kbType?: string }>).map(f => (
              <View key={f.key} style={styles.designModalFieldRow}>
                <Text style={styles.designModalFieldLabel}>{f.label}</Text>
                <TextInput
                  style={styles.designModalInput}
                  value={String(editingDesign?.settings[f.key] ?? '')}
                  onChangeText={t => updateEditingDesign(f.key, t)}
                  placeholder={f.ph}
                  placeholderTextColor="#C7C7CC"
                  keyboardType={(f.kbType as any) || 'default'}
                  maxLength={f.key === 'shopPhone' || f.key === 'shopPhone2' ? 15 : 50}
                  autoCapitalize="none"
                />
              </View>
            ))}

            {/* Footer lines */}
            <Text style={styles.designModalSection}>Footer Lines</Text>
            {([
              { key: 'footerLine1', label: 'Footer Line 1', ph: "Kids Wear | Women's Wear" },
              { key: 'footerLine2', label: 'Footer Line 2', ph: 'Jewellery | Perfumes' },
              { key: 'footerLine3', label: 'Footer Line 3', ph: 'A Complete Family Store' },
            ] as Array<{ key: keyof ShopSettings; label: string; ph: string }>).map(f => (
              <View key={f.key} style={styles.designModalFieldRow}>
                <Text style={styles.designModalFieldLabel}>{f.label}</Text>
                <TextInput
                  style={styles.designModalInput}
                  value={String(editingDesign?.settings[f.key] ?? '')}
                  onChangeText={t => updateEditingDesign(f.key, t)}
                  placeholder={f.ph}
                  placeholderTextColor="#C7C7CC"
                  maxLength={50}
                />
              </View>
            ))}

            {/* Toggles */}
            <Text style={styles.designModalSection}>Display Options</Text>
            <View style={styles.designModalToggle}>
              <View style={{ flex: 1 }}>
                <Text style={styles.designModalToggleLabel}>Show MRP</Text>
                <Text style={styles.designModalToggleSub}>Include MRP column in bill</Text>
              </View>
              <Switch
                value={editingDesign?.settings.showMrp ?? true}
                onValueChange={v => updateEditingDesign('showMrp', v)}
                trackColor={{ false: '#D1D1D6', true: '#34C759' }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View style={styles.designModalToggle}>
              <View style={{ flex: 1 }}>
                <Text style={styles.designModalToggleLabel}>Show Discount</Text>
                <Text style={styles.designModalToggleSub}>Show savings line on bill</Text>
              </View>
              <Switch
                value={editingDesign?.settings.showDiscount ?? true}
                onValueChange={v => updateEditingDesign('showDiscount', v)}
                trackColor={{ false: '#D1D1D6', true: '#34C759' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <TouchableOpacity style={[styles.addCustomBtn, { marginTop: 8 }]} onPress={saveEditDesign}>
              <Ionicons name="save-outline" size={18} color="#fff" />
              <Text style={styles.addCustomBtnText}>Save Design</Text>
            </TouchableOpacity>

            <View style={{ height: 40 }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── PRINTER PICKER MODAL ── */}
      <Modal visible={printerModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.printerSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Connect Printer</Text>
                <Text style={styles.sheetSubtitle}>Tap a device to connect</Text>
              </View>
              <TouchableOpacity onPress={() => setPrinterModalVisible(false)} style={styles.sheetCloseBtn}>
                <Ionicons name="close" size={20} color="#8E8E93" />
              </TouchableOpacity>
            </View>

            {connectedPrinterName && (
              <View style={styles.connectedBadge}>
                <Ionicons name="checkmark-circle" size={16} color="#30B566" />
                <Text style={styles.connectedBadgeText}>Connected: {connectedPrinterName}</Text>
              </View>
            )}

            <TouchableOpacity style={styles.scanDevicesBtn} onPress={scanForDevices} disabled={scanningDevices} activeOpacity={0.8}>
              {scanningDevices ? <ActivityIndicator size="small" color="#007AFF" /> : <Ionicons name="refresh-outline" size={16} color="#007AFF" />}
              <Text style={styles.scanDevicesBtnText}>{scanningDevices ? 'Scanning…' : 'Scan / Refresh Devices'}</Text>
            </TouchableOpacity>

            <ScrollView style={styles.deviceList} showsVerticalScrollIndicator={false}>
              {scanningDevices && pairedDevices.length === 0 && (
                <View style={styles.scanningRow}>
                  <ActivityIndicator size="large" color="#007AFF" />
                  <Text style={styles.scanningText}>Looking for Bluetooth devices…</Text>
                </View>
              )}
              {!scanningDevices && pairedDevices.length === 0 && (
                <View style={styles.noDeviceBox}>
                  <Text style={styles.noDeviceIcon}>📡</Text>
                  <Text style={styles.noDeviceTitle}>No devices found</Text>
                  <Text style={styles.noDeviceText}>
                    1. Turn ON your XPrinter{'\n'}
                    2. Android Settings → Bluetooth{'\n'}
                    3. Pair printer (PIN: 0000){'\n'}
                    4. Tap Scan above
                  </Text>
                </View>
              )}
              {pairedDevices.map((dev, idx) => {
                const isConnected = connectedAddressRef.current === dev.address
                const isConnecting = connectingAddress === dev.address
                const isPrinter = (dev.name || '').toLowerCase().includes('printer') ||
                  (dev.name || '').toLowerCase().includes('xp') ||
                  (dev.name || '').toLowerCase().includes('pos')
                return (
                  <TouchableOpacity
                    key={dev.address || idx}
                    style={[styles.deviceRow, isConnected && styles.deviceRowConnected]}
                    onPress={() => connectPrinterOnly(dev)}
                    disabled={isConnecting}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.deviceIcon, isPrinter && styles.deviceIconPrinter]}>
                      <Text style={styles.deviceIconEmoji}>{isPrinter ? '🖨️' : '📱'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.deviceName}>{dev.name || 'Unknown Device'}</Text>
                      <Text style={styles.deviceAddress}>{dev.address}</Text>
                    </View>
                    <View>
                      {isConnecting ? <ActivityIndicator size="small" color="#007AFF" />
                        : isConnected ? (
                          <View style={styles.connectedDot}><Ionicons name="checkmark" size={12} color="#fff" /></View>
                        ) : <Ionicons name="chevron-forward" size={16} color="#C7C7CC" />
                      }
                    </View>
                  </TouchableOpacity>
                )
              })}
            </ScrollView>

            <TouchableOpacity style={styles.sheetCancelBtn} onPress={() => setPrinterModalVisible(false)}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── EDIT CUSTOM ITEM MODAL ── */}
      <Modal visible={editCustomVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.editSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Edit Custom Item</Text>
              <TouchableOpacity onPress={() => { setEditCustomVisible(false); setEditingCustomIndex(null) }} style={styles.sheetCloseBtn}>
                <Ionicons name="close" size={20} color="#8E8E93" />
              </TouchableOpacity>
            </View>
            <TextInput style={styles.formInput} placeholder="Item Name" placeholderTextColor="#C7C7CC" value={editCustomItem.name} onChangeText={t => setEditCustomItem(p => ({ ...p, name: t }))} />
            <TextInput style={styles.formInput} placeholder="MRP (₹)" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={editCustomItem.mrp} onChangeText={t => setEditCustomItem(p => ({ ...p, mrp: t, rcp: '' }))} />
            <View style={styles.formRow}>
              <TextInput style={[styles.formInput, { flex: 1 }]} placeholder="Selling Price (₹)" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={editCustomItem.rcp} onChangeText={t => setEditCustomItem(p => ({ ...p, rcp: t, discount: '' }))} />
              <Text style={styles.orLabel}>OR</Text>
              <TextInput style={[styles.formInput, { flex: 1 }]} placeholder="Discount %" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={editCustomItem.discount} onChangeText={t => setEditCustomItem(p => ({ ...p, discount: t, rcp: '' }))} />
            </View>
            <TextInput style={styles.formInput} placeholder="Quantity" placeholderTextColor="#C7C7CC" keyboardType="numeric" value={editCustomItem.qty} onChangeText={t => setEditCustomItem(p => ({ ...p, qty: t }))} />
            <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPrimary]} onPress={handleSaveEditCustomItem} activeOpacity={0.85}>
              <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
              <Text style={styles.actionBtnTextWhite}>Save Changes</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetCancelBtn} onPress={() => { setEditCustomVisible(false); setEditingCustomIndex(null) }}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── BT WARNING ── */}
      <Modal visible={btWarningVisible} transparent animationType="fade">
        <View style={styles.alertOverlay}>
          <View style={styles.alertBox}>
            <View style={styles.alertIconWrap}>
              <Ionicons name="bluetooth-outline" size={32} color="#FF9500" />
            </View>
            <Text style={styles.alertTitle}>Printer Not Connected</Text>
            <Text style={styles.alertMessage}>
              Bluetooth printer is not connected.{'\n'}
              Please connect the printer first, then try printing.
            </Text>
            <TouchableOpacity style={styles.alertBtn} onPress={() => { setBtWarningVisible(false); setBtWarnDismissed(true) }}>
              <Text style={styles.alertBtnText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Toast />
    </SafeAreaView>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F2F2F7' },

  // Top bar
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E5E5EA' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  chipGreen: { backgroundColor: '#E8F8EF', borderColor: '#B8E9CC' },
  chipGray: { backgroundColor: '#F2F2F7', borderColor: '#E5E5EA' },
  chipText: { fontSize: 11, fontWeight: '700', maxWidth: 100 },
  chipTextGreen: { color: '#30B566' },
  chipTextGray: { color: '#8E8E93' },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#30B566' },
  chipBlue: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: '#E8F1FF', borderWidth: 1, borderColor: '#C5DAFF' },
  chipTextBlue: { color: '#007AFF', fontSize: 11, fontWeight: '700' },
  chipCount: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: '#E8F1FF', borderWidth: 1, borderColor: '#C5DAFF', marginLeft: 'auto' },
  chipCountLabel: { color: '#8E8E93', fontSize: 11, fontWeight: '600' },
  chipCountValue: { color: '#007AFF', fontSize: 15, fontWeight: '800' },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16 },

  // Cards
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, marginBottom: 14 },
  summaryCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, marginBottom: 14 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#1C1C1E', marginBottom: 12 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  cardTitleLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitleIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center' },

  // Search
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F2F2F7', borderRadius: 12, paddingHorizontal: 10, marginBottom: 10 },
  searchIcon: { marginRight: 6 },
  searchInput: { flex: 1, paddingVertical: Platform.OS === 'ios' ? 12 : 10, fontSize: 14, color: '#1C1C1E' },
  searchResults: { borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#E5E5EA', marginBottom: 10 },
  searchResultItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: '#F2F2F7', backgroundColor: '#FFFFFF' },
  searchResultLeft: { flex: 1 },
  searchResultName: { fontSize: 14, fontWeight: '700', color: '#1C1C1E', marginBottom: 3 },
  searchResultMeta: { fontSize: 11, color: '#8E8E93' },
  searchResultRight: { alignItems: 'flex-end', marginRight: 8 },
  searchResultRcp: { fontSize: 14, fontWeight: '800', color: '#30B566', marginBottom: 2 },
  searchResultMrp: { fontSize: 11, color: '#C7C7CC', textDecorationLine: 'line-through' },
  searchAddIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center' },

  // Manual entry
  manualRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  manualInput: { flex: 1, borderWidth: 1, borderColor: '#E5E5EA', borderRadius: 12, paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 12 : 10, fontSize: 14, color: '#1C1C1E', backgroundColor: '#F2F2F7' },
  manualAddBtn: { backgroundColor: '#007AFF', borderRadius: 12, paddingHorizontal: 20, justifyContent: 'center', alignItems: 'center' },
  manualAddBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  // Scanner button
  scanBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, marginBottom: 14 },
  scanBtnIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  scanBtnText: { flex: 1, fontSize: 14, fontWeight: '600', color: '#1C1C1E' },

  // Custom form
  customForm: { marginTop: 12 },
  customFieldWrap: { marginBottom: 10 },
  formInput: { borderWidth: 1, borderColor: '#E5E5EA', borderRadius: 12, paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 12 : 10, fontSize: 14, color: '#1C1C1E', backgroundColor: '#F9F9F9', marginBottom: 10 },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orLabel: { color: '#8E8E93', fontWeight: '700', fontSize: 12, marginBottom: 10 },
  suggestionBox: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E5E5EA', marginTop: 4, overflow: 'hidden' },
  suggestionItem: { paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#F2F2F7' },
  suggestionText: { fontSize: 14, color: '#1C1C1E', fontWeight: '500' },
  addCustomBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#007AFF', borderRadius: 12, paddingVertical: 13, marginTop: 4 },
  addCustomBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  // Cart item
  cartItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  cartItemInfo: { flex: 1 },
  cartItemName: { fontSize: 14, fontWeight: '700', color: '#1C1C1E', marginBottom: 3 },
  cartItemMeta: { fontSize: 11, color: '#8E8E93' },
  cartItemDiscount: { fontSize: 11, color: '#FF9500', fontWeight: '600', marginTop: 2 },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 2, marginHorizontal: 8 },
  qtyBtn: { width: 30, height: 30, borderRadius: 10, borderWidth: 1, borderColor: '#E5E5EA', backgroundColor: '#F2F2F7', alignItems: 'center', justifyContent: 'center' },
  qtyValue: { width: 32, textAlign: 'center', fontSize: 15, fontWeight: '800', color: '#1C1C1E' },
  cartItemPrice: { alignItems: 'flex-end', marginRight: 8 },
  cartItemMrp: { fontSize: 11, color: '#C7C7CC', textDecorationLine: 'line-through', marginBottom: 2 },
  cartItemRcp: { fontSize: 14, fontWeight: '800', color: '#30B566' },
  deleteBtn: { padding: 6 },
  editBtn: { padding: 6, marginRight: 2 },
  itemSeparator: { height: 1, backgroundColor: '#F2F2F7' },
  clearText: { color: '#FF3B30', fontSize: 13, fontWeight: '700' },
  emptyCart: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  emptyCartText: { fontSize: 15, fontWeight: '600', color: '#8E8E93' },
  emptyCartSub: { fontSize: 12, color: '#C7C7CC' },

  // Summary
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  summaryLabel: { fontSize: 14, color: '#8E8E93', fontWeight: '500' },
  summaryValue: { fontSize: 14, fontWeight: '700', color: '#1C1C1E' },
  summaryDivider: { height: 1, backgroundColor: '#E5E5EA', marginVertical: 12 },
  payableRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  payableLabel: { fontSize: 17, fontWeight: '800', color: '#1C1C1E' },
  payableValue: { fontSize: 24, fontWeight: '900', color: '#007AFF', letterSpacing: -0.5 },

  // Actions
  actionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 14, marginBottom: 10 },
  actionBtnPrimary: { backgroundColor: '#007AFF' },
  actionBtnWhatsApp: { backgroundColor: '#25D366' },
  actionBtnPurple: { backgroundColor: '#5856D6' },
  actionBtnOutlineAmber: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#FF9500' },
  btnDisabled: { opacity: 0.5 },
  actionBtnTextWhite: { color: '#fff', fontWeight: '700', fontSize: 15 },
  actionBtnTextAmber: { color: '#FF9500', fontWeight: '700', fontSize: 14 },

  // Recovery
  recoveryCard: { backgroundColor: '#FFFBF0', borderRadius: 20, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#FFE4B5' },
  recoveryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  recoveryTitle: { color: '#FF9500', fontWeight: '700', fontSize: 14 },
  recoverySubtitle: { color: '#8E8E93', fontSize: 12, lineHeight: 18, marginBottom: 12 },
  recoveryRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  recoveryInput: { flex: 1, borderWidth: 1, borderColor: '#E5E5EA', borderRadius: 12, paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 12 : 10, fontSize: 14, color: '#1C1C1E', backgroundColor: '#FFFFFF' },
  recoveryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#25D366', borderRadius: 12, paddingHorizontal: 16, paddingVertical: Platform.OS === 'ios' ? 12 : 10 },
  recoveryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },

  // Status bar
  statusBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#FFFFFF', borderRadius: 14, marginBottom: 10 },
  statusBarOffline: { backgroundColor: '#FFFBF0' },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#30B566' },
  statusDotOffline: { backgroundColor: '#FF9500' },
  statusText: { fontSize: 11, fontWeight: '700', color: '#30B566' },
  statusTextOffline: { color: '#FF9500' },
  statusUrl: { flex: 1, fontSize: 11, color: '#8E8E93' },
  pendingBadge: { backgroundColor: '#FFF3E0', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  pendingBadgeText: { color: '#FF9500', fontSize: 10, fontWeight: '700' },

  // Scanner modal
  scannerSafe: { flex: 1, backgroundColor: '#000' },
  scannerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: 'rgba(0,0,0,0.6)' },
  scannerCloseBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  scannerTitle: { color: '#fff', fontWeight: '700', fontSize: 15 },
  scannerFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  scannerFallbackText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  scannerFallbackSub: { color: '#8E8E93', fontSize: 13 },
  scannerOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', paddingBottom: 48, paddingHorizontal: 24 },
  scanInfo: { color: '#fff', fontSize: 14, textAlign: 'center', marginBottom: 16, backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, overflow: 'hidden' },
  closeScannerBtn: { backgroundColor: '#FF3B30', paddingHorizontal: 24, paddingVertical: 13, borderRadius: 14 },
  closeScannerBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },

  // Printer modal (bottom sheet)
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  printerSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, maxHeight: '80%' },
  editSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#E5E5EA', alignSelf: 'center', marginBottom: 16 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C1E' },
  sheetSubtitle: { fontSize: 13, color: '#8E8E93', marginTop: 2 },
  sheetCloseBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F2F2F7', alignItems: 'center', justifyContent: 'center' },
  connectedBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E8F8EF', borderRadius: 12, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: '#B8E9CC' },
  connectedBadgeText: { color: '#30B566', fontWeight: '700', fontSize: 13 },
  scanDevicesBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: '#007AFF', borderRadius: 12, paddingVertical: 12, marginBottom: 16 },
  scanDevicesBtnText: { color: '#007AFF', fontWeight: '700', fontSize: 14 },
  deviceList: { maxHeight: 300 },
  scanningRow: { alignItems: 'center', paddingVertical: 30, gap: 12 },
  scanningText: { color: '#8E8E93', marginTop: 10, fontSize: 13 },
  noDeviceBox: { alignItems: 'center', paddingVertical: 24 },
  noDeviceIcon: { fontSize: 40, marginBottom: 10 },
  noDeviceTitle: { color: '#1C1C1E', fontWeight: '700', fontSize: 16, marginBottom: 8 },
  noDeviceText: { color: '#8E8E93', textAlign: 'center', lineHeight: 22, fontSize: 13 },
  deviceRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F9F9F9', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#E5E5EA', gap: 12 },
  deviceRowConnected: { borderColor: '#B8E9CC', backgroundColor: '#F0FFF5' },
  deviceIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#F2F2F7', alignItems: 'center', justifyContent: 'center' },
  deviceIconPrinter: { backgroundColor: '#E8F8EF' },
  deviceIconEmoji: { fontSize: 22 },
  deviceName: { color: '#1C1C1E', fontWeight: '700', fontSize: 14, marginBottom: 2 },
  deviceAddress: { color: '#8E8E93', fontSize: 11 },
  connectedDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#30B566', alignItems: 'center', justifyContent: 'center' },
  sheetCancelBtn: { marginTop: 12, paddingVertical: 14, borderRadius: 14, backgroundColor: '#F2F2F7', alignItems: 'center' },
  sheetCancelText: { color: '#8E8E93', fontWeight: '700', fontSize: 15 },

  // BT warning
  alertOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  alertBox: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 28, alignItems: 'center', width: '100%' },
  alertIconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#FFF3E0', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  alertTitle: { color: '#1C1C1E', fontSize: 18, fontWeight: '800', marginBottom: 10, textAlign: 'center' },
  alertMessage: { color: '#8E8E93', fontSize: 14, textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  alertBtn: { backgroundColor: '#FF9500', borderRadius: 14, paddingVertical: 13, width: '100%', alignItems: 'center' },
  alertBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },

  // Design selector
  designHint: { fontSize: 11, color: '#8E8E93' },
  designRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  designCard: { flex: 1, backgroundColor: '#F2F2F7', borderRadius: 14, padding: 10, alignItems: 'center', borderWidth: 2, borderColor: 'transparent', position: 'relative' },
  designCardActive: { backgroundColor: '#EFF6FF', borderColor: '#007AFF' },
  designActiveDot: { position: 'absolute', top: 6, right: 6 },
  designIconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  designIconBoxActive: { backgroundColor: '#E8F1FF' },
  designLabel: { fontSize: 12, fontWeight: '700', color: '#8E8E93', marginBottom: 2, textAlign: 'center' },
  designLabelActive: { color: '#007AFF' },
  designShopName: { fontSize: 10, fontWeight: '600', color: '#1C1C1E', textAlign: 'center', marginBottom: 2 },
  designPhone: { fontSize: 9, color: '#8E8E93', textAlign: 'center', marginBottom: 4 },
  designTags: { flexDirection: 'row', gap: 4, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 4 },
  designTag: { backgroundColor: '#E8F1FF', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  designTagText: { fontSize: 9, color: '#007AFF', fontWeight: '700' },
  designEditBtn: { marginTop: 2, padding: 4 },
  activeDesignInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, backgroundColor: '#EFF6FF', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  activeDesignInfoText: { fontSize: 12, color: '#3A3A3C', flex: 1 },

  // Design edit modal
  designModalSection: { fontSize: 12, fontWeight: '700', color: '#8E8E93', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10, marginTop: 16 },
  designModalFieldRow: { marginBottom: 10 },
  designModalFieldLabel: { fontSize: 11, color: '#6E6E73', fontWeight: '600', marginBottom: 4 },
  designModalInput: { backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: '#1C1C1E' },
  designModalToggle: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 10 },
  designModalToggleLabel: { fontSize: 14, fontWeight: '600', color: '#1C1C1E' },
  designModalToggleSub: { fontSize: 12, color: '#8E8E93', marginTop: 2 },
})
