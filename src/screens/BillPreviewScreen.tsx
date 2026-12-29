/**
 * BillPreviewScreen.tsx
 *
 * Visual bill preview — renders the bill exactly as it will print/share.
 * Reads ShopSettings from AsyncStorage for shop name, footer, MRP/discount toggles.
 * User can override shop details per-print (temporary override, does not save unless they tap "Save as Default").
 *
 * Navigation param: route.params.bill  (Bill object)
 */

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  Linking,
  Modal,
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
import { useNavigation, useRoute } from '@react-navigation/native'
import Toast from 'react-native-toast-message'

import { loadShopSettings, saveShopSettings, DEFAULT_SETTINGS } from './SettingsScreen'
import type { ShopSettings } from './SettingsScreen'
import type { Bill } from '../api'

// ─── helpers ──────────────────────────────────────────────────────────────────

function formatCurrency(n: number) {
  return '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatDate(iso: string) {
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch { return iso }
}
function formatTime(iso: string) {
  try {
    const d = new Date(iso)
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
  } catch { return '' }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function BillPreviewScreen() {
  const navigation = useNavigation<any>()
  const route = useRoute<any>()
  const bill: Bill = route.params?.bill

  const [settings, setSettings] = useState<ShopSettings>({ ...DEFAULT_SETTINGS })
  const [editModalVisible, setEditModalVisible] = useState(false)
  const [draftSettings, setDraftSettings] = useState<ShopSettings>({ ...DEFAULT_SETTINGS })
  const [whatsappNum, setWhatsappNum] = useState(bill?.whatsappNumber || '')

  useEffect(() => {
    loadShopSettings().then(s => {
      setSettings(s)
      setDraftSettings(s)
    })
  }, [])

  if (!bill) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Ionicons name="receipt-outline" size={50} color="#C7C7CC" />
          <Text style={styles.noDataText}>No bill data</Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // ── computed bill values ───────────────────────────────────────────────────

  const items = bill.items || []
  const subtotal = Number(bill.subtotal || 0)
  const discount = Number(bill.discount || 0)
  const total = Number(bill.total || 0)
  const totalQty = items.reduce((s, i) => s + Number(i.quantity || 1), 0)

  // ── WhatsApp message ───────────────────────────────────────────────────────
  // Uses fixed 32-char lines rendered in WhatsApp's monospace block (``` ```)
  // Every line is exactly padded to W chars so columns line up perfectly.

  const buildWhatsAppMessage = useCallback((s: ShopSettings): string => {
    const W = 32
    // centre a string in W chars
    const centre = (str: string) => {
      const t = str.substring(0, W)
      const pad = Math.max(0, Math.floor((W - t.length) / 2))
      return ' '.repeat(pad) + t
    }
    // left + right on same line, padded to exactly W chars
    const lr = (left: string, right: string) => {
      const gap = W - left.length - right.length
      return left + ' '.repeat(Math.max(1, gap)) + right
    }
    const sep  = '-'.repeat(W)
    const sep2 = '='.repeat(W)
    const date = formatDate(bill.createdAt)
    const time = formatTime(bill.createdAt)

    // Item rows — fixed columns inside W chars
    // ITEM(16) | QTY(3) | RCP(7) = 26  (no MRP)
    // ITEM(12) | MRP(6) | QTY(3) | RCP(7) = 28 (with MRP) — fits in 32 with spaces
    const buildItemRow = (name: string, mrp: string, qty: string, rcp: string): string => {
      if (s.showMrp) {
        const n = name.length > 13 ? name.substring(0, 12) + '.' : name.padEnd(13)
        return n + ' ' + mrp.padStart(5) + ' ' + qty.padStart(3) + ' ' + rcp.padStart(7)
      } else {
        const n = name.length > 18 ? name.substring(0, 17) + '.' : name.padEnd(18)
        return n + ' ' + qty.padStart(3) + ' ' + rcp.padStart(8)
      }
    }

    const headerRow = buildItemRow('ITEM', 'MRP', 'QTY', s.rcpLabel || 'RCP')
    const itemLines = items.map(item => {
      const qty   = Number(item.quantity || 1)
      const mrpV  = (Number(item.mrp || 0) * qty).toFixed(0)
      const rcpV  = (Number(item.sellingPrice || 0) * qty).toFixed(0)
      return buildItemRow(item.name || '', mrpV, String(qty), rcpV)
    }).join('\n')

    const phoneLines: string[] = []
    if (s.shopPhone && s.shopPhone2) {
      phoneLines.push(centre(s.shopPhone + '  |  ' + s.shopPhone2))
    } else if (s.shopPhone) {
      phoneLines.push(centre('Ph: ' + s.shopPhone))
    }

    const rows: string[] = [
      sep2,
      s.shopSubName ? centre(s.shopSubName) : null,
      centre(s.shopName),
      s.shopAddress ? centre(s.shopAddress) : null,
      ...phoneLines,
      sep2,
      lr('Bill No:', bill.billNumber),
      lr('Date:', date),
      lr('Time:', time),
      lr('Items:', String(totalQty)),
      sep,
      headerRow,
      sep,
      itemLines,
      sep,
      lr('Total MRP:', '₹' + subtotal.toFixed(0)),
      s.showDiscount && discount > 0 ? lr('Discount:', '-₹' + discount.toFixed(0)) : null,
      sep2,
      lr('PAYABLE:', '₹' + total.toFixed(0)),
      sep2,
      centre('THANK YOU! Visit Again'),
      sep,
      s.footerLine1 ? centre(s.footerLine1) : null,
      s.footerLine2 ? centre(s.footerLine2) : null,
      s.footerLine3 ? centre(s.footerLine3) : null,
      sep2,
    ].filter((l): l is string => l !== null)

    return '```\n' + rows.join('\n') + '\n```'
  }, [bill, items, subtotal, discount, total, totalQty])

  const openWhatsApp = () => {
    const phone = whatsappNum.replace(/\D/g, '')
    if (phone.length < 10) {
      Toast.show({ type: 'error', text1: 'Enter a valid WhatsApp number' })
      return
    }
    const msg = buildWhatsAppMessage(settings)
    const url = `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`
    Linking.openURL(url).catch(() => Toast.show({ type: 'error', text1: 'Could not open WhatsApp' }))
  }

  // ── edit modal handlers ────────────────────────────────────────────────────

  const openEditModal = () => {
    setDraftSettings({ ...settings })
    setEditModalVisible(true)
  }

  const applyDraftForNow = () => {
    setSettings({ ...draftSettings })
    setEditModalVisible(false)
    Toast.show({ type: 'success', text1: 'Preview updated', text2: 'Changes applied to this preview only' })
  }

  const applyAndSavePermanently = async () => {
    setSettings({ ...draftSettings })
    await saveShopSettings(draftSettings)
    setEditModalVisible(false)
    Toast.show({ type: 'success', text1: '✅ Saved permanently', text2: 'All future bills will use these settings' })
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  const DividerLine = ({ double }: { double?: boolean }) => (
    <Text style={[styles.dividerLine, double && styles.dividerDouble]}>
      {double ? '================================' : '--------------------------------'}
    </Text>
  )

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />

      {/* Top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color="#007AFF" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Bill Preview</Text>
        <TouchableOpacity style={styles.editBtn} onPress={openEditModal}>
          <Ionicons name="create-outline" size={18} color="#007AFF" />
          <Text style={styles.editBtnText}>Edit</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* ── BILL RECEIPT ─────────────────────────────────── */}
        <View style={styles.receipt}>

          {/* Header */}
          {settings.shopSubName ? (
            <Text style={styles.receiptSubName}>{settings.shopSubName}</Text>
          ) : null}
          <Text style={styles.receiptShopName}>{settings.shopName}</Text>
          {settings.shopAddress ? (
            <Text style={styles.receiptAddress}>{settings.shopAddress}</Text>
          ) : null}
          {settings.shopPhone ? (
            <Text style={styles.receiptAddress}>
              {settings.shopPhone && settings.shopPhone2
                ? settings.shopPhone + '  |  ' + settings.shopPhone2
                : 'Ph: ' + settings.shopPhone}
            </Text>
          ) : null}

          <DividerLine double />

          {/* Bill meta */}
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>Bill No: <Text style={styles.metaBold}>{bill.billNumber}</Text></Text>
            <Text style={styles.metaText}>{formatDate(bill.createdAt)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>Time: {formatTime(bill.createdAt)}</Text>
            <Text style={styles.metaText}>Items: {totalQty}</Text>
          </View>
          {bill.customerName ? (
            <Text style={styles.metaText}>Customer: {bill.customerName}</Text>
          ) : null}

          <DividerLine />

          {/* Column headers */}
          <View style={styles.tableRow}>
            <Text style={[styles.colItem, styles.colHeader]}>ITEM</Text>
            {settings.showMrp && <Text style={[styles.colMrp, styles.colHeader]}>MRP</Text>}
            <Text style={[styles.colQty, styles.colHeader]}>QTY</Text>
            <Text style={[styles.colRcp, styles.colHeader]}>{settings.rcpLabel || 'RCP'}</Text>
          </View>

          <DividerLine />

          {/* Items */}
          {items.map((item, i) => {
            const qty = Number(item.quantity || 1)
            const mrpTotal = Number(item.mrp || 0) * qty
            const rcpTotal = Number(item.sellingPrice || 0) * qty
            const itemDiscount = mrpTotal - rcpTotal

            return (
              <View key={i}>
                <View style={styles.tableRow}>
                  <View style={styles.colItem}>
                    <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                    {item.size && item.size !== '-' ? (
                      <Text style={styles.itemSize}>{item.size}</Text>
                    ) : null}
                  </View>
                  {settings.showMrp && (
                    <Text style={styles.colMrp}>{formatCurrency(mrpTotal)}</Text>
                  )}
                  <Text style={styles.colQty}>{qty}</Text>
                  <Text style={styles.colRcp}>{formatCurrency(rcpTotal)}</Text>
                </View>
                {settings.showDiscount && itemDiscount > 0 && (
                  <Text style={styles.itemDiscountLine}>  saved {formatCurrency(itemDiscount)}</Text>
                )}
                <View style={styles.itemSep} />
              </View>
            )
          })}

          <DividerLine />

          {/* Totals */}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total MRP</Text>
            <Text style={styles.totalValue}>{formatCurrency(subtotal)}</Text>
          </View>
          {settings.showDiscount && discount > 0 && (
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: '#30B566' }]}>You Save</Text>
              <Text style={[styles.totalValue, { color: '#30B566' }]}>{formatCurrency(discount)}</Text>
            </View>
          )}

          <DividerLine double />

          <View style={styles.totalRow}>
            <Text style={styles.payableLabel}>PAYABLE</Text>
            <Text style={styles.payableValue}>{formatCurrency(total)}</Text>
          </View>

          <DividerLine double />

          {/* Footer */}
          <Text style={styles.thankYou}>THANK YOU!</Text>
          <Text style={styles.visitAgain}>Visit Again</Text>

          <DividerLine />

          {settings.footerLine1 ? <Text style={styles.footerLine}>{settings.footerLine1}</Text> : null}
          {settings.footerLine2 ? <Text style={styles.footerLine}>{settings.footerLine2}</Text> : null}
          {settings.footerLine3 ? <Text style={styles.footerLine}>{settings.footerLine3}</Text> : null}

          <DividerLine double />
        </View>

        {/* ── WhatsApp section ──────────────────────────────── */}
        <View style={styles.actionCard}>
          <Text style={styles.actionCardTitle}>Send via WhatsApp</Text>
          <View style={styles.phoneRow}>
            <Ionicons name="logo-whatsapp" size={20} color="#25D366" />
            <TextInput
              style={styles.phoneInput}
              value={whatsappNum}
              onChangeText={setWhatsappNum}
              placeholder="Enter WhatsApp number"
              placeholderTextColor="#C7C7CC"
              keyboardType="phone-pad"
              maxLength={13}
            />
          </View>
          <TouchableOpacity style={styles.waBtn} onPress={openWhatsApp}>
            <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
            <Text style={styles.waBtnText}>Send Bill on WhatsApp</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>

      {/* ── Edit Settings Modal ───────────────────────────────── */}
      <Modal visible={editModalVisible} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setEditModalVisible(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Customize Bill</Text>
            <View style={{ width: 60 }} />
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>

            {/* Shop info */}
            <Text style={styles.modalSection}>Shop Details</Text>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Shop Name</Text>
              <TextInput
                style={styles.modalInput}
                value={draftSettings.shopName}
                onChangeText={t => setDraftSettings(d => ({ ...d, shopName: t }))}
                placeholder="Shop name"
                placeholderTextColor="#C7C7CC"
                maxLength={40}
              />
            </View>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Sub Name / Brand</Text>
              <TextInput
                style={styles.modalInput}
                value={draftSettings.shopSubName}
                onChangeText={t => setDraftSettings(d => ({ ...d, shopSubName: t }))}
                placeholder="Brand name"
                placeholderTextColor="#C7C7CC"
                maxLength={40}
              />
            </View>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Address</Text>
              <TextInput
                style={styles.modalInput}
                value={draftSettings.shopAddress}
                onChangeText={t => setDraftSettings(d => ({ ...d, shopAddress: t }))}
                placeholder="Shop address"
                placeholderTextColor="#C7C7CC"
                maxLength={60}
              />
            </View>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Phone</Text>
              <TextInput
                style={styles.modalInput}
                value={draftSettings.shopPhone}
                onChangeText={t => setDraftSettings(d => ({ ...d, shopPhone: t }))}
                placeholder="Phone number"
                placeholderTextColor="#C7C7CC"
                keyboardType="phone-pad"
                maxLength={20}
              />
            </View>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Phone 2 (optional)</Text>
              <TextInput
                style={styles.modalInput}
                value={draftSettings.shopPhone2}
                onChangeText={t => setDraftSettings(d => ({ ...d, shopPhone2: t }))}
                placeholder="Second phone number"
                placeholderTextColor="#C7C7CC"
                keyboardType="phone-pad"
                maxLength={20}
              />
            </View>

            {/* Footer */}
            <Text style={styles.modalSection}>Footer Lines</Text>

            {(['footerLine1', 'footerLine2', 'footerLine3'] as const).map((key, i) => (
              <View key={key} style={styles.modalField}>
                <Text style={styles.modalLabel}>Line {i + 1}</Text>
                <TextInput
                  style={styles.modalInput}
                  value={draftSettings[key]}
                  onChangeText={t => setDraftSettings(d => ({ ...d, [key]: t }))}
                  placeholder={`Footer line ${i + 1}`}
                  placeholderTextColor="#C7C7CC"
                  maxLength={50}
                />
              </View>
            ))}

            {/* Toggles */}
            <Text style={styles.modalSection}>Display Options</Text>

            <View style={styles.modalToggle}>
              <View style={styles.modalToggleInfo}>
                <Text style={styles.modalToggleLabel}>Show MRP</Text>
                <Text style={styles.modalToggleSub}>Include MRP column in bill</Text>
              </View>
              <Switch
                value={draftSettings.showMrp}
                onValueChange={v => setDraftSettings(d => ({ ...d, showMrp: v }))}
                trackColor={{ false: '#D1D1D6', true: '#34C759' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.modalToggle}>
              <View style={styles.modalToggleInfo}>
                <Text style={styles.modalToggleLabel}>Show Discount</Text>
                <Text style={styles.modalToggleSub}>Show savings on bill</Text>
              </View>
              <Switch
                value={draftSettings.showDiscount}
                onValueChange={v => setDraftSettings(d => ({ ...d, showDiscount: v }))}
                trackColor={{ false: '#D1D1D6', true: '#34C759' }}
                thumbColor="#FFFFFF"
              />
            </View>

            {/* Action buttons */}
            <TouchableOpacity style={styles.applyNowBtn} onPress={applyDraftForNow}>
              <Ionicons name="eye-outline" size={18} color="#007AFF" />
              <Text style={styles.applyNowText}>Apply to This Preview</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.saveDefaultBtn} onPress={applyAndSavePermanently}>
              <Ionicons name="save-outline" size={18} color="#FFFFFF" />
              <Text style={styles.saveDefaultText}>Save as Default for All Bills</Text>
            </TouchableOpacity>

            <View style={{ height: 30 }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const RECEIPT_FONT = Platform.OS === 'ios' ? 'Courier New' : 'monospace'

import { Platform } from 'react-native'

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F2F2F7' },
  scroll: { paddingHorizontal: 16, paddingTop: 10 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8F1FF', alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '700', color: '#1C1C1E' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#E8F1FF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  editBtnText: { fontSize: 14, fontWeight: '600', color: '#007AFF' },

  // Receipt card
  receipt: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, marginBottom: 16 },
  receiptSubName: { fontFamily: RECEIPT_FONT, fontSize: 13, fontWeight: '600', color: '#3A3A3C', textAlign: 'center', marginBottom: 2 },
  receiptShopName: { fontFamily: RECEIPT_FONT, fontSize: 16, fontWeight: '800', color: '#1C1C1E', textAlign: 'center', marginBottom: 3 },
  receiptAddress: { fontFamily: RECEIPT_FONT, fontSize: 12, color: '#6E6E73', textAlign: 'center', marginBottom: 1 },
  dividerLine: { fontFamily: RECEIPT_FONT, fontSize: 11, color: '#8E8E93', textAlign: 'center', marginVertical: 8, letterSpacing: -0.5 },
  dividerDouble: { fontWeight: '700', color: '#3A3A3C' },

  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  metaText: { fontFamily: RECEIPT_FONT, fontSize: 12, color: '#3A3A3C' },
  metaBold: { fontWeight: '700' },

  tableRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 2 },
  colItem: { flex: 1, paddingRight: 4 },
  colMrp: { width: 72, textAlign: 'right', fontFamily: RECEIPT_FONT, fontSize: 12, color: '#6E6E73' },
  colQty: { width: 36, textAlign: 'center', fontFamily: RECEIPT_FONT, fontSize: 12, color: '#3A3A3C' },
  colRcp: { width: 80, textAlign: 'right', fontFamily: RECEIPT_FONT, fontSize: 12, color: '#1C1C1E', fontWeight: '600' },
  colHeader: { fontWeight: '700', color: '#1C1C1E', fontSize: 11 },

  itemName: { fontFamily: RECEIPT_FONT, fontSize: 12, color: '#1C1C1E', fontWeight: '600' },
  itemSize: { fontFamily: RECEIPT_FONT, fontSize: 10, color: '#8E8E93' },
  itemDiscountLine: { fontFamily: RECEIPT_FONT, fontSize: 10, color: '#30B566', marginBottom: 2 },
  itemSep: { height: 1, backgroundColor: '#F2F2F7', marginVertical: 4 },

  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  totalLabel: { fontFamily: RECEIPT_FONT, fontSize: 13, color: '#6E6E73' },
  totalValue: { fontFamily: RECEIPT_FONT, fontSize: 13, color: '#1C1C1E', fontWeight: '600' },
  payableLabel: { fontFamily: RECEIPT_FONT, fontSize: 16, fontWeight: '800', color: '#1C1C1E' },
  payableValue: { fontFamily: RECEIPT_FONT, fontSize: 16, fontWeight: '800', color: '#007AFF' },

  thankYou: { fontFamily: RECEIPT_FONT, fontSize: 15, fontWeight: '800', color: '#1C1C1E', textAlign: 'center', marginVertical: 4 },
  visitAgain: { fontFamily: RECEIPT_FONT, fontSize: 12, color: '#6E6E73', textAlign: 'center', marginBottom: 6 },
  footerLine: { fontFamily: RECEIPT_FONT, fontSize: 11, color: '#6E6E73', textAlign: 'center', marginBottom: 2 },

  // Action card
  actionCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, marginBottom: 12 },
  actionCardTitle: { fontSize: 16, fontWeight: '700', color: '#1C1C1E', marginBottom: 14 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F2F2F7', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, gap: 10, marginBottom: 14 },
  phoneInput: { flex: 1, fontSize: 15, color: '#1C1C1E' },
  waBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#25D366', borderRadius: 12, paddingVertical: 14, gap: 8 },
  waBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  noDataText: { fontSize: 16, color: '#8E8E93' },
  backBtn: { backgroundColor: '#007AFF', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  backBtnText: { color: '#FFFFFF', fontWeight: '600' },

  // Modal
  modalSafe: { flex: 1, backgroundColor: '#F2F2F7' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E5E5EA' },
  modalCancel: { fontSize: 16, color: '#FF3B30', fontWeight: '500' },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#1C1C1E' },
  modalScroll: { paddingHorizontal: 20, paddingTop: 20 },
  modalSection: { fontSize: 13, fontWeight: '700', color: '#8E8E93', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12, marginTop: 8 },
  modalField: { marginBottom: 14 },
  modalLabel: { fontSize: 12, fontWeight: '600', color: '#6E6E73', marginBottom: 6 },
  modalInput: { backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#1C1C1E' },
  modalToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 12 },
  modalToggleInfo: { flex: 1, paddingRight: 16 },
  modalToggleLabel: { fontSize: 14, fontWeight: '600', color: '#1C1C1E' },
  modalToggleSub: { fontSize: 12, color: '#8E8E93', marginTop: 2 },
  applyNowBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#007AFF', borderRadius: 14, paddingVertical: 14, gap: 8, marginBottom: 12 },
  applyNowText: { fontSize: 15, fontWeight: '700', color: '#007AFF' },
  saveDefaultBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#007AFF', borderRadius: 14, paddingVertical: 14, gap: 8, marginBottom: 12 },
  saveDefaultText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
})
