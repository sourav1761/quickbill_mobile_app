/**
 * SettingsScreen.tsx
 * Shop configuration persisted to AsyncStorage.
 *
 * KEYBOARD FIX: Field and SectionHeader are defined at MODULE level (outside
 * SettingsScreen). When they were inside the component, React treated them as
 * a new component type on every render, unmounting/remounting the TextInput
 * which dismissed the keyboard after each character.
 */

import React, { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Ionicons from 'react-native-vector-icons/Ionicons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import Toast from 'react-native-toast-message'

import { checkHealth } from '../api'

// ─── Storage ──────────────────────────────────────────────────────────────────

export const SHOP_SETTINGS_KEY = 'quickbill_shop_settings'

export interface ShopSettings {
  shopName: string
  shopSubName: string
  shopAddress: string
  shopPhone: string
  shopPhone2: string
  footerLine1: string
  footerLine2: string
  footerLine3: string
  showMrp: boolean
  showDiscount: boolean
  billPrefix: string
  rcpLabel: string        // column heading for selling price — e.g. "RCP" or "PRICE"
}

export const DEFAULT_SETTINGS: ShopSettings = {
  shopName: 'RAJSHREE COLLECTION',
  shopSubName: 'JAY SHREE SETHJI',
  shopAddress: 'Main Road Rangwasa',
  shopPhone: '9926595595',
  shopPhone2: '',
  footerLine1: "Kids Wear | Women's Wear | Men's Wear",
  footerLine2: 'Imitation Jewellery | Perfumes | Sarees',
  footerLine3: 'A Complete Family Store',
  showMrp: true,
  showDiscount: true,
  billPrefix: 'INV',
  rcpLabel: 'RCP',
}

export async function loadShopSettings(): Promise<ShopSettings> {
  try {
    const raw = await AsyncStorage.getItem(SHOP_SETTINGS_KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {}
  return { ...DEFAULT_SETTINGS }
}

export async function saveShopSettings(s: ShopSettings): Promise<void> {
  await AsyncStorage.setItem(SHOP_SETTINGS_KEY, JSON.stringify(s))
}

// ─── Module-level sub-components (NEVER defined inside SettingsScreen) ────────
// Defining components inside a parent component causes React to treat them as
// new types every render, unmounting and remounting TextInput → keyboard closes.

type UpdateFn = (key: keyof ShopSettings, value: string | boolean) => void

const SectionHeader = ({ icon, title }: { icon: string; title: string }) => (
  <View style={styles.sectionHeader}>
    <View style={styles.sectionIconBox}>
      <Ionicons name={icon as any} size={16} color="#007AFF" />
    </View>
    <Text style={styles.sectionTitle}>{title}</Text>
  </View>
)

const Field = ({
  label,
  value,
  fieldKey,
  update,
  placeholder,
  keyboardType,
  maxLength,
  autoCapitalize,
}: {
  label: string
  value: string
  fieldKey: keyof ShopSettings
  update: UpdateFn
  placeholder?: string
  keyboardType?: 'default' | 'phone-pad' | 'numeric' | 'email-address'
  maxLength?: number
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'
}) => (
  <View style={styles.fieldRow}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={styles.fieldInput}
      value={value}
      onChangeText={t => update(fieldKey, fieldKey === 'billPrefix' ? t.toUpperCase() : t)}
      placeholder={placeholder}
      placeholderTextColor="#C7C7CC"
      keyboardType={keyboardType ?? 'default'}
      maxLength={maxLength}
      autoCapitalize={autoCapitalize ?? 'sentences'}
      autoCorrect={false}
    />
  </View>
)

const Toggle = ({
  label,
  sub,
  fieldKey,
  value,
  update,
}: {
  label: string
  sub: string
  fieldKey: keyof ShopSettings
  value: boolean
  update: UpdateFn
}) => (
  <View style={styles.toggleRow}>
    <View style={styles.toggleInfo}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Text style={styles.toggleSub}>{sub}</Text>
    </View>
    <Switch
      value={value}
      onValueChange={v => update(fieldKey, v)}
      trackColor={{ false: '#D1D1D6', true: '#34C759' }}
      thumbColor="#FFFFFF"
    />
  </View>
)

// ─── Main component ───────────────────────────────────────────────────────────

type HealthStatus = 'unknown' | 'checking' | 'ok' | 'error'

export default function SettingsScreen() {
  const [settings, setSettings] = useState<ShopSettings>({ ...DEFAULT_SETTINGS })
  const [saved, setSaved] = useState(false)
  const [health, setHealth] = useState<HealthStatus>('unknown')
  const [healthMsg, setHealthMsg] = useState('')

  useEffect(() => {
    loadShopSettings().then(s => setSettings(s))
  }, [])

  const update: UpdateFn = (key, value) => {
    setSaved(false)
    setSettings(prev => ({ ...prev, [key]: value }))
  }

  const handleSave = async () => {
    if (!settings.shopName.trim()) {
      Toast.show({ type: 'error', text1: 'Shop name cannot be empty' })
      return
    }
    try {
      await saveShopSettings(settings)
      setSaved(true)
      Toast.show({ type: 'success', text1: '✅ Settings saved', text2: 'Changes will apply to new bills' })
    } catch {
      Toast.show({ type: 'error', text1: 'Could not save settings' })
    }
  }

  const handleReset = () => {
    Alert.alert('Reset to Defaults', 'This will restore all default shop settings.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: async () => {
          setSettings({ ...DEFAULT_SETTINGS })
          await saveShopSettings({ ...DEFAULT_SETTINGS })
          setSaved(true)
          Toast.show({ type: 'info', text1: 'Settings reset to defaults' })
        },
      },
    ])
  }

  const checkApiHealth = async () => {
    setHealth('checking')
    setHealthMsg('')
    try {
      const res = await checkHealth()
      if (res.status === 'ok') {
        setHealth('ok')
        setHealthMsg('Backend is online and database is connected.')
      } else {
        setHealth('error')
        setHealthMsg(res.error || 'Backend degraded')
      }
    } catch (e: any) {
      setHealth('error')
      setHealthMsg(e?.message || 'Could not reach backend')
    }
  }

  const healthBg = health === 'ok' ? '#E8F8EF' : health === 'error' ? '#FFF0F0' : '#F2F2F7'
  const healthIconColor = health === 'ok' ? '#30B566' : health === 'error' ? '#FF3B30' : '#8E8E93'
  const healthIconName =
    health === 'ok' ? 'checkmark-circle' : health === 'error' ? 'close-circle' : 'radio-button-off'

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.headerTitle}>Settings</Text>
              <Text style={styles.headerSub}>Shop configuration</Text>
            </View>
            {saved && (
              <View style={styles.savedBadge}>
                <Ionicons name="checkmark-circle" size={14} color="#30B566" />
                <Text style={styles.savedText}>Saved</Text>
              </View>
            )}
          </View>

          {/* Shop Info */}
          <View style={styles.card}>
            <SectionHeader icon="storefront-outline" title="Shop Information" />
            <Field label="Shop Name *" value={settings.shopName} fieldKey="shopName" update={update}
              placeholder="RAJSHREE COLLECTION" maxLength={40} autoCapitalize="characters" />
            <Field label="Sub Name / Brand" value={settings.shopSubName} fieldKey="shopSubName" update={update}
              placeholder="JAY SHREE SETHJI" maxLength={40} />
            <Field label="Address" value={settings.shopAddress} fieldKey="shopAddress" update={update}
              placeholder="Main Road, City" maxLength={60} />
            <Field label="Phone" value={settings.shopPhone} fieldKey="shopPhone" update={update}
              placeholder="9999999999" keyboardType="phone-pad" maxLength={20} autoCapitalize="none" />
            <Field label="Phone 2 (optional)" value={settings.shopPhone2} fieldKey="shopPhone2" update={update}
              placeholder="9999999999" keyboardType="phone-pad" maxLength={20} autoCapitalize="none" />
          </View>

          {/* Footer Lines */}
          <View style={styles.card}>
            <SectionHeader icon="text-outline" title="Bill Footer Lines" />
            <Text style={styles.cardHint}>These lines print at the bottom of every bill.</Text>
            <Field label="Footer Line 1" value={settings.footerLine1} fieldKey="footerLine1" update={update}
              placeholder="Kids Wear | Women's Wear" maxLength={50} />
            <Field label="Footer Line 2" value={settings.footerLine2} fieldKey="footerLine2" update={update}
              placeholder="Jewellery | Perfumes" maxLength={50} />
            <Field label="Footer Line 3" value={settings.footerLine3} fieldKey="footerLine3" update={update}
              placeholder="A Complete Family Store" maxLength={50} />
          </View>

          {/* Bill Options */}
          <View style={styles.card}>
            <SectionHeader icon="options-outline" title="Bill Options" />
            <Toggle label="Show MRP" sub="Include MRP column on printed & preview bills"
              fieldKey="showMrp" value={settings.showMrp} update={update} />
            <View style={styles.divider} />
            <Toggle label="Show Discount" sub="Show discount amount saved by customer"
              fieldKey="showDiscount" value={settings.showDiscount} update={update} />
            <View style={styles.divider} />
            <Field label="Bill Prefix" value={settings.billPrefix} fieldKey="billPrefix" update={update}
              placeholder="INV" maxLength={6} autoCapitalize="characters" />
          </View>

          {/* API Health */}
          <View style={styles.card}>
            <SectionHeader icon="server-outline" title="API Health" />
            <TouchableOpacity style={styles.checkBtn} onPress={checkApiHealth} disabled={health === 'checking'}>
              {health === 'checking'
                ? <ActivityIndicator size="small" color="#FFFFFF" />
                : <Ionicons name="pulse-outline" size={18} color="#FFFFFF" />
              }
              <Text style={styles.checkBtnText}>
                {health === 'checking' ? 'Checking…' : 'Check Connection'}
              </Text>
            </TouchableOpacity>
            {health !== 'unknown' && health !== 'checking' && (
              <View style={[styles.healthResult, { backgroundColor: healthBg }]}>
                <Ionicons name={healthIconName as any} size={20} color={healthIconColor} />
                <Text style={[styles.healthText, { color: healthIconColor }]}>{healthMsg}</Text>
              </View>
            )}
          </View>

          {/* Save / Reset */}
          <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
            <Ionicons name="save-outline" size={20} color="#FFFFFF" />
            <Text style={styles.saveBtnText}>Save Settings</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.resetBtn} onPress={handleReset}>
            <Ionicons name="refresh-outline" size={18} color="#FF3B30" />
            <Text style={styles.resetBtnText}>Reset to Defaults</Text>
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F2F2F7' },
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 },

  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#1C1C1E', letterSpacing: -0.5 },
  headerSub: { fontSize: 12, color: '#8E8E93', marginTop: 2 },
  savedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#E8F8EF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
  },
  savedText: { fontSize: 13, fontWeight: '600', color: '#30B566' },

  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18, marginBottom: 16 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  sectionIconBox: {
    width: 30, height: 30, borderRadius: 9,
    backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1C1C1E' },
  cardHint: { fontSize: 12, color: '#8E8E93', marginBottom: 14, marginTop: -8 },

  fieldRow: { marginBottom: 14 },
  fieldLabel: {
    fontSize: 12, fontWeight: '600', color: '#6E6E73',
    marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5,
  },
  fieldInput: {
    backgroundColor: '#F2F2F7', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, color: '#1C1C1E',
  },

  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  toggleInfo: { flex: 1, paddingRight: 16 },
  toggleLabel: { fontSize: 14, fontWeight: '600', color: '#1C1C1E', marginBottom: 2 },
  toggleSub: { fontSize: 12, color: '#8E8E93' },

  divider: { height: 1, backgroundColor: '#F2F2F7', marginVertical: 12 },

  checkBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#007AFF', borderRadius: 12, paddingVertical: 12, gap: 8,
  },
  checkBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  healthResult: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: 10, padding: 12, marginTop: 12,
  },
  healthText: { fontSize: 13, fontWeight: '500', flex: 1 },

  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#007AFF', borderRadius: 16, paddingVertical: 16, gap: 8, marginBottom: 12,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  resetBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFF0F0', borderRadius: 16, paddingVertical: 14, gap: 8,
  },
  resetBtnText: { color: '#FF3B30', fontSize: 15, fontWeight: '600' },
})
