/**
 * HomeScreen.tsx
 * Dashboard — quick actions + motivational design. No sales/bills data shown here.
 * All stats live in the History tab.
 */

import React, { useCallback, useEffect, useState } from 'react'
import {
  Animated,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Ionicons from 'react-native-vector-icons/Ionicons'
import { useNavigation } from '@react-navigation/native'

import { checkHealth } from '../api'

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good Morning'
  if (hour < 17) return 'Good Afternoon'
  return 'Good Evening'
}

function getTodayLabel(): string {
  return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
}

// ─── Module-level sub-components ─────────────────────────────────────────────

type ActionCardProps = {
  title: string
  sub: string
  icon: string
  bg: string
  color: string
  onPress: () => void
}

const ActionCard = ({ title, sub, icon, bg, color, onPress }: ActionCardProps) => (
  <TouchableOpacity style={styles.actionCard} onPress={onPress} activeOpacity={0.75}>
    <View style={[styles.actionIconBox, { backgroundColor: bg }]}>
      <Ionicons name={icon as any} size={28} color={color} />
    </View>
    <Text style={styles.actionTitle}>{title}</Text>
    <Text style={styles.actionSub}>{sub}</Text>
    <View style={[styles.actionArrow, { backgroundColor: bg }]}>
      <Ionicons name="chevron-forward" size={12} color={color} />
    </View>
  </TouchableOpacity>
)

// ─── Main component ───────────────────────────────────────────────────────────

