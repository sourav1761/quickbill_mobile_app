import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';

import HomeScreen from '../screens/HomeScreen';
import NewBillScreen from '../screens/NewBillScreen';
import BillHistoryScreen from '../screens/BillHistoryScreen';
import ProductsScreen from '../screens/ProductsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import BillPreviewScreen from '../screens/BillPreviewScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

type TabIconProps = { focused: boolean; color: string; size: number };

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#007AFF',
        tabBarInactiveTintColor: '#8E8E93',
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E5E5EA',
          height: 65,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarIcon: ({ focused, color, size }: TabIconProps) => {
          const icons: Record<string, [string, string]> = {
            Home: ['home', 'home-outline'],
            'New Bill': ['add-circle', 'add-circle-outline'],
            History: ['receipt', 'receipt-outline'],
            Products: ['cube', 'cube-outline'],
            Settings: ['settings', 'settings-outline'],
          };
          const [activeIcon, inactiveIcon] = icons[route.name] ?? ['ellipse', 'ellipse-outline'];
          return (
            <Ionicons
              name={focused ? activeIcon : inactiveIcon}
              size={size}
              color={color}
            />
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="New Bill" component={NewBillScreen} />
      <Tab.Screen name="History" component={BillHistoryScreen} />
      <Tab.Screen name="Products" component={ProductsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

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
