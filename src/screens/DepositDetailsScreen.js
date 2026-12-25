import { useCallback, useEffect, useRef, useState } from 'react';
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
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import { getDepositByAgreementId, getDepositById } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';

/**
 * Security deposit ledger details screen displaying original deposit, refunds,
 * remaining balance, and individual deposit_transactions history.
 */
export default function DepositDetailsScreen({ navigation, route, deposit: propDeposit }) {
  const incoming = propDeposit || route?.params?.deposit || null;
  const depositId = route?.params?.depositId || incoming?.id || '';
  const agreementId = route?.params?.agreementId || incoming?.agreementId || '';

  const [deposit, setDeposit] = useState(incoming);
  const [loading, setLoading] = useState(Boolean(depositId || agreementId) && !incoming);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [selectedTransaction, setSelectedTransaction] = useState(null);

  const hasLoadedRef = useRef(false);

  const loadDeposit = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!depositId && !agreementId) {
        setLoading(false);
        if (!incoming) {
          setLoadError('Deposit ID is missing.');
        }
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current && !incoming) {
        setLoading(true);
      }
      setLoadError('');

      try {
        const record = depositId
          ? await getDepositById(depositId)
          : await getDepositByAgreementId(agreementId);

        if (!record) {
          if (!incoming || hasLoadedRef.current) {
            setDeposit(null);
            setLoadError('Security deposit record was not found in SQLite storage.');
          }
          return;
        }
        hasLoadedRef.current = true;
        setDeposit(record);
      } catch (error) {
        if (!incoming) {
          setLoadError(
            error?.message || 'Unable to load deposit details from database.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [depositId, agreementId, incoming]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadDeposit();
  }, [depositId, agreementId]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadDeposit();
    });
    return unsubscribe;
  }, [navigation, loadDeposit]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Deposit Details"
          subtitle="Loading Ledger"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading security deposit ledger..." />
      </View>
    );
  }

  if (loadError || !deposit) {
    return (
      <View style={styles.screen}>
        <Header
          title="Deposit Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="shield-checkmark-outline"
            title="Deposit Not Found"
            description={loadError || 'This security deposit record is unavailable.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const transactions = Array.isArray(deposit.transactions) ? deposit.transactions : [];
  const canRefund = Number(deposit.remainingBalance) > 0;

  return (
    <View style={styles.screen}>
      <Header
        title="Deposit Details"
        subtitle={deposit.agreementNumber || deposit.tenantName || 'Deposit Ledger'}
        showBack
        onBackPress={handleBack}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDeposit({ isRefresh: true })}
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

        {/* Hero Summary Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIconBox}>
              <Ionicons
                name="shield-checkmark-outline"
                size={22}
                color={COLORS.white}
              />
            </View>
            <StatusBadge
              status={deposit.status || 'Active'}
              label={deposit.statusLabel || 'Held'}
              size="sm"
            />
          </View>

          <Text style={styles.heroEyebrow}>REMAINING DEPOSIT BALANCE</Text>
          <Text style={styles.heroAmount}>{formatINR(deposit.remainingBalance)}</Text>
          <Text style={styles.heroSub}>
            {deposit.tenantName} • {deposit.propertyName} (Flat {deposit.flatNumber})
          </Text>

          <View style={styles.heroStrip}>
            <View style={styles.heroCol}>
              <Text style={styles.heroColLabel}>Original</Text>
              <Text style={styles.heroColValue}>{formatINR(deposit.originalAmount)}</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroCol}>
              <Text style={styles.heroColLabel}>Refunded</Text>
              <Text style={styles.heroColValue}>{formatINR(deposit.totalRefunded)}</Text>
            </View>
          </View>
        </View>

        {/* Lease Context */}
        <SectionHeader
          title="Agreement & Lease Info"
          actionLabel={deposit.agreementId ? 'View Agreement' : undefined}
          onActionPress={
            deposit.agreementId
              ? () =>
                  navigation?.navigate(STACK_ROUTES.AGREEMENT_DETAILS, {
                    agreementId: deposit.agreementId,
                  })
              : undefined
          }
        />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Tenant</Text>
            <Text style={styles.value}>{deposit.tenantName || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Agreement Number</Text>
            <Text style={styles.value}>{deposit.agreementNumber || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Date Recorded</Text>
            <Text style={styles.value}>
              {deposit.receivedDate ? formatShortDate(deposit.receivedDate) : '—'}
            </Text>
          </View>
          {deposit.description ? (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.label}>Notes</Text>
                <Text style={styles.value}>{deposit.description}</Text>
              </View>
            </>
          ) : null}
        </View>

        {/* Refund & Deposit Transaction History */}
        <SectionHeader
          title="Deposit Transactions"
          subtitle={`${transactions.length} ${
            transactions.length === 1 ? 'entry' : 'entries'
          }`}
        />
        {transactions.length > 0 ? (
          <View style={styles.card}>
            {transactions.map((tx, idx) => {
              const isRefund = tx.transactionType === 'refund';
              return (
                <TouchableOpacity
                  key={tx.id || `dtx-${idx}`}
                  style={[
                    styles.txRow,
                    idx < transactions.length - 1 ? styles.txBorder : null,
                  ]}
                  onPress={() => setSelectedTransaction(tx)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Inspect ${tx.typeLabel} transaction of ${formatINR(tx.amount)}`}
                >
                  <View style={styles.txCopy}>
                    <Text style={styles.txTitle}>
                      {isRefund ? 'Deposit Refund' : 'Deposit Received'}
                    </Text>
                    <Text style={styles.txMeta}>
                      {formatShortDate(tx.transactionDate)} • {tx.paymentMethod}
                      {tx.reference ? ` • Ref: ${tx.reference}` : ''}
                    </Text>
                  </View>
                  <View style={styles.txRight}>
                    <Text
                      style={[
                        styles.txAmount,
                        isRefund ? styles.refundText : styles.receivedText,
                      ]}
                    >
                      {isRefund ? '-' : '+'}
                      {formatINR(tx.amount)}
                    </Text>
                    <StatusBadge
                      status={isRefund ? 'Warning' : 'Paid'}
                      label={tx.typeLabel}
                      size="sm"
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <EmptyState
            iconName="receipt-outline"
            title="No refund transactions yet"
            description="Partial or full deposit refund records will appear here when processed."
            style={styles.sectionGap}
          />
        )}

        <View style={styles.actionsCard}>
          <CustomButton
            title={canRefund ? 'Process Deposit Refund' : 'Deposit Fully Refunded'}
            variant="primary"
            disabled={!canRefund}
            leftIcon={<Ionicons name="cash-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.REFUND_DEPOSIT, {
                depositId: deposit.id,
                deposit,
              })
            }
            fullWidth
          />
        </View>
      </ScrollView>

      {/* Individual Transaction Receipt Modal */}
      <Modal
        visible={Boolean(selectedTransaction)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSelectedTransaction(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Transaction Details</Text>
              <TouchableOpacity
                onPress={() => setSelectedTransaction(null)}
                accessibilityRole="button"
                accessibilityLabel="Close transaction details"
              >
                <Ionicons name="close" size={22} color={COLORS.secondaryText} />
              </TouchableOpacity>
            </View>

            {selectedTransaction ? (
              <View>
                <View style={styles.row}>
                  <Text style={styles.label}>Type</Text>
                  <StatusBadge
                    status={
                      selectedTransaction.transactionType === 'refund'
                        ? 'Pending'
                        : 'Paid'
                    }
                    label={selectedTransaction.typeLabel}
                    size="sm"
                  />
                </View>
                <View style={styles.divider} />
                <View style={styles.row}>
                  <Text style={styles.label}>Amount</Text>
                  <Text style={[styles.value, styles.amountHighlight]}>
                    {formatINR(selectedTransaction.amount)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.row}>
                  <Text style={styles.label}>Date</Text>
                  <Text style={styles.value}>
                    {formatShortDate(selectedTransaction.transactionDate)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.row}>
                  <Text style={styles.label}>Payment Method</Text>
                  <Text style={styles.value}>{selectedTransaction.paymentMethod}</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.row}>
                  <Text style={styles.label}>Reference</Text>
                  <Text style={styles.value}>
                    {selectedTransaction.reference || 'Not provided'}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.row}>
                  <Text style={styles.label}>Remarks</Text>
                  <Text style={styles.value}>
                    {selectedTransaction.description || '—'}
                  </Text>
                </View>

                <CustomButton
                  title="Close"
                  variant="outlined"
                  onPress={() => setSelectedTransaction(null)}
                  fullWidth
                  style={styles.modalCloseBtn}
                />
              </View>
            ) : null}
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
  centerWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: COLORS.success,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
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
  dismissText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '700',
    marginLeft: SPACING.SM,
  },
  heroCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XXL,
    ...SHADOWS.propertyCard,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.primaryNavyLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
  },
  heroAmount: {
    ...TYPOGRAPHY.financialHero,
    color: COLORS.white,
    marginVertical: SPACING.XS,
  },
  heroSub: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
    marginBottom: SPACING.LG,
  },
  heroStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.MD,
  },
  heroCol: {
    flex: 1,
    alignItems: 'center',
  },
  heroDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  heroColLabel: {
    ...TYPOGRAPHY.caption,
    color: '#CBD5E1',
  },
  heroColValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.white,
    marginTop: 2,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  sectionGap: {
    marginBottom: SPACING.XXL,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  label: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  value: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
    textAlign: 'right',
    flexShrink: 1,
  },
  amountHighlight: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.MD,
    gap: SPACING.MD,
  },
  txBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  txCopy: {
    flex: 1,
  },
  txTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  txMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
    gap: SPACING.XS,
  },
  txAmount: {
    ...TYPOGRAPHY.financialCompact,
  },
  refundText: {
    color: COLORS.warning,
  },
  receivedText: {
    color: COLORS.success,
  },
  actionsCard: {
    marginBottom: SPACING.XXL,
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
  modalCloseBtn: {
    marginTop: SPACING.LG,
  },
});
