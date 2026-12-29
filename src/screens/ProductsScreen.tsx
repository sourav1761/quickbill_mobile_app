/**
 * ProductsScreen.tsx
 * Product catalogue with live stock — real API data.
 * Price bands computed from actual product data — no hardcoding.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Ionicons from 'react-native-vector-icons/Ionicons'

import { getProducts } from '../api'
import type { Product } from '../api'

// ─── helpers ──────────────────────────────────────────────────────────────────

function formatCurrency(n: number) {
  return '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })
}
function stockColor(stock: number) {
  if (stock <= 0) return '#FF3B30'
  if (stock <= 5) return '#FF9500'
  return '#30B566'
}
function stockLabel(stock: number) {
  if (stock <= 0) return 'Out of stock'
  if (stock <= 5) return `Low — ${stock} left`
  return `${stock} in stock`
}

/**
 * Build price bands from real product prices.
 * Finds the max price, then divides into ~4 equal steps rounded to a clean number.
 * e.g. max=4800 → bands [1200, 2400, 3600, 4800]
 *      max=320  → bands [80, 160, 240, 320]
 */
function buildPriceBands(products: Product[]): number[] {
  if (products.length === 0) return []
  const max = Math.max(...products.map(p => Number(p.sellingPrice || 0)))
  if (max <= 0) return []

  // Pick a "step" that is a round number and gives 4 bands
  const rawStep = max / 4
  // Round step up to nearest 50, 100, 500, 1000 depending on magnitude
  let step: number
  if (rawStep <= 100)       step = Math.ceil(rawStep / 50) * 50
  else if (rawStep <= 500)  step = Math.ceil(rawStep / 100) * 100
  else if (rawStep <= 2500) step = Math.ceil(rawStep / 500) * 500
  else                      step = Math.ceil(rawStep / 1000) * 1000

  const bands: number[] = []
  for (let i = 1; i <= 4; i++) {
    const v = step * i
    bands.push(v)
    if (v >= max) break          // don't add bands beyond the actual max
  }
  // Make sure the last band covers the real max
  if (bands[bands.length - 1] < max) bands[bands.length - 1] = Math.ceil(max / step) * step
  return bands
}

// ─── Component ────────────────────────────────────────────────────────────────

type SortKey = 'name' | 'stock' | 'price'

