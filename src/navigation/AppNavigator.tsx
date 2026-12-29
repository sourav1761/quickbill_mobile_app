import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import HomeScreen from '../screens/HomeScreen';
import NewBillScreen from '../screens/NewBillScreen';
import BillHistoryScreen from '../screens/BillHistoryScreen';
import ProductsScreen from '../screens/ProductsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import BillPreviewScreen from '../screens/BillPreviewScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// ─── Tab config ───────────────────────────────────────────────────────────────

const TAB_CONFIG: Record<
  string,
  { icon: string; iconActive: string; label: string; color: string }
> = {
  Home: {
    icon: 'home-outline',
    iconActive: 'home',
    label: 'Home',
    color: '#007AFF',
  },
  'New Bill': {
    icon: 'add-circle-outline',
    iconActive: 'add-circle',
    label: 'New Bill',
    color: '#007AFF', // handled separately as FAB style
  },
  History: {
    icon: 'receipt-outline',
    iconActive: 'receipt',
    label: 'History',
    color: '#FF9500',
  },
  Products: {
    icon: 'cube-outline',
    iconActive: 'cube',
    label: 'Products',
    color: '#30B566',
  },
  Settings: {
    icon: 'settings-outline',
    iconActive: 'settings',
    label: 'Settings',
    color: '#AF52DE',
  },
};

// ─── Custom Tab Bar ───────────────────────────────────────────────────────────

function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const cfg = TAB_CONFIG[route.name] ?? {
          icon: 'ellipse-outline',
          iconActive: 'ellipse',
          label: route.name,
          color: '#007AFF',
        };
        const isFocused = state.index === index;
        const isNewBill = route.name === 'New Bill';

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        if (isNewBill) {
          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={styles.fabTab}
              activeOpacity={0.85}
            >
              <View style={styles.fabBtn}>
                <Ionicons name="add" size={30} color="#FFFFFF" />
              </View>
              <Text style={styles.fabLabel}>New Bill</Text>
            </TouchableOpacity>
          );
        }

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={styles.tabItem}
            activeOpacity={0.7}
          >
            <View style={[styles.tabIconWrap, isFocused && { backgroundColor: cfg.color + '18' }]}>
              <Ionicons
                name={(isFocused ? cfg.iconActive : cfg.icon) as any}
                size={22}
                color={isFocused ? cfg.color : '#8E8E93'}
              />
            </View>
            <Text style={[styles.tabLabel, isFocused && { color: cfg.color }]}>
              {cfg.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── Main Tabs ────────────────────────────────────────────────────────────────

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="History" component={BillHistoryScreen} />
      <Tab.Screen name="New Bill" component={NewBillScreen} />
      <Tab.Screen name="Products" component={ProductsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

// ─── App Navigator ────────────────────────────────────────────────────────────

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="BillPreview" component={BillPreviewScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F0F0F5',
    paddingTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 12,
  },

  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  tabIconWrap: {
    width: 42,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#8E8E93',
    marginBottom: 2,
  },

  // Center FAB-style New Bill button
  fabTab: {
    flex: 1,
    alignItems: 'center',
    marginTop: -20,
    gap: 4,
  },
  fabBtn: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  fabLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#007AFF',
    marginBottom: 2,
  },
});
