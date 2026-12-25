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
  CustomInput,
  DashboardCard,
  EmptyState,
  FilterChipRow,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  generateMonthlyRent,
  getDefaultRentDueDay,
  getOverdueRentRecords,
  getRentDashboardSummary,
  getRentRecords,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  formatBillingMonthLabel,
  formatINR,
  formatShortDate,
  getBillingMonthKey,
} from '../utils/formatters';
import { PAYMENT_FILTERS } from '../utils/validators';

const MONTH_OPTIONS = [
  { value: 1, label: 'Jan' },
  { value: 2, label: 'Feb' },
  { value: 3, label: 'Mar' },
  { value: 4, label: 'Apr' },
  { value: 5, label: 'May' },
  { value: 6, label: 'Jun' },
  { value: 7, label: 'Jul' },
  { value: 8, label: 'Aug' },
  { value: 9, label: 'Sep' },
  { value: 10, label: 'Oct' },
  { value: 11, label: 'Nov' },
  { value: 12, label: 'Dec' },
];

const DUE_DAY_PRESETS = [
  { value: '1', label: '1st' },
  { value: '5', label: '5th' },
  { value: '7', label: '7th' },
  { value: '10', label: '10th' },
  { value: '15', label: '15th' },
];

function getPreviousMonthKey(monthKey = '') {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  const base = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1))
    : new Date();
  const prev = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - 1, 1));
  return getBillingMonthKey(prev.getUTCFullYear(), prev.getUTCMonth() + 1);
}

/**
 * SQLite-backed Rent Management & Payments tab displaying monthly INR KPIs,
 * separate Overdue Rent alerts, monthly rent generation, and payment recording.
 */
