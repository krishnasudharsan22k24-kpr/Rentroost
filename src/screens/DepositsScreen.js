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
  createDeposit,
  getAgreementsWithoutDeposit,
  getAllDeposits,
  getDepositStatistics,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';
import { PAYMENT_METHODS, isValidISODate } from '../utils/validators';

const DEPOSIT_FILTERS = ['All', 'Held', 'Partially Refunded', 'Refunded'];

/**
 * SQLite-backed security deposits ledger displaying deposit liabilities, refunds,
 * remaining balances, status filtering, deposit recording, and refund navigation.
 */
export default function DepositsScreen({
  navigation,
  route,
  deposits: propDeposits,
  summary: propSummary,
}) {
  const controlledList = Array.isArray(propDeposits)
    ? propDeposits
    : Array.isArray(route?.params?.deposits)
    ? route.params.deposits
    : null;
  const isControlled = Array.isArray(controlledList);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [depositList, setDepositList] = useState(isControlled ? controlledList : []);
  const [stats, setStats] = useState(
    propSummary ||
      route?.params?.summary || {
        totalDeposits: 0,
        totalRefunded: 0,
        remainingBalance: 0,
      }
  );
  const [pendingAgreements, setPendingAgreements] = useState([]);

  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const [recordModalVisible, setRecordModalVisible] = useState(false);
  const [selectedAgreement, setSelectedAgreement] = useState(null);
  const [recordAmount, setRecordAmount] = useState('');
  const [recordDate, setRecordDate] = useState(new Date().toISOString().slice(0, 10));
  const [recordMethod, setRecordMethod] = useState('Bank Transfer');
  const [recordRef, setRecordRef] = useState('');
  const [recordNotes, setRecordNotes] = useState('');
  const [recordError, setRecordError] = useState('');
  const [recording, setRecording] = useState(false);

  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filterRef = useRef({ searchQuery, activeFilter });
  filterRef.current = { searchQuery, activeFilter };

  const loadDeposits = useCallback(
    async (
      queryText = filterRef.current.searchQuery,
      statusFilter = filterRef.current.activeFilter,
      { isRefresh = false } = {}
    ) => {
      if (isControlled) {
        setLoading(false);
        return;
      }

      const seq = ++requestSeqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const [rows, summaryStats, unrecordedAgreements] = await Promise.all([
          getAllDeposits({ query: queryText, status: statusFilter }),
          getDepositStatistics(),
          getAgreementsWithoutDeposit(),
        ]);

        if (seq === requestSeqRef.current) {
          hasLoadedRef.current = true;
          setDepositList(rows);
          setStats(summaryStats);
          setPendingAgreements(unrecordedAgreements);
        }
      } catch (error) {
        if (seq === requestSeqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load security deposits from SQLite database.'
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlled]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadDeposits(searchQuery, activeFilter);
  }, [searchQuery, activeFilter, loadDeposits]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadDeposits(filterRef.current.searchQuery, filterRef.current.activeFilter);
    });
    return unsubscribe;
  }, [navigation, loadDeposits]);

  const displayedDeposits = useMemo(() => {
    if (!isControlled) return depositList;
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return controlledList.filter((item) => {
      if (normalizedQuery) {
        const matches = [item.tenantName, item.propertyName, item.agreementNumber]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(normalizedQuery));
        if (!matches) return false;
      }
      return true;
    });
  }, [isControlled, controlledList, depositList, searchQuery]);

  const handleBack = () => {
    if (recording) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const openRecordModal = (agr = pendingAgreements[0] || null) => {
    setRecordError('');
    setSelectedAgreement(agr);
    setRecordAmount(agr?.securityDeposit ? String(agr.securityDeposit) : '');
    setRecordDate(agr?.startDate || new Date().toISOString().slice(0, 10));
    setRecordMethod('Bank Transfer');
    setRecordRef('');
    setRecordNotes('');
    setRecordModalVisible(true);
  };

  const handleSubmitRecordDeposit = async () => {
    if (recording) return;
    setRecordError('');

    if (!selectedAgreement?.agreementId) {
      setRecordError('Select a rental agreement to record a security deposit.');
      return;
    }
    const amt = Number(recordAmount);
    if (!recordAmount.trim() || !Number.isFinite(amt) || amt <= 0) {
      setRecordError('Enter a deposit amount greater than ₹0.');
      return;
    }
    if (!isValidISODate(recordDate.trim())) {
      setRecordError('Enter received date in YYYY-MM-DD format.');
      return;
    }

    setRecording(true);
    try {
      const saved = await createDeposit({
        agreementId: selectedAgreement.agreementId,
        originalAmount: amt,
        receivedDate: recordDate.trim(),
        paymentMethod: recordMethod,
        reference: recordRef.trim(),
        description: recordNotes.trim(),
      });
      setRecordModalVisible(false);
      setFeedbackMessage(
        `Recorded ${formatINR(saved.originalAmount)} security deposit for ${saved.tenantName}.`
      );
      await loadDeposits(searchQuery, activeFilter);
    } catch (error) {
      setRecordError(error?.message || 'Unable to record security deposit.');
    } finally {
      setRecording(false);
    }
  };

  const goToRefund = (depositRecord) => {
    navigation?.navigate(STACK_ROUTES.REFUND_DEPOSIT, {
      depositId: depositRecord?.id || '',
      deposit: depositRecord || null,
    });
  };

  const hasFiltersActive = Boolean(searchQuery.trim()) || activeFilter !== 'All';

  return (
    <View style={styles.screen}>
      <Header
        title="Security Deposits"
        subtitle="Refundable Liabilities & History"
        showBack
        onBackPress={handleBack}
        rightAction={
          pendingAgreements.length > 0 ? (
            <TouchableOpacity
              style={styles.headerAddButton}
              onPress={() => openRecordModal(pendingAgreements[0])}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Record Security Deposit"
            >
              <Ionicons name="add-outline" size={20} color={COLORS.white} />
              <Text style={styles.headerAddText}>Record</Text>
            </TouchableOpacity>
          ) : null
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
              loadDeposits(searchQuery, activeFilter, { isRefresh: true })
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
            <TouchableOpacity
              onPress={() => setFeedbackMessage('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss notification"
            >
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
          </View>
        ) : null}

        <View style={styles.statsGrid}>
          <DashboardCard
            title="Total Deposits"
            value={formatINR(stats.totalDeposits)}
            subtitle="Held across leases"
            iconName="shield-checkmark-outline"
            style={styles.gridCard}
          />
          <DashboardCard
            title="Total Refunded"
            value={formatINR(stats.totalRefunded)}
            subtitle="Returned to tenants"
            iconName="cash-outline"
            iconColor={COLORS.secondaryEmerald}
            iconBackgroundColor={COLORS.secondaryEmeraldSoft}
            style={styles.gridCard}
          />
        </View>

        <DashboardCard
          title="Remaining Deposit Balance"
          value={formatINR(stats.remainingBalance)}
          subtitle="Refundable liability (excluded from rental income)"
          iconName="wallet-outline"
          accentColor={COLORS.primaryNavy}
        />

        {pendingAgreements.length > 0 ? (
          <CustomButton
            title={`Record Deposit (${pendingAgreements.length} pending agreement${
              pendingAgreements.length === 1 ? '' : 's'
            })`}
            variant="primary"
            leftIcon={<Ionicons name="add-circle-outline" size={18} color={COLORS.white} />}
            onPress={() => openRecordModal(pendingAgreements[0])}
            fullWidth
            style={styles.recordBtn}
          />
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search tenant, property, flat, or agreement..."
          style={styles.searchBar}
        />

        <FilterChipRow
          options={DEPOSIT_FILTERS}
          selectedValue={activeFilter}
          onSelect={setActiveFilter}
          scrollable
        />

        <SectionHeader
          title="Deposit Ledger"
          subtitle={`${displayedDeposits.length} ${
            displayedDeposits.length === 1 ? 'record' : 'records'
          }`}
        />

        {loading ? (
          <LoadingIndicator message="Loading security deposits..." />
        ) : displayedDeposits.length > 0 ? (
          displayedDeposits.map((item, idx) => {
            const depositAmt = Number(item.originalAmount ?? item.depositAmount) || 0;
            const refundAmt = Number(item.totalRefunded ?? item.refundAmount) || 0;
            const remainingAmt =
              item.remainingBalance !== undefined
                ? Number(item.remainingBalance)
                : item.remainingAmount !== undefined
                ? Number(item.remainingAmount)
                : Math.max(0, depositAmt - refundAmt);

            return (
              <TouchableOpacity
                key={item.id || `deposit-${idx}`}
                style={styles.depositCard}
                onPress={() =>
                  item.id
                    ? navigation?.navigate(STACK_ROUTES.DEPOSIT_DETAILS, {
                        depositId: item.id,
                        deposit: item,
                      })
                    : null
                }
                disabled={!item.id}
                activeOpacity={0.88}
                accessibilityRole={item.id ? 'button' : 'none'}
                accessibilityLabel={`Deposit for ${item.tenantName}, ${item.agreementNumber || ''}`}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardCopy}>
                    {item.agreementNumber ? (
                      <Text style={styles.agreementLabel}>{item.agreementNumber}</Text>
                    ) : null}
                    <Text style={styles.tenantName}>{item.tenantName}</Text>
                    <Text style={styles.propertyName}>
                      {item.propertyName}
                      {item.flatNumber ? ` • Flat ${item.flatNumber}` : ''}
                    </Text>
                  </View>
                  <StatusBadge
                    status={item.status || (remainingAmt > 0 ? 'Active' : 'Completed')}
                    label={item.statusLabel || (remainingAmt > 0 ? 'Held' : 'Refunded')}
                    size="sm"
                  />
                </View>

                <View style={styles.amountsRow}>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Deposit</Text>
                    <Text style={styles.amountValue}>{formatINR(depositAmt)}</Text>
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Refunded</Text>
                    <Text style={styles.amountValue}>{formatINR(refundAmt)}</Text>
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Remaining</Text>
                    <Text style={[styles.amountValue, styles.remainingValue]}>
                      {formatINR(remainingAmt)}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardActionsRow}>
                  {item.id ? (
                    <CustomButton
                      title="View History"
                      variant="outlined"
                      onPress={() =>
                        navigation?.navigate(STACK_ROUTES.DEPOSIT_DETAILS, {
                          depositId: item.id,
                          deposit: item,
                        })
                      }
                      style={styles.cardActionBtn}
                    />
                  ) : null}
                  <CustomButton
                    title="Refund Deposit"
                    variant={remainingAmt > 0 ? 'primary' : 'outlined'}
                    onPress={() =>
                      goToRefund({
                        ...item,
                        remainingAmount: remainingAmt,
                        remainingBalance: remainingAmt,
                      })
                    }
                    disabled={remainingAmt <= 0}
                    style={styles.cardActionBtn}
                  />
                </View>
              </TouchableOpacity>
            );
          })
        ) : hasFiltersActive ? (
          <EmptyState
            iconName="search"
            title="No matching deposits"
            description="No deposit records matched your search or status filter."
            actionLabel="Reset Filters"
            onActionPress={() => {
              setSearchQuery('');
              setActiveFilter('All');
            }}
          />
        ) : (
          <EmptyState
            iconName="shield-checkmark-outline"
            title="No security deposits yet"
            description="Record security deposits when creating rental agreements or using Record Deposit."
            actionLabel={
              pendingAgreements.length > 0 ? 'Record Deposit' : 'Go to Agreements'
            }
            onActionPress={() =>
              pendingAgreements.length > 0
                ? openRecordModal(pendingAgreements[0])
                : navigation?.navigate(STACK_ROUTES.AGREEMENTS)
            }
            style={styles.emptyCard}
          />
        )}
      </ScrollView>

      {/* Record Deposit Modal */}
      <Modal
        visible={recordModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => !recording && setRecordModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Record Security Deposit</Text>
              <TouchableOpacity
                onPress={() => !recording && setRecordModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close record deposit dialog"
              >
                <Ionicons name="close" size={22} color={COLORS.secondaryText} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {recordError ? (
                <Text style={styles.recordErrorText} accessibilityRole="alert">
                  {recordError}
                </Text>
              ) : null}

              <Text style={styles.fieldLabel}>Select Agreement</Text>
              {pendingAgreements.map((agr) => {
                const chosen = selectedAgreement?.agreementId === agr.agreementId;
                return (
                  <TouchableOpacity
                    key={agr.agreementId}
                    style={[
                      styles.agrOption,
                      chosen ? styles.agrOptionSelected : null,
                    ]}
                    onPress={() => {
                      setSelectedAgreement(agr);
                      setRecordAmount(
                        agr.securityDeposit ? String(agr.securityDeposit) : ''
                      );
                    }}
                    activeOpacity={0.82}
                  >
                    <View style={styles.agrCopy}>
                      <Text style={styles.agrTitle}>
                        {agr.agreementNumber} • {agr.tenantName}
                      </Text>
                      <Text style={styles.agrMeta}>
                        {agr.propertyName} • Flat {agr.flatNumber}
                      </Text>
                    </View>
                    {chosen ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={COLORS.secondaryEmerald}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}

              <CustomInput
                label="Deposit Amount (₹)"
                required
                value={recordAmount}
                onChangeText={(t) => setRecordAmount(t.replace(/[^0-9.]/g, ''))}
                keyboardType="numeric"
                placeholder="e.g., 50000"
                editable={!recording}
              />

              <CustomInput
                label="Received Date"
                required
                value={recordDate}
                onChangeText={setRecordDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                editable={!recording}
              />

              <FilterChipRow
                label="Payment Method"
                required
                options={PAYMENT_METHODS}
                selectedValue={recordMethod}
                onSelect={setRecordMethod}
              />

              <CustomInput
                label="Transaction Reference"
                value={recordRef}
                onChangeText={setRecordRef}
                placeholder="Optional UPI / Bank ref"
                editable={!recording}
              />

              <CustomInput
                label="Description"
                value={recordNotes}
                onChangeText={setRecordNotes}
                placeholder="Optional remarks"
                editable={!recording}
              />

              <View style={styles.modalActionsRow}>
                <CustomButton
                  title="Cancel"
                  variant="outlined"
                  disabled={recording}
                  onPress={() => setRecordModalVisible(false)}
                  style={styles.modalActionBtn}
                />
                <CustomButton
                  title="Save Deposit"
                  variant="primary"
                  loading={recording}
                  disabled={recording}
                  onPress={handleSubmitRecordDeposit}
                  style={styles.modalActionBtn}
                />
              </View>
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
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  dismissText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '700',
    marginLeft: SPACING.SM,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  recordBtn: {
    marginBottom: SPACING.MD,
  },
  searchBar: {
    marginBottom: SPACING.MD,
  },
  depositCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  cardCopy: {
    flex: 1,
  },
  agreementLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  tenantName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  propertyName: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  amountsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  amountCol: {
    flex: 1,
    alignItems: 'center',
  },
  amountLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  amountValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
    color: COLORS.primaryText,
  },
  remainingValue: {
    color: COLORS.primaryNavy,
  },
  cardActionsRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  cardActionBtn: {
    flex: 1,
    minHeight: 40,
  },
  emptyCard: {
    marginBottom: SPACING.LG,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    maxHeight: '85%',
    ...SHADOWS.floating,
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
  recordErrorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    marginBottom: SPACING.MD,
  },
  fieldLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  agrOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  agrOptionSelected: {
    borderColor: COLORS.secondaryEmerald,
    backgroundColor: COLORS.secondaryEmeraldSoft,
  },
  agrCopy: {
    flex: 1,
  },
  agrTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  agrMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginTop: SPACING.SM,
  },
  modalActionBtn: {
    flex: 1,
  },
});
