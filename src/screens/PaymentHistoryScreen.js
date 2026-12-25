import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  EmptyState,
  FilterChipRow,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  getAllTenants,
  getAvailableRentMonths,
  getPaymentHistory,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  formatBillingMonthLabel,
  formatINR,
  formatShortDate,
} from '../utils/formatters';
import { RENT_PAYMENT_METHODS } from '../utils/validators';

const METHOD_FILTERS = ['All', ...RENT_PAYMENT_METHODS];

/**
 * Chronological rent payment transaction history screen filterable by
 * tenant, billing month/year, payment method, and text search.
 */
export default function PaymentHistoryScreen({ navigation, route }) {
  const initialTenantId = route?.params?.tenantId || '';
  const initialBillingMonth = route?.params?.billingMonth || '';

  const [selectedTenantId, setSelectedTenantId] = useState(initialTenantId);
  const [selectedMonth, setSelectedMonth] = useState(initialBillingMonth);
  const [selectedMethod, setSelectedMethod] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [months, setMonths] = useState([]);

  const [tenantModalVisible, setTenantModalVisible] = useState(false);
  const [monthModalVisible, setMonthModalVisible] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const seqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filterRef = useRef({
    selectedTenantId,
    selectedMonth,
    selectedMethod,
    searchQuery,
  });
  filterRef.current = {
    selectedTenantId,
    selectedMonth,
    selectedMethod,
    searchQuery,
  };

  const loadData = useCallback(
    async (
      {
        tenantId = filterRef.current.selectedTenantId,
        billingMonth = filterRef.current.selectedMonth,
        paymentMethod = filterRef.current.selectedMethod,
        query = filterRef.current.searchQuery,
        isRefresh = false,
      } = {}
    ) => {
      const seq = ++seqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const [historyRows, tenantRows, monthList] = await Promise.all([
          getPaymentHistory({
            tenantId,
            billingMonth,
            paymentMethod,
            query,
          }),
          getAllTenants(),
          getAvailableRentMonths(),
        ]);

        if (seq === seqRef.current) {
          hasLoadedRef.current = true;
          setTransactions(historyRows);
          setTenants(tenantRows);
          setMonths(monthList);
        }
      } catch (error) {
        if (seq === seqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load payment history from SQLite database.'
          );
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    loadData();
  }, [selectedTenantId, selectedMonth, selectedMethod, searchQuery, loadData]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadData();
    });
    return unsubscribe;
  }, [navigation, loadData]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const selectedTenantLabel = useMemo(() => {
    if (!selectedTenantId) return 'All Tenants';
    const match = tenants.find((t) => t.id === selectedTenantId);
    return match?.fullName || route?.params?.tenantName || 'Selected Tenant';
  }, [selectedTenantId, tenants, route?.params?.tenantName]);

  const selectedMonthLabel = useMemo(() => {
    if (!selectedMonth) return 'All Months';
    return formatBillingMonthLabel(selectedMonth);
  }, [selectedMonth]);

  const totalCollectedFiltered = useMemo(
    () => transactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0),
    [transactions]
  );

  const hasActiveFilters = Boolean(
    selectedTenantId || selectedMonth || selectedMethod !== 'All' || searchQuery.trim()
  );

  const resetFilters = () => {
    setSelectedTenantId('');
    setSelectedMonth('');
    setSelectedMethod('All');
    setSearchQuery('');
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Payment History"
        subtitle="Verified INR Receipts & Ledger"
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() => navigation?.navigate(STACK_ROUTES.RECORD_PAYMENT)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Record Rent Payment"
          >
            <Ionicons name="add-outline" size={20} color={COLORS.white} />
            <Text style={styles.headerAddText}>Pay</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData({ isRefresh: true })}
            colors={[COLORS.primaryNavy]}
            tintColor={COLORS.primaryNavy}
          />
        }
      >
        {errorMessage ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <TouchableOpacity onPress={() => loadData()}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Tenant & Month Selector Filters */}
        <View style={styles.pickerRow}>
          <TouchableOpacity
            style={styles.filterPicker}
            onPress={() => setTenantModalVisible(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Filter payment history by tenant"
          >
            <Ionicons name="person-outline" size={16} color={COLORS.primaryNavy} />
            <Text style={styles.filterPickerText} numberOfLines={1}>
              {selectedTenantLabel}
            </Text>
            <Ionicons name="chevron-down" size={16} color={COLORS.secondaryText} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.filterPicker}
            onPress={() => setMonthModalVisible(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Filter payment history by rent month"
          >
            <Ionicons name="calendar-outline" size={16} color={COLORS.primaryNavy} />
            <Text style={styles.filterPickerText} numberOfLines={1}>
              {selectedMonthLabel}
            </Text>
            <Ionicons name="chevron-down" size={16} color={COLORS.secondaryText} />
          </TouchableOpacity>
        </View>

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search tenant, flat, receipt no., or reference..."
          style={styles.searchBar}
        />

        <FilterChipRow
          options={METHOD_FILTERS}
          selectedValue={selectedMethod}
          onSelect={setSelectedMethod}
          scrollable
        />

        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>Transactions</Text>
            <Text style={styles.summaryValue}>{transactions.length}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>Total Received</Text>
            <Text style={[styles.summaryValue, styles.emeraldText]}>
              {formatINR(totalCollectedFiltered)}
            </Text>
          </View>
        </View>

        <SectionHeader
          title="Transaction Ledger"
          subtitle={`${transactions.length} ${
            transactions.length === 1 ? 'payment' : 'payments'
          }`}
          actionLabel={hasActiveFilters ? 'Reset' : 'PDF Receipts'}
          onActionPress={
            hasActiveFilters
              ? resetFilters
              : () =>
                  navigation?.navigate(STACK_ROUTES.RECEIPT_HISTORY, {
                    tenantId: selectedTenantId,
                    billingMonth: selectedMonth,
                  })
          }
        />

        {loading && !refreshing ? (
          <LoadingIndicator message="Loading payment transactions..." />
        ) : transactions.length > 0 ? (
          transactions.map((tx) => (
            <TouchableOpacity
              key={tx.id}
              style={styles.txCard}
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.PAYMENT_DETAILS, {
                  transactionId: tx.id,
                  rentRecordId: tx.rentRecordId,
                })
              }
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`Transaction ${tx.tenantName} ${formatINR(tx.amount)}`}
            >
              <View style={styles.txTop}>
                <View style={styles.txHeaderCopy}>
                  <Text style={styles.txTenant}>{tx.tenantName}</Text>
                  <Text style={styles.txProperty}>
                    {tx.propertyName} • Flat {tx.flatNumber}
                  </Text>
                </View>
                <View style={styles.txRight}>
                  <Text style={styles.txAmount}>{formatINR(tx.amount)}</Text>
                  <StatusBadge status="Paid" label="PAID" size="sm" />
                </View>
              </View>

              <View style={styles.txMetaBar}>
                <View style={styles.metaChip}>
                  <Ionicons name="calendar-outline" size={13} color={COLORS.primaryNavy} />
                  <Text style={styles.metaChipText}>{tx.monthLabel}</Text>
                </View>
                <View style={styles.metaChip}>
                  <Ionicons name="card-outline" size={13} color={COLORS.primaryNavy} />
                  <Text style={styles.metaChipText}>{tx.paymentMethod}</Text>
                </View>
                <Text style={styles.txDateText}>{formatShortDate(tx.paymentDate)}</Text>
              </View>

              {tx.transactionReference || tx.receiptNumber ? (
                <View style={styles.refFooter}>
                  <Text style={styles.refText} numberOfLines={1}>
                    {tx.receiptNumber ? `Receipt: ${tx.receiptNumber}` : ''}
                    {tx.receiptNumber && tx.transactionReference ? '  •  ' : ''}
                    {tx.transactionReference ? `Ref: ${tx.transactionReference}` : ''}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ))
        ) : hasActiveFilters ? (
          <EmptyState
            iconName="search"
            title="No matching transactions"
            description="No rent payment transactions match the selected tenant, month, or search filter."
            actionLabel="Reset Filters"
            onActionPress={resetFilters}
          />
        ) : (
          <EmptyState
            iconName="receipt-outline"
            title="No payment transactions yet"
            description="Recorded UPI, Cash, and Bank Transfer rent receipts will appear here in chronological order."
            actionLabel="Record Payment"
            onActionPress={() => navigation?.navigate(STACK_ROUTES.RECORD_PAYMENT)}
          />
        )}
      </ScrollView>

      {/* Tenant Filter Modal */}
      <Modal
        visible={tenantModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTenantModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter by Tenant</Text>
              <TouchableOpacity onPress={() => setTenantModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.primaryNavy} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.modalOption,
                  !selectedTenantId ? styles.modalOptionActive : null,
                ]}
                onPress={() => {
                  setSelectedTenantId('');
                  setTenantModalVisible(false);
                }}
              >
                <Text style={styles.modalOptionTitle}>All Tenants</Text>
                {!selectedTenantId ? (
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.secondaryEmerald} />
                ) : null}
              </TouchableOpacity>

              {tenants.map((t) => {
                const selected = selectedTenantId === t.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.modalOption,
                      selected ? styles.modalOptionActive : null,
                    ]}
                    onPress={() => {
                      setSelectedTenantId(t.id);
                      setTenantModalVisible(false);
                    }}
                  >
                    <View>
                      <Text style={styles.modalOptionTitle}>{t.fullName}</Text>
                      <Text style={styles.modalOptionSub}>
                        {t.propertyName ? `${t.propertyName} • Flat ${t.flatNumber}` : t.mobile}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={COLORS.secondaryEmerald}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Month Filter Modal */}
      <Modal
        visible={monthModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMonthModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter by Rent Month</Text>
              <TouchableOpacity onPress={() => setMonthModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.primaryNavy} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.modalOption,
                  !selectedMonth ? styles.modalOptionActive : null,
                ]}
                onPress={() => {
                  setSelectedMonth('');
                  setMonthModalVisible(false);
                }}
              >
                <Text style={styles.modalOptionTitle}>All Months</Text>
                {!selectedMonth ? (
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.secondaryEmerald} />
                ) : null}
              </TouchableOpacity>

              {months.map((m) => {
                const selected = selectedMonth === m;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[
                      styles.modalOption,
                      selected ? styles.modalOptionActive : null,
                    ]}
                    onPress={() => {
                      setSelectedMonth(m);
                      setMonthModalVisible(false);
                    }}
                  >
                    <Text style={styles.modalOptionTitle}>
                      {formatBillingMonthLabel(m)} ({m})
                    </Text>
                    {selected ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={COLORS.secondaryEmerald}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    flex: 1,
  },
  retryText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  pickerRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  filterPicker: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.XS + 2,
  },
  filterPickerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
  searchBar: {
    marginBottom: SPACING.MD,
  },
  summaryCard: {
    ...COMPONENT_STYLES.whiteCard,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.XL,
    paddingVertical: SPACING.MD,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: COLORS.divider,
  },
  summaryLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  summaryValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 17,
    color: COLORS.primaryNavy,
  },
  emeraldText: {
    color: COLORS.success,
  },
  txCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  txTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  txHeaderCopy: {
    flex: 1,
  },
  txTenant: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  txProperty: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
    gap: SPACING.XS,
  },
  txAmount: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 17,
    color: COLORS.success,
  },
  txMetaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.SM + 2,
    gap: SPACING.SM,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.SM,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  metaChipText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  txDateText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginLeft: 'auto',
  },
  refFooter: {
    marginTop: SPACING.SM,
    paddingTop: SPACING.XS + 2,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  refText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 43, 74, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.container,
    borderTopRightRadius: RADIUS.container,
    paddingHorizontal: SPACING.XL,
    paddingTop: SPACING.LG,
    paddingBottom: SPACING.XXL,
    maxHeight: '72%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.MD,
    paddingHorizontal: SPACING.MD,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.SM,
  },
  modalOptionActive: {
    borderColor: COLORS.secondaryEmerald,
    backgroundColor: COLORS.secondaryEmeraldSoft,
  },
  modalOptionTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  modalOptionSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
});
