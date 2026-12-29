/**
 * BillHistoryScreen.tsx
 * Full bill history — stats summary, search, date filters, tap to preview.
 * Filters: All | Today | This Week | This Month | This Year | Pick Month
 */

import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Modal,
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
import { useNavigation } from '@react-navigation/native'

import { getBills } from '../api'
import type { Bill } from '../api'

// ─── helpers ──────────────────────────────────────────────────────────────────

function formatCurrency(n: number) {
  return '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatDateTime(iso: string) {
  try {
    const d = new Date(iso)
    return (
      d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) +
      '  ' +
      d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    )
  } catch { return iso }
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dateStr(iso: string) {
  try {
    const d = new Date(iso)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  } catch { return '' }
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

// ─── Types ────────────────────────────────────────────────────────────────────

type Filter = 'all' | 'today' | 'week' | 'month' | 'year' | 'pick_month'

// ─── Component ────────────────────────────────────────────────────────────────

export default function BillHistoryScreen() {
  const navigation = useNavigation<any>()

  const [bills, setBills] = useState<Bill[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  // For pick_month filter
  const now = new Date()
  const [pickedMonth, setPickedMonth] = useState(now.getMonth())   // 0–11
  const [pickedYear, setPickedYear] = useState(now.getFullYear())
  const [monthModalVisible, setMonthModalVisible] = useState(false)

  const loadData = useCallback(async () => {
    try {
      const { bills: data } = await getBills(500)
      setBills(data)
    } catch {
      // keep existing data
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  const onRefresh = () => { setRefreshing(true); loadData() }

  // ── filter + search ────────────────────────────────────────────────────────

  const today = todayStr()
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const filtered = bills.filter(b => {
    const billDate = new Date(b.createdAt)

    if (filter === 'today' && dateStr(b.createdAt) !== today) return false

    if (filter === 'week' && billDate < weekAgo) return false

    if (filter === 'month') {
      if (billDate.getMonth() !== now.getMonth() || billDate.getFullYear() !== now.getFullYear()) return false
    }

    if (filter === 'year') {
      if (billDate.getFullYear() !== now.getFullYear()) return false
    }

    if (filter === 'pick_month') {
      if (billDate.getMonth() !== pickedMonth || billDate.getFullYear() !== pickedYear) return false
    }

    if (search.trim()) {
      const q = search.toLowerCase()
      return (
        b.billNumber.toLowerCase().includes(q) ||
        (b.customerName || '').toLowerCase().includes(q) ||
        (b.whatsappNumber || '').includes(q)
      )
    }
    return true
  })

  const totalSales = filtered.reduce((s, b) => s + Number(b.total || 0), 0)
  const avgBill = filtered.length > 0 ? totalSales / filtered.length : 0

  // ── filter label ───────────────────────────────────────────────────────────

  const filterLabel = (f: Filter) => {
    if (f === 'all') return 'All Time'
    if (f === 'today') return 'Today'
    if (f === 'week') return 'This Week'
    if (f === 'month') return 'This Month'
    if (f === 'year') return 'This Year'
    if (f === 'pick_month') return `${MONTH_NAMES[pickedMonth]} ${pickedYear}`
    return 'All'
  }

  // ── render item ────────────────────────────────────────────────────────────

  const renderItem = ({ item, index }: { item: Bill; index: number }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => navigation.navigate('BillPreview', { bill: item })}
      activeOpacity={0.75}
    >
      <View style={styles.cardLeft}>
        <Ionicons name="receipt-outline" size={20} color="#007AFF" />
        <Text style={styles.cardIndex}>#{index + 1}</Text>
      </View>

      <View style={styles.cardMid}>
        <Text style={styles.billNum}>{item.billNumber}</Text>
        <View style={styles.dateRow}>
          <Ionicons name="time-outline" size={11} color="#8E8E93" />
          <Text style={styles.dateText}>{formatDateTime(item.createdAt)}</Text>
        </View>
        {item.customerName ? (
          <View style={styles.infoRow}>
            <Ionicons name="person-outline" size={11} color="#8E8E93" />
            <Text style={styles.customerText}>{item.customerName}</Text>
          </View>
        ) : null}
        {item.whatsappNumber ? (
          <View style={styles.infoRow}>
            <Ionicons name="call-outline" size={11} color="#8E8E93" />
            <Text style={styles.phoneText}>{item.whatsappNumber}</Text>
          </View>
        ) : null}
        <View style={styles.infoRow}>
          <Ionicons name="cube-outline" size={11} color="#8E8E93" />
          <Text style={styles.itemCount}>{item.totalQuantity || 0} items</Text>
        </View>
      </View>

      <View style={styles.cardRight}>
        <Text style={styles.amountText}>{formatCurrency(Number(item.total))}</Text>
        <Ionicons name="chevron-forward" size={15} color="#C7C7CC" style={{ marginTop: 6 }} />
      </View>
    </TouchableOpacity>
  )

  // ── month picker modal ─────────────────────────────────────────────────────

  const MonthPickerModal = () => {
    const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - i)

    return (
      <Modal
        visible={monthModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMonthModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setMonthModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Pick a Month</Text>

            {/* Year selector */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.yearScroll} contentContainerStyle={{ paddingHorizontal: 4 }}>
              {years.map(y => (
                <TouchableOpacity
                  key={y}
                  style={[styles.yearChip, pickedYear === y && styles.yearChipActive]}
                  onPress={() => setPickedYear(y)}
                >
                  <Text style={[styles.yearChipText, pickedYear === y && styles.yearChipTextActive]}>{y}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Month grid */}
            <View style={styles.monthGrid}>
              {MONTH_NAMES.map((m, idx) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.monthCell, pickedMonth === idx && styles.monthCellActive]}
                  onPress={() => setPickedMonth(idx)}
                >
                  <Text style={[styles.monthCellText, pickedMonth === idx && styles.monthCellTextActive]}>
                    {m.slice(0, 3)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.applyBtn}
              onPress={() => {
                setFilter('pick_month')
                setMonthModalVisible(false)
              }}
            >
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.applyBtnText}>Apply — {MONTH_NAMES[pickedMonth]} {pickedYear}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    )
  }

  // ─────────────────────────────────────────────────────────────────────────

  const filterOptions: { key: Filter; label: string; icon: string }[] = [
    { key: 'all', label: 'All', icon: 'list-outline' },
    { key: 'today', label: 'Today', icon: 'today-outline' },
    { key: 'week', label: 'Week', icon: 'calendar-outline' },
    { key: 'month', label: 'Month', icon: 'calendar-clear-outline' },
    { key: 'year', label: 'Year', icon: 'stats-chart-outline' },
  ]

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <MonthPickerModal />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Bill History</Text>
          <Text style={styles.headerSub}>
            <Ionicons name="funnel-outline" size={12} color="#8E8E93" /> {filterLabel(filter)}
          </Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Ionicons name="refresh-outline" size={20} color="#007AFF" />
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={18} color="#8E8E93" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search bill number, name, phone…"
          placeholderTextColor="#C7C7CC"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color="#8E8E93" />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScrollWrap}
        contentContainerStyle={styles.filterRow}
      >
        {filterOptions.map(f => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterTab, filter === f.key && styles.filterTabActive]}
            onPress={() => setFilter(f.key)}
          >
            <Ionicons
              name={f.icon as any}
              size={13}
              color={filter === f.key ? '#FFFFFF' : '#8E8E93'}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.filterTabText, filter === f.key && styles.filterTabTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}

        {/* Pick Month button */}
        <TouchableOpacity
          style={[styles.filterTab, filter === 'pick_month' && styles.filterTabPurple]}
          onPress={() => setMonthModalVisible(true)}
        >
          <Ionicons
            name="calendar-number-outline"
            size={13}
            color={filter === 'pick_month' ? '#FFFFFF' : '#AF52DE'}
            style={{ marginRight: 4 }}
          />
          <Text style={[styles.filterTabText, { color: filter === 'pick_month' ? '#FFFFFF' : '#AF52DE' }]}>
            {filter === 'pick_month' ? `${MONTH_NAMES[pickedMonth].slice(0, 3)} ${pickedYear}` : 'By Month'}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Stats summary */}
      {!loading && (
        <View style={styles.summaryBar}>
          <View style={styles.summaryItem}>
            <View style={styles.summaryIconBox}>
              <Ionicons name="receipt-outline" size={16} color="#007AFF" />
            </View>
            <View>
              <Text style={styles.summaryValue}>{filtered.length}</Text>
              <Text style={styles.summaryLabel}>Bills</Text>
            </View>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <View style={[styles.summaryIconBox, { backgroundColor: '#E8F8EF' }]}>
              <Ionicons name="cash-outline" size={16} color="#30B566" />
            </View>
            <View>
              <Text style={[styles.summaryValue, { color: '#30B566' }]}>{formatCurrency(totalSales)}</Text>
              <Text style={styles.summaryLabel}>Total Sales</Text>
            </View>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <View style={[styles.summaryIconBox, { backgroundColor: '#FFF3E0' }]}>
              <Ionicons name="stats-chart-outline" size={16} color="#FF9500" />
            </View>
            <View>
              <Text style={[styles.summaryValue, { color: '#FF9500' }]}>{formatCurrency(avgBill)}</Text>
              <Text style={styles.summaryLabel}>Avg Bill</Text>
            </View>
          </View>
        </View>
      )}

      {/* List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading bills…</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, i) => item.billNumber + i}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#007AFF" />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIconBox}>
                <Ionicons name="receipt-outline" size={40} color="#C7C7CC" />
              </View>
              <Text style={styles.emptyTitle}>No bills found</Text>
              <Text style={styles.emptyText}>
                {search
                  ? 'Try a different search term'
                  : filter === 'pick_month'
                  ? `No bills in ${MONTH_NAMES[pickedMonth]} ${pickedYear}`
                  : 'Create your first bill to see it here'}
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

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8,
  },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#1C1C1E', letterSpacing: -0.5 },
  headerSub: { fontSize: 12, color: '#8E8E93', marginTop: 2 },
  refreshBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center',
  },

  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFFFFF', borderRadius: 14,
    marginHorizontal: 20, marginBottom: 10,
    paddingHorizontal: 14, height: 46,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#1C1C1E', paddingVertical: 0 },

  filterScrollWrap: { flexShrink: 0 },
  filterRow: { paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row' },
  filterTab: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 9,
    borderRadius: 20, backgroundColor: '#FFFFFF',
    marginRight: 8,
    minHeight: 36,
  },
  filterTabActive: { backgroundColor: '#007AFF' },
  filterTabPurple: { backgroundColor: '#AF52DE' },
  filterTabText: { fontSize: 13, fontWeight: '600', color: '#8E8E93' },
  filterTabTextActive: { color: '#FFFFFF' },

  summaryBar: {
    flexDirection: 'row', backgroundColor: '#FFFFFF',
    borderRadius: 16, marginHorizontal: 20, marginBottom: 12,
    padding: 14, alignItems: 'center', justifyContent: 'space-around',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
  },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryIconBox: {
    width: 32, height: 32, borderRadius: 9,
    backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center',
  },
  summaryValue: { fontSize: 15, fontWeight: '800', color: '#1C1C1E' },
  summaryLabel: { fontSize: 10, color: '#8E8E93', fontWeight: '500' },
  summaryDivider: { width: 1, height: 36, backgroundColor: '#E5E5EA' },

  list: { paddingHorizontal: 20, paddingBottom: 24 },

  card: {
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14,
    flexDirection: 'row', alignItems: 'center', marginBottom: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
  },
  cardLeft: {
    width: 42, height: 42, borderRadius: 13,
    backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  cardIndex: { fontSize: 9, color: '#007AFF', fontWeight: '700', marginTop: 2 },
  cardMid: { flex: 1 },
  billNum: { fontSize: 14, fontWeight: '700', color: '#1C1C1E', marginBottom: 4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  dateText: { fontSize: 11, color: '#8E8E93' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  customerText: { fontSize: 12, color: '#3A3A3C' },
  phoneText: { fontSize: 11, color: '#8E8E93' },
  itemCount: { fontSize: 11, color: '#8E8E93' },
  cardRight: { alignItems: 'flex-end' },
  amountText: { fontSize: 15, fontWeight: '700', color: '#1C1C1E' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#8E8E93', fontSize: 14 },

  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyIconBox: {
    width: 80, height: 80, borderRadius: 24,
    backgroundColor: '#F2F2F7', alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#3A3A3C' },
  emptyText: { fontSize: 13, color: '#8E8E93', textAlign: 'center', paddingHorizontal: 30 },

  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 20, paddingBottom: 36,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: '#D1D1D6', alignSelf: 'center', marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C1E', textAlign: 'center', marginBottom: 16 },

  yearScroll: { marginBottom: 16 },
  yearChip: {
    paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 20, backgroundColor: '#F2F2F7',
    marginRight: 8,
  },
  yearChipActive: { backgroundColor: '#007AFF' },
  yearChipText: { fontSize: 14, fontWeight: '600', color: '#8E8E93' },
  yearChipTextActive: { color: '#FFFFFF' },

  monthGrid: {
    flexDirection: 'row', flexWrap: 'wrap',
    marginBottom: 20,
  },
  monthCell: {
    width: '23%', paddingVertical: 12,
    borderRadius: 12, backgroundColor: '#F2F2F7',
    alignItems: 'center',
    marginHorizontal: '1%',
    marginBottom: 8,
  },
  monthCellActive: { backgroundColor: '#007AFF' },
  monthCellText: { fontSize: 13, fontWeight: '600', color: '#3A3A3C' },
  monthCellTextActive: { color: '#FFFFFF' },

  applyBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#007AFF', borderRadius: 14, paddingVertical: 14, gap: 8,
  },
  applyBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})