export default function PaymentsScreen({ navigation, route, payments: propPayments, summary: propSummary }) {
  const controlledList = Array.isArray(propPayments)
    ? propPayments
    : Array.isArray(route?.params?.payments)
    ? route.params.payments
    : null;
  const isControlled = Array.isArray(controlledList);

  const nowDate = useMemo(() => new Date(), []);
  const currentMonthKey = useMemo(
    () => getBillingMonthKey(nowDate.getFullYear(), nowDate.getMonth() + 1),
    [nowDate]
  );
  const previousMonthKey = useMemo(
    () => getPreviousMonthKey(currentMonthKey),
    [currentMonthKey]
  );

  // Empty string selects "All Months"; defaults to Current Month
  const [selectedBillingMonth, setSelectedBillingMonth] = useState(currentMonthKey);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  const [rentRecords, setRentRecords] = useState(isControlled ? controlledList : []);
  const [overdueRecords, setOverdueRecords] = useState([]);
  const [stats, setStats] = useState(
    propSummary ||
      route?.params?.summary || {
        expectedRent: 0,
        collectedRent: 0,
        outstandingRent: 0,
        pendingRent: 0,
        overdueRent: 0,
        fullyPaidCount: 0,
        partiallyPaidCount: 0,
        unpaidCount: 0,
        overdueCount: 0,
      }
  );

  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  // Custom Month/Year picker modal state
  const [periodModalVisible, setPeriodModalVisible] = useState(false);
  const [pickerYear, setPickerYear] = useState(String(nowDate.getFullYear()));
  const [pickerMonth, setPickerMonth] = useState(nowDate.getMonth() + 1);

  // Generate Monthly Rent modal state
  const [generateModalVisible, setGenerateModalVisible] = useState(false);
  const [genYear, setGenYear] = useState(String(nowDate.getFullYear()));
  const [genMonth, setGenMonth] = useState(nowDate.getMonth() + 1);
  const [genDueDay, setGenDueDay] = useState('5');
  const [genError, setGenError] = useState('');
  const [generating, setGenerating] = useState(false);

  const seqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filterRef = useRef({ selectedBillingMonth, searchQuery, activeFilter });
  filterRef.current = { selectedBillingMonth, searchQuery, activeFilter };

  const loadRentData = useCallback(
    async (
      monthKey = filterRef.current.selectedBillingMonth,
      queryText = filterRef.current.searchQuery,
      statusFilter = filterRef.current.activeFilter,
      { isRefresh = false } = {}
    ) => {
      if (isControlled) {
        setLoading(false);
        return;
      }

      const seq = ++seqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const [rows, dashboardStats, overdueRows, defaultDay] = await Promise.all([
          getRentRecords({
            billingMonth: monthKey || undefined,
            query: queryText,
            status: statusFilter,
          }),
          getRentDashboardSummary({
            billingMonth: monthKey || undefined,
          }),
          getOverdueRentRecords({
            billingMonth: monthKey || undefined,
          }),
          getDefaultRentDueDay(),
        ]);

        if (seq === seqRef.current) {
          hasLoadedRef.current = true;
          setRentRecords(rows);
          setStats(dashboardStats);
          setOverdueRecords(overdueRows);
          if (!generateModalVisible) {
            setGenDueDay(String(defaultDay));
          }
        }
      } catch (error) {
        if (seq === seqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load monthly rent records from SQLite database.'
          );
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlled, generateModalVisible]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    if (!isControlled) {
      loadRentData(selectedBillingMonth, searchQuery, activeFilter);
    }
  }, [isControlled, selectedBillingMonth, searchQuery, activeFilter, loadRentData]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isControlled) {
        loadRentData();
      }
    });
    return unsubscribe;
  }, [navigation, isControlled, loadRentData]);

  const controlledFiltered = useMemo(() => {
    if (!isControlled) return [];
    const q = searchQuery.trim().toLowerCase();
    return controlledList.filter((item) => {
      const statusStr = String(item.status || 'Paid').toLowerCase();
      const filterLower = activeFilter.toLowerCase();
      const matchesStatus =
        activeFilter === 'All' ||
        statusStr === filterLower ||
        (filterLower === 'partial' && statusStr === 'partially paid') ||
        (filterLower === 'unpaid' && statusStr === 'pending');
      if (!matchesStatus) return false;
      if (!q) return true;
      return [
        item.tenantName,
        item.propertyName,
        item.flatNumber,
        item.billingMonth,
        item.paymentMethod,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [isControlled, controlledList, searchQuery, activeFilter]);

  const displayedRecords = isControlled ? controlledFiltered : rentRecords;

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  const openCustomPeriodPicker = () => {
    if (selectedBillingMonth) {
      const [y, m] = selectedBillingMonth.split('-');
      setPickerYear(y);
      setPickerMonth(Number(m));
    }
    setPeriodModalVisible(true);
  };

  const applyCustomPeriod = () => {
    const y = Number(pickerYear);
    if (!Number.isInteger(y) || y < 1950 || y > 2100) {
      return;
    }
    setSelectedBillingMonth(getBillingMonthKey(y, pickerMonth));
    setPeriodModalVisible(false);
  };

  const openGenerateModal = () => {
    setGenError('');
    if (selectedBillingMonth) {
      const [y, m] = selectedBillingMonth.split('-');
      setGenYear(y);
      setGenMonth(Number(m));
    } else {
      setGenYear(String(nowDate.getFullYear()));
      setGenMonth(nowDate.getMonth() + 1);
    }
    setGenerateModalVisible(true);
  };

  const handleGenerateMonthlyRent = async () => {
    if (generating) return;
    setGenError('');

    const yearNum = Number(genYear);
    const dayNum = Number(genDueDay);
    if (!Number.isInteger(yearNum) || yearNum < 1950 || yearNum > 2100) {
      setGenError('Enter a valid 4-digit year (e.g., 2026).');
      return;
    }
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
      setGenError('Due date day must be between 1 and 31.');
      return;
    }

    setGenerating(true);
    try {
      const result = await generateMonthlyRent({
        month: genMonth,
        year: yearNum,
        dueDay: dayNum,
      });

      setGenerateModalVisible(false);
      setSelectedBillingMonth(result.billingMonth);

      if (result.eligibleCount === 0) {
        setFeedbackMessage(
          `No active rental agreements found covering ${result.monthLabel}. Add an active tenant and rental agreement first.`
        );
      } else {
        setFeedbackMessage(
          `Generated ${result.generatedCount} rent record(s) for ${result.monthLabel}` +
            (result.skippedCount > 0
              ? ` (${result.skippedCount} duplicate skipped).`
              : '.')
        );
      }

      await loadRentData(result.billingMonth, searchQuery, activeFilter);
    } catch (error) {
      setGenError(error?.message || 'Unable to generate monthly rent records.');
    } finally {
      setGenerating(false);
    }
  };

  const activePeriodLabel = selectedBillingMonth
    ? formatBillingMonthLabel(selectedBillingMonth)
    : 'All Months';

  const hasFiltersActive = Boolean(searchQuery.trim()) || activeFilter !== 'All';

  return (
    <View style={styles.screen}>
      <Header
        title="Payments"
        subtitle={`Rent Tracking • ${activePeriodLabel}`}
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerHistoryButton}
              onPress={() => goTo(STACK_ROUTES.NOTIFICATION_HISTORY)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Notification History"
            >
              <Ionicons name="notifications-outline" size={18} color={COLORS.primaryNavy} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.headerHistoryButton}
              onPress={() => goTo(STACK_ROUTES.PAYMENT_HISTORY)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Payment History"
            >
              <Ionicons name="receipt-outline" size={18} color={COLORS.primaryNavy} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.headerAddButton}
              onPress={() => goTo(STACK_ROUTES.RECORD_PAYMENT)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Record Payment"
            >
              <Ionicons name="add-outline" size={20} color={COLORS.white} />
              <Text style={styles.headerAddText}>Pay</Text>
            </TouchableOpacity>
          </View>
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
            onRefresh={() =>
              loadRentData(selectedBillingMonth, searchQuery, activeFilter, {
                isRefresh: true,
              })
            }
            colors={[COLORS.primaryNavy]}
            tintColor={COLORS.primaryNavy}
          />
        }
      >
        {feedbackMessage ? (
          <View style={styles.successBanner} accessibilityRole="text">
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={styles.bannerIcon}
            />
            <Text style={styles.successText}>{feedbackMessage}</Text>
            <TouchableOpacity onPress={() => setFeedbackMessage('')}>
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorBannerText}>{errorMessage}</Text>
            <TouchableOpacity
              onPress={() =>
                loadRentData(selectedBillingMonth, searchQuery, activeFilter)
              }
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Month & Year Filter Controls */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.periodChipsRow}
        >
          <TouchableOpacity
            style={[
              styles.periodChip,
              selectedBillingMonth === currentMonthKey ? styles.periodChipActive : null,
            ]}
            onPress={() => setSelectedBillingMonth(currentMonthKey)}
            accessibilityRole="button"
            accessibilityLabel={`Current Month ${formatBillingMonthLabel(currentMonthKey)}`}
          >
            <Text
              style={[
                styles.periodChipText,
                selectedBillingMonth === currentMonthKey ? styles.periodChipTextActive : null,
              ]}
            >
              Current ({formatBillingMonthLabel(currentMonthKey)})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.periodChip,
              selectedBillingMonth === previousMonthKey ? styles.periodChipActive : null,
            ]}
            onPress={() => setSelectedBillingMonth(previousMonthKey)}
            accessibilityRole="button"
            accessibilityLabel={`Previous Month ${formatBillingMonthLabel(previousMonthKey)}`}
          >
            <Text
              style={[
                styles.periodChipText,
                selectedBillingMonth === previousMonthKey ? styles.periodChipTextActive : null,
              ]}
            >
              Previous ({formatBillingMonthLabel(previousMonthKey)})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.periodChip,
              !selectedBillingMonth ? styles.periodChipActive : null,
            ]}
            onPress={() => setSelectedBillingMonth('')}
            accessibilityRole="button"
            accessibilityLabel="All Months"
          >
            <Text
              style={[
                styles.periodChipText,
                !selectedBillingMonth ? styles.periodChipTextActive : null,
              ]}
            >
              All Months
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.periodChip,
              selectedBillingMonth &&
              selectedBillingMonth !== currentMonthKey &&
              selectedBillingMonth !== previousMonthKey
                ? styles.periodChipActive
                : null,
            ]}
            onPress={openCustomPeriodPicker}
            accessibilityRole="button"
            accessibilityLabel="Custom Month & Year"
          >
            <Ionicons
              name="calendar-outline"
              size={14}
              color={
                selectedBillingMonth &&
                selectedBillingMonth !== currentMonthKey &&
                selectedBillingMonth !== previousMonthKey
                  ? COLORS.white
                  : COLORS.primaryNavy
              }
            />
            <Text
              style={[
                styles.periodChipText,
                selectedBillingMonth &&
                selectedBillingMonth !== currentMonthKey &&
                selectedBillingMonth !== previousMonthKey
                  ? styles.periodChipTextActive
                  : null,
              ]}
            >
              {selectedBillingMonth &&
              selectedBillingMonth !== currentMonthKey &&
              selectedBillingMonth !== previousMonthKey
                ? formatBillingMonthLabel(selectedBillingMonth)
                : 'Custom Month'}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Rent Dashboard KPI Cards */}
        <View style={styles.statsGrid}>
          <DashboardCard
            title="Expected Rent"
            value={formatINR(stats.expectedRent)}
            subtitle={activePeriodLabel}
            iconName="wallet-outline"
            style={styles.gridCard}
          />
          <DashboardCard
            title="Collected Rent"
            value={formatINR(stats.collectedRent)}
            subtitle="Total received"
            iconName="cash-outline"
            iconColor={COLORS.success}
            iconBackgroundColor={COLORS.successSoft}
            style={styles.gridCard}
          />
        </View>

        <View style={styles.statsGrid}>
          <DashboardCard
            title="Outstanding Rent"
            value={formatINR(stats.outstandingRent ?? stats.pendingRent)}
            subtitle="Remaining balance"
            iconName="time-outline"
            iconColor={COLORS.warning}
            iconBackgroundColor={COLORS.warningSoft}
            style={styles.gridCard}
          />
          <DashboardCard
            title="Overdue Rent"
            value={formatINR(stats.overdueRent)}
            subtitle={`${stats.overdueCount || 0} overdue`}
            iconName="alert-circle-outline"
            iconColor={COLORS.error}
            iconBackgroundColor={COLORS.errorSoft}
            style={styles.gridCard}
          />
        </View>

        {/* Tenant Count Summary Strip */}
        <View style={styles.countStrip}>
          <View style={styles.countItem}>
            <Text style={[styles.countValue, { color: COLORS.success }]}>
              {stats.fullyPaidCount || 0}
            </Text>
            <Text style={styles.countLabel}>Paid</Text>
          </View>
          <View style={styles.countDivider} />
          <View style={styles.countItem}>
            <Text style={[styles.countValue, { color: COLORS.warning }]}>
              {stats.partiallyPaidCount || 0}
            </Text>
            <Text style={styles.countLabel}>Partial</Text>
          </View>
          <View style={styles.countDivider} />
          <View style={styles.countItem}>
            <Text style={[styles.countValue, { color: COLORS.primaryNavy }]}>
              {stats.unpaidCount || 0}
            </Text>
            <Text style={styles.countLabel}>Unpaid</Text>
          </View>
          <View style={styles.countDivider} />
          <View style={styles.countItem}>
            <Text style={[styles.countValue, { color: COLORS.error }]}>
              {stats.overdueCount || 0}
            </Text>
            <Text style={styles.countLabel}>Overdue</Text>
          </View>
        </View>

        {/* Primary Action Buttons */}
        <View style={styles.actionsRow}>
          <CustomButton
            title="Generate Rent"
            variant="secondary"
            leftIcon={<Ionicons name="calendar-outline" size={18} color={COLORS.white} />}
            onPress={openGenerateModal}
            style={styles.actionBtn}
          />
          <CustomButton
            title="Record Payment"
            variant="primary"
            leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
            onPress={() => goTo(STACK_ROUTES.RECORD_PAYMENT)}
            style={styles.actionBtn}
          />
        </View>

        <View style={styles.actionsRow}>
          <CustomButton
            title="Payment History"
            variant="outlined"
            leftIcon={<Ionicons name="list-outline" size={17} color={COLORS.primaryNavy} />}
            onPress={() => goTo(STACK_ROUTES.PAYMENT_HISTORY)}
            style={styles.actionBtn}
          />
          <CustomButton
            title="PDF Receipts"
            variant="outlined"
            leftIcon={<Ionicons name="receipt-outline" size={17} color={COLORS.primaryNavy} />}
            onPress={() => goTo(STACK_ROUTES.RECEIPT_HISTORY)}
            style={styles.actionBtn}
          />
        </View>

        {/* Separate Overdue Rent Section */}
        {!isControlled && overdueRecords.length > 0 ? (
          <View style={styles.overdueSection}>
            <SectionHeader
              title="Overdue Rent Alerts"
              subtitle={`${overdueRecords.length} past due date`}
            />
            {overdueRecords.map((item) => (
              <TouchableOpacity
                key={`overdue-${item.id}`}
                style={styles.overdueCard}
                onPress={() =>
                  goTo(STACK_ROUTES.PAYMENT_DETAILS, { rentRecordId: item.id })
                }
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Overdue rent for ${item.tenantName}, ${formatINR(item.outstandingBalance)}`}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.tenantName}>{item.tenantName}</Text>
                    <Text style={styles.propertyMeta}>
                      {item.propertyName} • Flat {item.flatNumber} • {item.monthLabel}
                    </Text>
                  </View>
                  <StatusBadge status="Overdue" label="OVERDUE" size="sm" />
                </View>

                <View style={styles.overdueFooter}>
                  <View>
                    <Text style={styles.overdueAmountLabel}>
                      Outstanding: {formatINR(item.outstandingBalance)}
                    </Text>
                    <Text style={styles.overdueDueLabel}>
                      Due on {formatShortDate(item.dueDate)}
                    </Text>
                  </View>
                  <CustomButton
                    title="Pay Now"
                    variant="danger"
                    onPress={() =>
                      goTo(STACK_ROUTES.RECORD_PAYMENT, {
                        rentRecordId: item.id,
                        rentRecord: item,
                      })
                    }
                    style={styles.paySmallBtn}
                  />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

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
          title="Monthly Rent Records"
          subtitle={`${displayedRecords.length} ${
            displayedRecords.length === 1 ? 'record' : 'records'
          }`}
          actionLabel="History"
          onActionPress={() => goTo(STACK_ROUTES.PAYMENT_HISTORY)}
        />

        {loading && !refreshing ? (
          <LoadingIndicator message="Loading monthly rent records..." />
        ) : displayedRecords.length > 0 ? (
          displayedRecords.map((item, idx) => {
            const expectedVal = item.expectedAmount ?? item.amount ?? 0;
            const paidVal = item.paidAmount ?? 0;
            const outstandingVal =
              item.outstandingBalance !== undefined
                ? item.outstandingBalance
                : Math.max(0, expectedVal - paidVal);
            const badgeStatus = item.badgeStatus || item.status || 'Paid';
            const badgeLabel = item.badgeLabel || String(badgeStatus).toUpperCase();

            return (
              <TouchableOpacity
                key={item.id || `payment-${idx}`}
                style={styles.paymentCard}
                onPress={() =>
                  goTo(STACK_ROUTES.PAYMENT_DETAILS, {
                    rentRecordId: item.id,
                    payment: item,
                  })
                }
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Rent record for ${item.tenantName}`}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.tenantName}>{item.tenantName}</Text>
                    <Text style={styles.propertyMeta}>
                      {item.propertyName} • Flat {item.flatNumber}
                    </Text>
                  </View>
                  <StatusBadge status={badgeStatus} label={badgeLabel} size="sm" />
                </View>

                <View style={styles.ledgerGrid}>
                  <View style={styles.ledgerCol}>
                    <Text style={styles.ledgerLabel}>Monthly Rent</Text>
                    <Text style={styles.ledgerValue}>{formatINR(expectedVal)}</Text>
                  </View>
                  <View style={styles.ledgerCol}>
                    <Text style={styles.ledgerLabel}>Paid</Text>
                    <Text style={[styles.ledgerValue, { color: COLORS.success }]}>
                      {formatINR(paidVal)}
                    </Text>
                  </View>
                  <View style={styles.ledgerCol}>
                    <Text style={styles.ledgerLabel}>Outstanding</Text>
                    <Text
                      style={[
                        styles.ledgerValue,
                        {
                          color:
                            outstandingVal > 0 ? COLORS.warning : COLORS.success,
                        },
                      ]}
                    >
                      {formatINR(outstandingVal)}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardFooterRow}>
                  <Text style={styles.dateLine}>
                    {item.monthLabel || item.billingMonth || 'Billing Month'} • Due{' '}
                    {formatShortDate(item.dueDate || item.paymentDate)}
                  </Text>
                  {outstandingVal > 0 ? (
                    <TouchableOpacity
                      style={styles.inlinePayBtn}
                      onPress={() =>
                        goTo(STACK_ROUTES.RECORD_PAYMENT, {
                          rentRecordId: item.id,
                          rentRecord: item,
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Collect rent from ${item.tenantName}`}
                    >
                      <Text style={styles.inlinePayText}>Collect</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        ) : hasFiltersActive ? (
          <EmptyState
            iconName="search"
            title="No matching rent records"
            description="No rent obligations match your search or selected payment status filter."
            actionLabel="Reset Filters"
            onActionPress={() => {
              setSearchQuery('');
              setActiveFilter('All');
            }}
          />
        ) : (
          <EmptyState
            iconName="wallet-outline"
            title="No payments recorded yet"
            description={`No monthly rent records generated for ${activePeriodLabel} yet. Tap Generate Rent to create monthly dues from active rental agreements.`}
            actionLabel={isControlled ? 'Record Payment' : 'Generate Monthly Rent'}
            onActionPress={
              isControlled
                ? () => goTo(STACK_ROUTES.RECORD_PAYMENT)
                : openGenerateModal
            }
            style={styles.emptyCard}
          />
        )}
      </ScrollView>

      {/* Generate Monthly Rent Modal */}
      <Modal
        visible={generateModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => !generating && setGenerateModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Generate Monthly Rent</Text>
              <TouchableOpacity
                onPress={() => !generating && setGenerateModalVisible(false)}
              >
                <Ionicons name="close" size={22} color={COLORS.primaryNavy} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Creates rent obligations from active rental agreements for the chosen
              month. Existing tenant rent entries for that month are automatically skipped.
            </Text>

            {genError ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Text style={styles.errorBannerText}>{genError}</Text>
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>Select Billing Month</Text>
            <View style={styles.monthGrid}>
              {MONTH_OPTIONS.map((m) => {
                const selected = genMonth === m.value;
                return (
                  <TouchableOpacity
                    key={`gen-m-${m.value}`}
                    style={[styles.monthPill, selected ? styles.monthPillActive : null]}
                    onPress={() => setGenMonth(m.value)}
                  >
                    <Text
                      style={[
                        styles.monthPillText,
                        selected ? styles.monthPillTextActive : null,
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalInputRow}>
              <CustomInput
                label="Year"
                value={genYear}
                onChangeText={(t) => setGenYear(t.replace(/[^\d]/g, ''))}
                keyboardType="numeric"
                maxLength={4}
                placeholder="2026"
                style={styles.halfField}
              />
              <CustomInput
                label="Due Day (1–31)"
                value={genDueDay}
                onChangeText={(t) => setGenDueDay(t.replace(/[^\d]/g, ''))}
                keyboardType="numeric"
                maxLength={2}
                placeholder="5"
                style={styles.halfField}
              />
            </View>

            <View style={styles.presetDaysRow}>
              {DUE_DAY_PRESETS.map((preset) => (
                <TouchableOpacity
                  key={`preset-${preset.value}`}
                  style={[
                    styles.dayPresetChip,
                    genDueDay === preset.value ? styles.dayPresetChipActive : null,
                  ]}
                  onPress={() => setGenDueDay(preset.value)}
                >
                  <Text
                    style={[
                      styles.dayPresetText,
                      genDueDay === preset.value ? styles.dayPresetTextActive : null,
                    ]}
                  >
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                disabled={generating}
                onPress={() => setGenerateModalVisible(false)}
                style={styles.actionBtn}
              />
              <CustomButton
                title="Generate Now"
                variant="primary"
                loading={generating}
                disabled={generating}
                onPress={handleGenerateMonthlyRent}
                style={styles.actionBtn}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Custom Month/Year Filter Picker Modal */}
      <Modal
        visible={periodModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPeriodModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Month &amp; Year</Text>
              <TouchableOpacity onPress={() => setPeriodModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.primaryNavy} />
              </TouchableOpacity>
            </View>

            <CustomInput
              label="Year"
              value={pickerYear}
              onChangeText={(t) => setPickerYear(t.replace(/[^\d]/g, ''))}
              keyboardType="numeric"
              maxLength={4}
              placeholder="2026"
            />

            <View style={styles.monthGrid}>
              {MONTH_OPTIONS.map((m) => {
                const selected = pickerMonth === m.value;
                return (
                  <TouchableOpacity
                    key={`pick-m-${m.value}`}
                    style={[styles.monthPill, selected ? styles.monthPillActive : null]}
                    onPress={() => setPickerMonth(m.value)}
                  >
                    <Text
                      style={[
                        styles.monthPillText,
                        selected ? styles.monthPillTextActive : null,
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                onPress={() => setPeriodModalVisible(false)}
                style={styles.actionBtn}
              />
              <CustomButton
                title="Apply Filter"
                variant="primary"
                onPress={applyCustomPeriod}
                style={styles.actionBtn}
              />
            </View>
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
    paddingTop: SPACING.MD,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
  },
  headerHistoryButton: {
    width: 36,
    height: 34,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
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
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: COLORS.success,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
    flex: 1,
  },
  dismissText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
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
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  retryText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  periodChipsRow: {
    gap: SPACING.SM,
    paddingBottom: SPACING.MD,
  },
  periodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  periodChipActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  periodChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  periodChipTextActive: {
    color: COLORS.white,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  countStrip: {
    ...COMPONENT_STYLES.whiteCard,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  countItem: {
    flex: 1,
    alignItems: 'center',
  },
  countDivider: {
    width: 1,
    height: 26,
    backgroundColor: COLORS.divider,
  },
  countValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 16,
  },
  countLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  actionBtn: {
    flex: 1,
  },
  overdueSection: {
    marginBottom: SPACING.MD,
  },
  overdueCard: {
    ...COMPONENT_STYLES.whiteCard,
    borderColor: COLORS.error,
    backgroundColor: '#FFFBFB',
    marginBottom: SPACING.MD,
  },
  overdueFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.errorSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.SM,
  },
  overdueAmountLabel: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.error,
  },
  overdueDueLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: 2,
  },
  paySmallBtn: {
    paddingHorizontal: SPACING.MD,
    minHeight: 36,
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
  ledgerGrid: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.SM,
  },
  ledgerCol: {
    flex: 1,
  },
  ledgerLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  ledgerValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.MD,
  },
  dateLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
  },
  inlinePayBtn: {
    backgroundColor: COLORS.secondaryEmeraldSoft,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
  },
  inlinePayText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '700',
  },
  emptyCard: {
    marginBottom: SPACING.XXL,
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
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
  },
  modalSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: SPACING.MD,
  },
  fieldLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginBottom: SPACING.LG,
  },
  monthPill: {
    width: '22.5%',
    paddingVertical: SPACING.SM + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
  },
  monthPillActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  monthPillText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  monthPillTextActive: {
    color: COLORS.white,
  },
  modalInputRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfField: {
    flex: 1,
  },
  presetDaysRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.LG,
  },
  dayPresetChip: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  dayPresetChipActive: {
    backgroundColor: COLORS.secondaryEmeraldSoft,
    borderColor: COLORS.secondaryEmerald,
  },
  dayPresetText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  dayPresetTextActive: {
    color: COLORS.success,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
});
