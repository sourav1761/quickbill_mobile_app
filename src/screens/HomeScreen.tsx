import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';

const HomeScreen = () => {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F2F2F7" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>WELCOME BACK</Text>
            <Text style={styles.title}>QuickBill</Text>
          </View>

          <View style={styles.profileButton}>
            <Ionicons name="person-outline" size={23} color="#1C1C1E" />
          </View>
        </View>

        {/* Sales Card */}
        <View style={styles.salesCard}>
          <View style={styles.salesTopRow}>
            <Text style={styles.salesLabel}>TODAY'S SALES</Text>
            <View style={styles.todayBadge}>
              <Text style={styles.todayText}>Today</Text>
              <Ionicons name="chevron-down" size={13} color="#FFFFFF" />
            </View>
          </View>

          <Text style={styles.salesAmount}>? 12,450.00</Text>

          <View style={styles.salesBottom}>
            <View style={styles.salesIcon}>
              <Ionicons name="trending-up" size={17} color="#FFFFFF" />
            </View>
            <Text style={styles.salesNote}>Your sales overview</Text>
          </View>

          <View style={styles.decorCircle} />
          <View style={styles.decorCircleSmall} />
        </View>

        {/* Statistics */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={styles.statIconBlue}>
              <Ionicons name="receipt-outline" size={20} color="#007AFF" />
            </View>
            <Text style={styles.statValue}>24</Text>
            <Text style={styles.statLabel}>Total Bills</Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconGreen}>
              <Ionicons name="wallet-outline" size={20} color="#30B566" />
            </View>
            <Text style={styles.statValue}>?519</Text>
            <Text style={styles.statLabel}>Average Bill</Text>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
        </View>

        <View style={styles.actionsRow}>
          <View style={styles.actionCard}>
            <View style={[styles.actionIcon, { backgroundColor: '#E8F1FF' }]}>
              <Ionicons name="add-circle-outline" size={26} color="#007AFF" />
            </View>
            <Text style={styles.actionTitle}>New Bill</Text>
            <Text style={styles.actionSubtitle}>Create invoice</Text>
          </View>

          <View style={styles.actionCard}>
            <View style={[styles.actionIcon, { backgroundColor: '#E8F8EF' }]}>
              <Ionicons name="cube-outline" size={26} color="#30B566" />
            </View>
            <Text style={styles.actionTitle}>Products</Text>
            <Text style={styles.actionSubtitle}>View inventory</Text>
          </View>
        </View>

        {/* Recent Bills */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Bills</Text>
          <Text style={styles.seeAll}>See All</Text>
        </View>

        <View style={styles.recentCard}>
          <View style={styles.billIcon}>
            <Ionicons name="receipt-outline" size={21} color="#007AFF" />
          </View>

          <View style={styles.billInfo}>
            <Text style={styles.billName}>Bill #1001</Text>
            <Text style={styles.billDate}>Today, 10:30 AM</Text>
          </View>

          <View style={styles.billAmountContainer}>
            <Text style={styles.billAmount}>?850.00</Text>
            <Text style={styles.paidStatus}>Paid</Text>
          </View>
        </View>

        <View style={styles.recentCard}>
          <View style={styles.billIcon}>
            <Ionicons name="receipt-outline" size={21} color="#007AFF" />
          </View>

          <View style={styles.billInfo}>
            <Text style={styles.billName}>Bill #1000</Text>
            <Text style={styles.billDate}>Today, 09:15 AM</Text>
          </View>

          <View style={styles.billAmountContainer}>
            <Text style={styles.billAmount}>?1,250.00</Text>
            <Text style={styles.paidStatus}>Paid</Text>
          </View>
        </View>

        <View style={styles.bottomSpace} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 25,
  },
  greeting: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#8E8E93',
    marginBottom: 5,
  },
  title: {
    fontSize: 29,
    fontWeight: '800',
    color: '#1C1C1E',
    letterSpacing: -0.8,
  },
  profileButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  salesCard: {
    backgroundColor: '#007AFF',
    borderRadius: 24,
    padding: 23,
    marginBottom: 18,
    overflow: 'hidden',
  },
  salesTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  salesLabel: {
    color: '#DCEBFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  todayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 4,
  },
  todayText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  salesAmount: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 20,
    marginBottom: 17,
  },
  salesBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  salesIcon: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  salesNote: {
    color: '#E5F0FF',
    fontSize: 12,
    fontWeight: '500',
  },
  decorCircle: {
    position: 'absolute',
    width: 155,
    height: 155,
    borderRadius: 78,
    backgroundColor: 'rgba(255,255,255,0.07)',
    right: -55,
    top: 35,
  },
  decorCircleSmall: {
    position: 'absolute',
    width: 95,
    height: 95,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.06)',
    right: 35,
    bottom: -55,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 13,
    marginBottom: 27,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
  },
  statIconBlue: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: '#E8F1FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  statIconGreen: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: '#E8F8EF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  statValue: {
    color: '#1C1C1E',
    fontSize: 23,
    fontWeight: '800',
    marginBottom: 4,
  },
  statLabel: {
    color: '#8E8E93',
    fontSize: 12,
    fontWeight: '500',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#1C1C1E',
    fontSize: 19,
    fontWeight: '750',
    letterSpacing: -0.3,
  },
  seeAll: {
    color: '#007AFF',
    fontSize: 13,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 13,
    marginBottom: 28,
  },
  actionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  actionTitle: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 5,
  },
  actionSubtitle: {
    color: '#8E8E93',
    fontSize: 11,
  },
  recentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 11,
  },
  billIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: '#E8F1FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  billInfo: {
    flex: 1,
  },
  billName: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 5,
  },
  billDate: {
    color: '#8E8E93',
    fontSize: 11,
  },
  billAmountContainer: {
    alignItems: 'flex-end',
  },
  billAmount: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 5,
  },
  paidStatus: {
    color: '#30B566',
    fontSize: 11,
    fontWeight: '600',
  },
  bottomSpace: {
    height: 20,
  },
});

export default HomeScreen;
