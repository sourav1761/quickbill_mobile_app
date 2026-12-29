/**
 * ProductsScreen.tsx
 * Product catalogue with live stock — real API data.
 */

import React, { useCallback, useEffect, useState } from 'react'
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

// ─── Component ────────────────────────────────────────────────────────────────

type SortKey = 'name' | 'stock' | 'price'

export default function ProductsScreen() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortKey>('name')
  const [activeCategory, setActiveCategory] = useState<string>('All')

  const loadData = useCallback(async () => {
    try {
      const { products: data } = await getProducts()
      setProducts(data)
    } catch {
      // keep existing
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  const onRefresh = () => { setRefreshing(true); loadData() }

  // ── categories + filter + sort ─────────────────────────────────────────────

  const categories = ['All', ...Array.from(new Set(products.map(p => p.category || 'Other').filter(Boolean))).sort()]

  const filtered = products
    .filter(p => {
      if (activeCategory !== 'All') {
        const cat = p.category || 'Other'
        if (cat !== activeCategory) return false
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
    })

  const outOfStock = products.filter(p => Number(p.stock) <= 0).length
  const lowStock = products.filter(p => Number(p.stock) > 0 && Number(p.stock) <= 5).length

  // ── render item ────────────────────────────────────────────────────────────

  const renderItem = ({ item }: { item: Product }) => {
    const stock = Number(item.stock ?? 0)
    const discount = item.mrp > 0
      ? Math.round(((item.mrp - item.sellingPrice) / item.mrp) * 100)
      : 0

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.cardIconBox}>
            <Ionicons name="cube-outline" size={22} color="#007AFF" />
          </View>
          <View style={styles.cardInfo}>
            <Text style={styles.productName} numberOfLines={1}>{item.name}</Text>
            {item.size ? <Text style={styles.productSize}>{item.size}</Text> : null}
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

      {/* Sort tabs */}
      <View style={styles.sortRow}>
        {(['name', 'stock', 'price'] as SortKey[]).map(s => (
          <TouchableOpacity
            key={s}
            style={[styles.sortTab, sort === s && styles.sortTabActive]}
            onPress={() => setSort(s)}
          >
            <Text style={[styles.sortTabText, sort === s && styles.sortTabTextActive]}>
              {s === 'name' ? 'A–Z' : s === 'stock' ? 'Stock' : 'Price'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Category filter */}
      {categories.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexShrink: 0 }} contentContainerStyle={styles.categoryRow}>
          {categories.map(cat => (
            <TouchableOpacity
              key={cat}
              style={[styles.categoryChip, activeCategory === cat && styles.categoryChipActive]}
              onPress={() => setActiveCategory(cat)}
            >
              <Text style={[styles.categoryChipText, activeCategory === cat && styles.categoryChipTextActive]}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Alert bar */}
      {!loading && (outOfStock > 0 || lowStock > 0) && (
        <View style={styles.alertBar}>
          {outOfStock > 0 && (
            <View style={styles.alertItem}>
              <Ionicons name="warning-outline" size={14} color="#FF3B30" />
              <Text style={[styles.alertText, { color: '#FF3B30' }]}>{outOfStock} out of stock</Text>
            </View>
          )}
          {lowStock > 0 && (
            <View style={styles.alertItem}>
              <Ionicons name="alert-circle-outline" size={14} color="#FF9500" />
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

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#1C1C1E', letterSpacing: -0.5 },
  headerSub: { fontSize: 12, color: '#8E8E93', marginTop: 2 },
  refreshBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center' },

  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, marginHorizontal: 20, marginBottom: 12, paddingHorizontal: 14, height: 46 },
  searchInput: { flex: 1, fontSize: 14, color: '#1C1C1E' },

  sortRow: { flexDirection: 'row', marginHorizontal: 20, marginBottom: 12, gap: 10 },
  sortTab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#FFFFFF' },
  sortTabActive: { backgroundColor: '#007AFF' },
  sortTabText: { fontSize: 13, fontWeight: '600', color: '#8E8E93' },
  sortTabTextActive: { color: '#FFFFFF' },

  alertBar: { flexDirection: 'row', marginHorizontal: 20, marginBottom: 10, gap: 12 },
  alertItem: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  alertText: { fontSize: 12, fontWeight: '600' },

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
  stockBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, gap: 5 },
  stockDot: { width: 7, height: 7, borderRadius: 4 },
  stockText: { fontSize: 12, fontWeight: '600' },
  discountBadge: { backgroundColor: '#FFF0F0', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  discountText: { fontSize: 12, fontWeight: '600', color: '#FF3B30' },

  categoryRow: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row' },
  categoryChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#FFFFFF', marginRight: 8, borderWidth: 1.5, borderColor: 'transparent' },
  categoryChipActive: { backgroundColor: '#F3EEFF', borderColor: '#AF52DE' },
  categoryChipText: { fontSize: 12, fontWeight: '600', color: '#8E8E93' },
  categoryChipTextActive: { color: '#AF52DE' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#8E8E93', fontSize: 14 },

  empty: { alignItems: 'center', paddingTop: 60, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#3A3A3C' },
  emptyText: { fontSize: 13, color: '#8E8E93', textAlign: 'center', paddingHorizontal: 30 },
})