export default function HomeScreen() {
  const navigation = useNavigation<any>()
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const fadeAnim = React.useRef(new Animated.Value(0)).current

  const loadHealth = useCallback(async () => {
    try {
      const res = await checkHealth()
      setBackendOnline(res.status === 'ok')
    } catch {
      setBackendOnline(false)
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadHealth()
    Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start()
  }, [loadHealth])

  const onRefresh = () => { setRefreshing(true); loadHealth() }

  const quickActions = [
    { title: 'New Bill',  sub: 'Create invoice',   icon: 'add-circle-outline',  bg: '#E8F1FF', color: '#007AFF', screen: 'New Bill'  },
    { title: 'Products',  sub: 'View inventory',   icon: 'cube-outline',         bg: '#E8F8EF', color: '#30B566', screen: 'Products'  },
    { title: 'History',   sub: 'Sales & reports',  icon: 'bar-chart-outline',    bg: '#FFF3E0', color: '#FF9500', screen: 'History'   },
    { title: 'Settings',  sub: 'Configure shop',   icon: 'settings-outline',     bg: '#F3EEFF', color: '#AF52DE', screen: 'Settings'  },
  ]

  const features = [
    { icon: 'print-outline',       text: 'Bluetooth thermal printing',   color: '#007AFF' },
    { icon: 'cloud-done-outline',  text: 'Auto cloud sync & backup',     color: '#30B566' },
    { icon: 'bar-chart-outline',   text: 'Sales analytics & reports',    color: '#FF9500' },
    { icon: 'logo-whatsapp',       text: 'WhatsApp bill sharing',        color: '#25D366' },
  ]

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" />
        }
      >
        {/* ── Hero header ─────────────────────────────────────── */}
        <View style={styles.hero}>
          <View style={styles.heroCircle1} />
          <View style={styles.heroCircle2} />
          <View style={styles.heroCircle3} />

          <View style={styles.heroTopRow}>
            <View style={styles.heroLeft}>
              <View style={styles.appBadge}>
                <Ionicons name="flash" size={20} color="#007AFF" />
              </View>
              <View>
                <Text style={styles.heroGreeting}>{getGreeting()} 👋</Text>
                <Text style={styles.heroTitle}>QuickBill</Text>
              </View>
            </View>

            <View style={styles.heroRight}>
              {backendOnline !== null && (
                <View style={styles.onlinePill}>
                  <View style={[styles.onlineDot, { backgroundColor: backendOnline ? '#4CD964' : '#FF453A' }]} />
                  <Text style={styles.onlineText}>{backendOnline ? 'Live' : 'Offline'}</Text>
                </View>
              )}
              <TouchableOpacity
                style={styles.profileBtn}
                onPress={() => navigation.navigate('Settings')}
              >
                <Ionicons name="person-circle-outline" size={28} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Date strip */}
          <Animated.View style={[styles.dateStrip, { opacity: fadeAnim }]}>
            <Ionicons name="calendar-outline" size={15} color="rgba(255,255,255,0.75)" />
            <Text style={styles.dateText}>{getTodayLabel()}</Text>
          </Animated.View>
        </View>

        {/* ── Info banner ──────────────────────────────────────── */}
        <View style={styles.banner}>
          <View style={styles.bannerIconBox}>
            <Ionicons name="stats-chart-outline" size={22} color="#FF9500" />
          </View>
          <View style={styles.bannerBody}>
            <Text style={styles.bannerTitle}>View your sales reports</Text>
            <Text style={styles.bannerSub}>Tap History to see totals, filters & analytics</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('History')}>
            <Ionicons name="arrow-forward-circle" size={28} color="#FF9500" />
          </TouchableOpacity>
        </View>

        {/* ── Quick Actions ────────────────────────────────────── */}
        <View style={styles.sectionRow}>
          <Ionicons name="grid-outline" size={17} color="#1C1C1E" />
          <Text style={styles.sectionTitle}>Quick Actions</Text>
        </View>

        <View style={styles.grid}>
          {quickActions.map(a => (
            <ActionCard
              key={a.screen}
              title={a.title}
              sub={a.sub}
              icon={a.icon}
              bg={a.bg}
              color={a.color}
              onPress={() => navigation.navigate(a.screen)}
            />
          ))}
        </View>

        {/* ── Features card ────────────────────────────────────── */}
        <View style={styles.featuresCard}>
          <Text style={styles.featuresHeading}>✨ What QuickBill can do</Text>
          <View style={styles.featuresList}>
            {features.map(f => (
              <View key={f.text} style={styles.featureRow}>
                <View style={[styles.featureIconBox, { backgroundColor: f.color + '18' }]}>
                  <Ionicons name={f.icon as any} size={16} color={f.color} />
                </View>
                <Text style={styles.featureText}>{f.text}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F2F2F7' },
  scroll: { paddingBottom: 24 },

  // Hero
  hero: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 28,
    overflow: 'hidden',
  },
  heroCircle1: {
    position: 'absolute', width: 220, height: 220, borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.07)', right: -70, top: -70,
  },
  heroCircle2: {
    position: 'absolute', width: 140, height: 140, borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.08)', right: 60, bottom: -40,
  },
  heroCircle3: {
    position: 'absolute', width: 80, height: 80, borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.05)', left: -20, bottom: 10,
  },

  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  heroLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  appBadge: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  heroGreeting: { color: 'rgba(255,255,255,0.80)', fontSize: 12, fontWeight: '600', marginBottom: 2 },
  heroTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },

  onlinePill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
  },
  onlineDot: { width: 7, height: 7, borderRadius: 4 },
  onlineText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  profileBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },

  dateStrip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateText: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '500' },

  // Banner
  banner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFFBF0', borderWidth: 1, borderColor: '#FFE5B0',
    borderRadius: 16, marginHorizontal: 20, marginTop: 16,
    padding: 14, gap: 12,
  },
  bannerIconBox: {
    width: 44, height: 44, borderRadius: 13,
    backgroundColor: '#FFF3D0', alignItems: 'center', justifyContent: 'center',
  },
  bannerBody: { flex: 1 },
  bannerTitle: { fontSize: 13, fontWeight: '700', color: '#1C1C1E', marginBottom: 2 },
  bannerSub: { fontSize: 12, color: '#6E6E73' },

  // Section
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, marginTop: 24, marginBottom: 14 },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: '#1C1C1E', letterSpacing: -0.3 },

  // Grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, gap: 13 },

  actionCard: {
    width: '47%',
    backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  actionIconBox: {
    width: 54, height: 54, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  actionTitle: { fontSize: 14, fontWeight: '700', color: '#1C1C1E', marginBottom: 3 },
  actionSub: { fontSize: 11, color: '#8E8E93', marginBottom: 10 },
  actionArrow: {
    width: 24, height: 24, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-end',
  },

  // Features
  featuresCard: {
    backgroundColor: '#FFFFFF', borderRadius: 20,
    marginHorizontal: 20, marginTop: 20, padding: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  featuresHeading: { fontSize: 15, fontWeight: '700', color: '#1C1C1E', marginBottom: 14 },
  featuresList: { gap: 12 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureIconBox: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  featureText: { fontSize: 13, color: '#3A3A3C', fontWeight: '500' },
})