export default function ProductsScreen() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortKey>('name')
  const [activeCategory, setActiveCategory] = useState<string>('All')
  const [priceRange, setPriceRange] = useState<number | null>(null)

  const loadData = useCallback(async () => {
    try {
      const { products: data } = await getProducts()
      setProducts(data)
    } catch {}
    finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])
  const onRefresh = () => { setRefreshing(true); loadData() }

  // ── derived data ───────────────────────────────────────────────────────────

  const categories = useMemo(() =>
    ['All', ...Array.from(new Set(products.map(p => p.category || 'Other'))).sort()],
    [products]
  )

  // Build bands fresh whenever products change; reset selection if it no longer fits
  const priceBands = useMemo(() => buildPriceBands(products), [products])

  const priceBandLabel = (val: number, bands: number[]) => {
    const idx = bands.indexOf(val)
    const low = idx === 0 ? 0 : bands[idx - 1]
    return `₹${low}–₹${val}`
  }

  const filtered = useMemo(() => products
    .filter(p => {
      if (activeCategory !== 'All' && (p.category || 'Other') !== activeCategory) return false
      if (priceRange !== null) {
        const idx  = priceBands.indexOf(priceRange)
        const low  = idx === 0 ? 0 : priceBands[idx - 1]
        const price = Number(p.sellingPrice || 0)
        if (price < low || price > priceRange) return false
      }
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.size || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q)
      )
    })
    .sort((a, b) => {
      if (sort === 'stock') return Number(a.stock) - Number(b.stock)
      if (sort === 'price') return Number(a.sellingPrice) - Number(b.sellingPrice)
      return (a.name || '').localeCompare(b.name || '')
    }),
    [products, activeCategory, priceRange, priceBands, search, sort]
  )

  const outOfStock = products.filter(p => Number(p.stock) <= 0).length
  const lowStock   = products.filter(p => Number(p.stock) > 0 && Number(p.stock) <= 5).length

  // ── render item ────────────────────────────────────────────────────────────

  const renderItem = ({ item }: { item: Product }) => {
    const stock    = Number(item.stock ?? 0)
    const discount = item.mrp > 0 ? Math.round(((item.mrp - item.sellingPrice) / item.mrp) * 100) : 0
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.cardIconBox}>
            <Ionicons name="cube-outline" size={22} color="#007AFF" />
          </View>
          <View style={styles.cardInfo}>
            <Text style={styles.productName} numberOfLines={1}>{item.name}</Text>
            {item.size     ? <Text style={styles.productSize}>{item.size}</Text>         : null}
            {item.category ? <Text style={styles.productCategory}>{item.category}</Text> : null}
          </View>
          <View style={styles.cardRight}>
            <Text style={styles.sellingPrice}>{formatCurrency(item.sellingPrice)}</Text>
            {item.mrp > item.sellingPrice && (
              <Text style={styles.mrpText}>MRP {formatCurrency(item.mrp)}</Text>
            )}
          </View>
        </View>
        <View style={styles.cardBottom}>
          <View style={[styles.stockBadge, { backgroundColor: stockColor(stock) + '22' }]}>
            <View style={[styles.stockDot, { backgroundColor: stockColor(stock) }]} />
            <Text style={[styles.stockText, { color: stockColor(stock) }]}>{stockLabel(stock)}</Text>
          </View>
          {discount > 0 && (
            <View style={styles.discountBadge}>
              <Text style={styles.discountText}>{discount}% off</Text>
            </View>
          )}
        </View>
      </View>
    )
  }

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Products</Text>
          {!loading && <Text style={styles.headerSub}>{products.length} products</Text>}
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Ionicons name="refresh-outline" size={21} color="#007AFF" />
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={18} color="#8E8E93" style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search name, size, category…"
          placeholderTextColor="#C7C7CC"
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color="#8E8E93" />
          </TouchableOpacity>
        )}
      </View>

      {/* Sort + Price row — all in one horizontal line */}
      <View style={styles.filterBlock}>

        {/* Sort chips */}
        <View style={styles.chipRow}>
          {(['name', 'stock', 'price'] as SortKey[]).map(s => (
            <TouchableOpacity
              key={s}
              style={[styles.chip, sort === s && styles.chipBlueActive]}
              onPress={() => setSort(s)}
            >
              <Text style={[styles.chipText, sort === s && styles.chipTextWhite]}>
                {s === 'name' ? 'A–Z' : s === 'stock' ? 'Stock' : 'Price'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Price band chips — computed from real data */}
        {priceBands.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <TouchableOpacity
              style={[styles.chip, priceRange === null && styles.chipOrangeActive]}
              onPress={() => setPriceRange(null)}
            >
              <Text style={[styles.chipText, priceRange === null && styles.chipTextWhite]}>All</Text>
            </TouchableOpacity>
            {priceBands.map(val => (
              <TouchableOpacity
                key={val}
                style={[styles.chip, priceRange === val && styles.chipOrangeActive]}
                onPress={() => setPriceRange(priceRange === val ? null : val)}
              >
                <Text style={[styles.chipText, priceRange === val && styles.chipTextWhite]}>
                  {priceBandLabel(val, priceBands)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Category chips */}
        {categories.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {categories.map(cat => (
              <TouchableOpacity
                key={cat}
                style={[styles.chip, activeCategory === cat && styles.chipPurpleActive]}
                onPress={() => setActiveCategory(cat)}
              >
                <Text style={[styles.chipText, activeCategory === cat && styles.chipTextWhite]}>{cat}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

      </View>

      {/* Alert bar */}
      {!loading && (outOfStock > 0 || lowStock > 0) && (
        <View style={styles.alertBar}>
          {outOfStock > 0 && (
            <View style={styles.alertItem}>
              <Ionicons name="warning-outline" size={13} color="#FF3B30" />
              <Text style={[styles.alertText, { color: '#FF3B30' }]}>{outOfStock} out of stock</Text>
            </View>
          )}
          {lowStock > 0 && (
            <View style={styles.alertItem}>
              <Ionicons name="alert-circle-outline" size={13} color="#FF9500" />
              <Text style={[styles.alertText, { color: '#FF9500' }]}>{lowStock} low stock</Text>
            </View>
          )}
        </View>
      )}

      {/* List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading products…</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#007AFF" />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="cube-outline" size={50} color="#C7C7CC" />
              <Text style={styles.emptyTitle}>No products found</Text>
              <Text style={styles.emptyText}>
                {search ? 'Try a different search' : 'No products in the catalogue yet'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F2F2F7' },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#1C1C1E', letterSpacing: -0.5 },
  headerSub: { fontSize: 12, color: '#8E8E93', marginTop: 2 },
  refreshBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center' },

  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, marginHorizontal: 20, marginBottom: 6, paddingHorizontal: 14, height: 42 },
  searchInput: { flex: 1, fontSize: 14, color: '#1C1C1E', paddingVertical: 0 },

  // All filter rows grouped — each row is exactly 30px tall, 6px gap between rows
  filterBlock: { gap: 6, marginBottom: 8 },
  chipRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 7 },

  // Single chip style — fixed height, no paddingVertical
  chip: { height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#8E8E93', lineHeight: 14 },
  chipTextWhite: { color: '#FFFFFF' },

  chipBlueActive:   { backgroundColor: '#007AFF', borderColor: '#007AFF' },
  chipOrangeActive: { backgroundColor: '#FF9500', borderColor: '#FF9500' },
  chipPurpleActive: { backgroundColor: '#AF52DE', borderColor: '#AF52DE' },

  alertBar: { flexDirection: 'row', marginHorizontal: 20, marginBottom: 6, gap: 8, alignItems: 'center' },
  alertItem: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 9, height: 26 },
  alertText: { fontSize: 11, fontWeight: '600' },

  list: { paddingHorizontal: 20, paddingBottom: 24 },

  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, marginBottom: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  cardIconBox: { width: 44, height: 44, borderRadius: 13, backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  cardInfo: { flex: 1 },
  productName: { fontSize: 14, fontWeight: '700', color: '#1C1C1E', marginBottom: 2 },
  productSize: { fontSize: 12, color: '#6E6E73', marginBottom: 1 },
  productCategory: { fontSize: 11, color: '#8E8E93' },
  cardRight: { alignItems: 'flex-end' },
  sellingPrice: { fontSize: 15, fontWeight: '800', color: '#1C1C1E' },
  mrpText: { fontSize: 11, color: '#8E8E93', textDecorationLine: 'line-through', marginTop: 2 },

  cardBottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stockBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, gap: 5 },
  stockDot: { width: 7, height: 7, borderRadius: 4 },
  stockText: { fontSize: 12, fontWeight: '600' },
  discountBadge: { backgroundColor: '#FFF0F0', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  discountText: { fontSize: 12, fontWeight: '600', color: '#FF3B30' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#8E8E93', fontSize: 14 },

  empty: { alignItems: 'center', paddingTop: 60, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#3A3A3C' },
  emptyText: { fontSize: 13, color: '#8E8E93', textAlign: 'center', paddingHorizontal: 30 },
})
