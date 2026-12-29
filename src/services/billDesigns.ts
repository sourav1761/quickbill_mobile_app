/**
 * billDesigns.ts
 *
 * Stores up to 3 named bill designs in AsyncStorage.
 * Each design is a full ShopSettings snapshot + a display name.
 * The active design index is also persisted so it survives restarts.
 */

import AsyncStorage from '@react-native-async-storage/async-storage'
import { DEFAULT_SETTINGS } from '../screens/SettingsScreen'
import type { ShopSettings } from '../screens/SettingsScreen'

export interface BillDesign {
  id: string          // 'design_1' | 'design_2'
  label: string       // user-visible name e.g. "Main Bill"
  settings: ShopSettings
}

const DESIGNS_KEY   = 'quickbill_designs_v1'
const ACTIVE_ID_KEY = 'quickbill_active_design_id'

const DEFAULT_DESIGN_1: BillDesign = {
  id: 'design_1',
  label: 'Design 1',
  settings: { ...DEFAULT_SETTINGS },
}
const DEFAULT_DESIGN_2: BillDesign = {
  id: 'design_2',
  label: 'Design 2',
  settings: { ...DEFAULT_SETTINGS },
}

export const DEFAULT_DESIGNS: BillDesign[] = [DEFAULT_DESIGN_1, DEFAULT_DESIGN_2]

export async function loadDesigns(): Promise<BillDesign[]> {
  try {
    const raw = await AsyncStorage.getItem(DESIGNS_KEY)
    if (raw) {
      const parsed: BillDesign[] = JSON.parse(raw)
      return parsed
        .filter(d => d.id === 'design_1' || d.id === 'design_2')
        .map(d => ({ ...d, settings: { ...DEFAULT_SETTINGS, ...d.settings } }))
    }
  } catch {}
  return [...DEFAULT_DESIGNS]
}

export async function saveDesigns(designs: BillDesign[]): Promise<void> {
  await AsyncStorage.setItem(DESIGNS_KEY, JSON.stringify(designs))
}

export async function loadActiveDesignId(): Promise<string> {
  try {
    const id = await AsyncStorage.getItem(ACTIVE_ID_KEY)
    return id || 'design_1'
  } catch {
    return 'design_1'
  }
}

export async function saveActiveDesignId(id: string): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_ID_KEY, id)
}
