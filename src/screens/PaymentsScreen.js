import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  DashboardCard,
  EmptyState,
  FilterChipRow,
  Header,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { PAYMENT_FILTERS } from '../utils/validators';

/**
 * Payment tracking tab screen displaying monthly INR summary cards,
 * filterable payment history, and navigation to RecordPayment / PaymentDetails.
 */
export default function PaymentsScreen({ navigation, route, payments, summary }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  const paymentList = useMemo(() => {
    if (Array.isArray(payments)) return payments;
    if (Array.isArray(route?.params?.payments)) return route.params.payments;
    return [];
  }, [payments, route?.params?.payments]);

  const stats = summary || route?.params?.summary || {
    expectedRent: 0,
    collectedRent: 0,
    pendingRent: 0,
    overdueRent: 0,
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPayments = useMemo(() => {
    return paymentList.filter((item) => {
      const status = String(item.status || 'Paid');
      const matchesFilter =
        activeFilter === 'All' ||
        status.toLowerCase() === activeFilter.toLowerCase();
      if (!matchesFilter) return false;
      if (!normalizedQuery) return true;

      return [
        item.tenantName,
        item.propertyName,
        item.flatNumber,
        item.billingMonth,
        item.paymentMethod,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery));
    });
  }, [paymentList, activeFilter, normalizedQuery]);

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Payments"
        subtitle="Monthly Rent & Collections"
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() => goTo(STACK_ROUTES.RECORD_PAYMENT)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Record Payment"
          >
            <Ionicons name="add-outline" size={20} color={COLORS.white} />
            <Text style={styles.headerAddText}>Record</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Payment Dashboard */}
        <View style={styles.statsGrid}>
          <DashboardCard
            title="Expected Rent"
            value={formatINR(stats.expectedRent)}
            subtitle="Monthly target"
            iconName="wallet-outline"
            style={styles.gridCard}
          />
          <DashboardCard
            title="Collected Rent"
            value={formatINR(stats.collectedRent)}
            subtitle="Received"
            iconName="cash-outline"
            iconColor={COLORS.success}
            iconBackgroundColor={COLORS.successSoft}
            style={styles.gridCard}
          />
        </View>

        <View style={styles.statsGrid}>
          <DashboardCard
            title="Pending Rent"
            value={formatINR(stats.pendingRent)}
            subtitle="Awaiting payment"
            iconName="time-outline"
            iconColor={COLORS.warning}
            iconBackgroundColor={COLORS.warningSoft}
            style={styles.gridCard}
          />
          <DashboardCard
            title="Overdue Rent"
            value={formatINR(stats.overdueRent)}
            subtitle="Past due date"
            iconName="alert-circle-outline"
            iconColor={COLORS.error}
            iconBackgroundColor={COLORS.errorSoft}
            style={styles.gridCard}
          />
        </View>

        <CustomButton
          title="Record Payment"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={() => goTo(STACK_ROUTES.RECORD_PAYMENT)}
          fullWidth
          style={styles.recordButton}
        />

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search tenant, property, flat, or billing month..."
          style={styles.searchBar}
        />

        <FilterChipRow
          options={PAYMENT_FILTERS}
          selectedValue={activeFilter}
          onSelect={setActiveFilter}
          scrollable
        />

        <SectionHeader
          title="Payment Records"
          subtitle={`${filteredPayments.length} ${
            filteredPayments.length === 1 ? 'record' : 'records'
          }`}
        />

        {filteredPayments.length > 0 ? (
          filteredPayments.map((item, idx) => (
            <TouchableOpacity
              key={item.id || `payment-${idx}`}
              style={styles.paymentCard}
              onPress={() => goTo(STACK_ROUTES.PAYMENT_DETAILS, { payment: item })}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`Payment for ${item.tenantName}`}
            >
              <View style={styles.cardTop}>
                <View style={styles.cardTitleWrap}>
                  <Text style={styles.tenantName}>{item.tenantName}</Text>
                  <Text style={styles.propertyMeta}>
                    {item.propertyName} • Flat {item.flatNumber}
                  </Text>
                </View>
                <StatusBadge status={item.status || 'Paid'} size="sm" />
              </View>

              <View style={styles.cardBottom}>
                <View>
                  <Text style={styles.metaLine}>
                    {item.billingMonth || 'Billing Month'} •{' '}
                    {item.paymentMethod || 'UPI'}
                  </Text>
                  <Text style={styles.dateLine}>
                    {formatShortDate(item.paymentDate)}
                  </Text>
                </View>
                <Text style={styles.amountText}>{formatINR(item.amount)}</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : paymentList.length === 0 ? (
          <>
            <EmptyState
              iconName="wallet-outline"
              title="No payments recorded yet"
              description="Rent collection history will appear here once SQLite payment storage is integrated."
              actionLabel="Record Payment"
              onActionPress={() => goTo(STACK_ROUTES.RECORD_PAYMENT)}
              style={styles.emptyCard}
            />

            <View style={styles.prototypeCard}>
              <View style={styles.prototypeHeader}>
                <Text style={styles.prototypeTitle}>Pre-Database UI Preview</Text>
                <StatusBadge status="In Progress" label="UI Prototype" size="sm" />
              </View>
              <Text style={styles.prototypeBody}>
                Inspect the Payment Details and Receipt Preview screen before SQLite
                payment integration.
              </Text>
              <CustomButton
                title="Preview Payment Details"
                variant="outlined"
                onPress={() =>
                  goTo(STACK_ROUTES.PAYMENT_DETAILS, { isPrototypePreview: true })
                }
                fullWidth
              />
            </View>
          </>
        ) : (
          <EmptyState
            iconName="search"
            title="No matching payments"
            description="No payment records match your search or status filter."
            actionLabel="Reset Filters"
            onActionPress={() => {
              setSearchQuery('');
              setActiveFilter('All');
            }}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  headerAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavy,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
  },
  headerAddText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.white,
    fontWeight: '700',
    marginLeft: 2,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  recordButton: {
    marginTop: SPACING.XS,
    marginBottom: SPACING.LG,
  },
  searchBar: {
    marginBottom: SPACING.MD,
  },
  paymentCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
    gap: SPACING.SM,
  },
  cardTitleWrap: {
    flex: 1,
  },
  tenantName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  propertyMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
  },
  metaLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  dateLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  amountText: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 18,
    color: COLORS.primaryNavy,
  },
  emptyCard: {
    marginBottom: SPACING.LG,
  },
  prototypeCard: {
    ...COMPONENT_STYLES.whiteCard,
    backgroundColor: COLORS.surfaceAlt,
    marginBottom: SPACING.XXL,
  },
  prototypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  prototypeTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  prototypeBody: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
});
