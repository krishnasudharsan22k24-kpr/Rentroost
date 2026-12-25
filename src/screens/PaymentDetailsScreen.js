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
  CustomInput,
  EmptyState,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  ensureReceiptForTransaction,
  ensureReceiptPdf,
  getPaymentTransactionById,
  getReceiptByTransactionId,
  getRentRecordById,
  updateRentDueDate,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { openReceiptPdf, shareReceiptPdf } from '../utils/receiptPdf';
import { isValidISODate } from '../utils/validators';

const DEFAULT_PREVIEW_PAYMENT = {
  id: 'ui-preview-payment',
  tenantName: 'Payment Preview',
  propertyName: 'RentRoost Property',
  flatNumber: '—',
  billingMonth: '—',
  monthLabel: '—',
  expectedAmount: 0,
  paidAmount: 0,
  outstandingBalance: 0,
  amount: 0,
  paymentDate: '',
  paymentMethod: '—',
  transactionReference: '',
  notes: '',
  status: 'Pending',
  badgeLabel: 'PENDING',
  transactions: [],
};

/**
 * Monthly rent & payment transaction details screen showing partial/full
 * payment breakdown, cumulative paid total, outstanding balance, and Digital Receipt info.
 */
export default function PaymentDetailsScreen({ navigation, route, payment: propPayment }) {
  const incomingPayment = propPayment || route?.params?.payment || null;
  const isPrototypePreview = Boolean(route?.params?.isPrototypePreview);
  const rentRecordId =
    route?.params?.rentRecordId ||
    route?.params?.paymentId ||
    incomingPayment?.rentRecordId ||
    incomingPayment?.paymentId ||
    incomingPayment?.id ||
    '';
  const transactionId =
    route?.params?.transactionId || incomingPayment?.transactionId || '';

  const [rentRecord, setRentRecord] = useState(
    incomingPayment
      ? {
          ...DEFAULT_PREVIEW_PAYMENT,
          ...incomingPayment,
          expectedAmount:
            incomingPayment.expectedAmount ?? incomingPayment.amount ?? 0,
          paidAmount: incomingPayment.paidAmount ?? incomingPayment.amount ?? 0,
          outstandingBalance: incomingPayment.outstandingBalance ?? 0,
        }
      : null
  );
  const [selectedTransaction, setSelectedTransaction] = useState(
    transactionId ? incomingPayment : null
  );
  const [loading, setLoading] = useState(
    !isPrototypePreview &&
      Boolean(rentRecordId || transactionId) &&
      !incomingPayment
  );
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [receiptPreviewVisible, setReceiptPreviewVisible] = useState(false);
  const [linkedReceipt, setLinkedReceipt] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [receiptActionError, setReceiptActionError] = useState('');
  const [dueModalVisible, setDueModalVisible] = useState(false);
  const [dueDateInput, setDueDateInput] = useState('');
  const [dueDateError, setDueDateError] = useState('');
  const [savingDueDate, setSavingDueDate] = useState(false);

  const hasLoadedRef = useRef(false);

  const loadDetails = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isPrototypePreview || (!rentRecordId && !transactionId)) {
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current && !incomingPayment) {
        setLoading(true);
      }
      setLoadError('');

      try {
        let tx = transactionId ? await getPaymentTransactionById(transactionId) : null;
        const resolvedRentId = rentRecordId || tx?.rentRecordId || '';
        const record = resolvedRentId ? await getRentRecordById(resolvedRentId) : null;

        if (!record && !tx) {
          if (!incomingPayment) {
            setRentRecord(null);
            setLoadError('Rent payment record could not be found in SQLite storage.');
          }
          return;
        }

        hasLoadedRef.current = true;
        if (record) {
          setRentRecord(record);
          if (!tx && record.transactions?.length > 0 && transactionId) {
            tx = record.transactions.find((item) => item.id === transactionId) || null;
          }
        }
        const activeTx = tx || (record?.transactions?.slice(-1)[0] ?? null);
        setSelectedTransaction(activeTx);
        if (activeTx?.id) {
          const foundReceipt = await getReceiptByTransactionId(activeTx.id);
          setLinkedReceipt(foundReceipt);
        } else {
          setLinkedReceipt(null);
        }
      } catch (error) {
        if (!incomingPayment) {
          setLoadError(
            error?.message || 'Unable to load payment details from database.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isPrototypePreview, rentRecordId, transactionId, incomingPayment]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadDetails();
  }, [rentRecordId, transactionId]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadDetails();
    });
    return unsubscribe;
  }, [navigation, loadDetails]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const resolveActiveReceipt = async () => {
    if (linkedReceipt?.id && linkedReceipt.paymentTransactionId === heroTransaction?.id) {
      return linkedReceipt;
    }
    if (!heroTransaction?.id) return null;
    const rec = await ensureReceiptForTransaction(heroTransaction.id);
    setLinkedReceipt(rec);
    return rec;
  };

  const handleOpenDigitalReceipt = async () => {
    if (!heroTransaction?.id || pdfBusy) return;
    setPdfBusy(true);
    setReceiptActionError('');
    try {
      const rec = await resolveActiveReceipt();
      const ensured = await ensureReceiptPdf(rec.id);
      setLinkedReceipt(ensured.receipt);
      await openReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Receipt ${ensured.receipt.receiptNumber}`
      );
    } catch (error) {
      setReceiptActionError(error?.message || 'Unable to open PDF receipt.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleShareDigitalReceipt = async () => {
    if (!heroTransaction?.id || pdfBusy) return;
    setPdfBusy(true);
    setReceiptActionError('');
    try {
      const rec = await resolveActiveReceipt();
      const ensured = await ensureReceiptPdf(rec.id);
      setLinkedReceipt(ensured.receipt);
      await shareReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Share Rent Receipt ${ensured.receipt.receiptNumber}`
      );
    } catch (error) {
      setReceiptActionError(error?.message || 'Unable to share PDF receipt.');
    } finally {
      setPdfBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Payment Details"
          subtitle="Loading Ledger"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading payment breakdown..." />
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.screen}>
        <Header
          title="Payment Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="wallet-outline"
            title="Payment Record Not Found"
            description={loadError}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const displayRecord = rentRecord || DEFAULT_PREVIEW_PAYMENT;
  const transactions = Array.isArray(displayRecord.transactions)
    ? displayRecord.transactions
    : [];
  const heroTransaction = selectedTransaction || transactions[transactions.length - 1] || null;
  const outstandingVal =
    displayRecord.outstandingBalance !== undefined
      ? displayRecord.outstandingBalance
      : Math.max(
          0,
          (displayRecord.expectedAmount || 0) - (displayRecord.paidAmount || 0)
        );
  const canRecordMore = !isPrototypePreview && outstandingVal > 0 && Boolean(displayRecord.id);

  const openEditDueModal = () => {
    setDueDateInput(displayRecord.dueDate || '');
    setDueDateError('');
    setDueModalVisible(true);
  };

  const handleSaveDueDate = async () => {
    const trimmed = String(dueDateInput || '').trim();
    if (!isValidISODate(trimmed)) {
      setDueDateError('Enter due date in YYYY-MM-DD format (e.g., 2027-01-10).');
      return;
    }
    setSavingDueDate(true);
    setDueDateError('');
    try {
      const updated = await updateRentDueDate(displayRecord.id, trimmed);
      setRentRecord(updated);
      setDueModalVisible(false);
      setFeedbackMessage(
        `Due date updated to ${formatShortDate(trimmed)} and rent reminders rescheduled.`
      );
    } catch (error) {
      setDueDateError(error?.message || 'Unable to update due date.');
    } finally {
      setSavingDueDate(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Payment Details"
        subtitle={displayRecord.monthLabel || displayRecord.billingMonth || 'Rent Payment'}
        showBack
        onBackPress={handleBack}
        rightAction={
          isPrototypePreview ? (
            <StatusBadge status="In Progress" label="UI Preview" size="sm" />
          ) : null
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDetails({ isRefresh: true })}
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

        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIconBox}>
              <Ionicons name="wallet-outline" size={22} color={COLORS.white} />
            </View>
            <StatusBadge
              status={displayRecord.badgeStatus || displayRecord.status || 'Pending'}
              label={displayRecord.badgeLabel}
              size="sm"
            />
          </View>

          <Text style={styles.heroLabel}>
            {outstandingVal > 0 ? 'OUTSTANDING BALANCE' : 'MONTHLY RENT PAID IN FULL'}
          </Text>
          <Text style={styles.heroAmount}>
            {outstandingVal > 0
              ? formatINR(outstandingVal)
              : formatINR(displayRecord.paidAmount ?? displayRecord.amount)}
          </Text>
          <Text style={styles.heroTenant}>
            {displayRecord.tenantName} • {displayRecord.propertyName} (Flat{' '}
            {displayRecord.flatNumber})
          </Text>

          <View style={styles.heroStrip}>
            <View style={styles.heroCol}>
              <Text style={styles.heroColLabel}>Monthly Rent</Text>
              <Text style={styles.heroColValue}>
                {formatINR(displayRecord.expectedAmount)}
              </Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroCol}>
              <Text style={styles.heroColLabel}>Total Paid</Text>
              <Text style={styles.heroColValue}>
                {formatINR(displayRecord.paidAmount)}
              </Text>
            </View>
          </View>
        </View>

        <SectionHeader title="Rent Obligation Information" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Tenant</Text>
            <Text style={styles.value}>{displayRecord.tenantName}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Property &amp; Flat</Text>
            <Text style={styles.value}>
              {displayRecord.propertyName} • Flat {displayRecord.flatNumber}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Rent Month</Text>
            <Text style={styles.value}>
              {displayRecord.monthLabel || displayRecord.billingMonth || '—'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Due Date</Text>
            <View style={styles.dueDateValueWrap}>
              <Text style={styles.value}>
                {displayRecord.dueDate ? formatShortDate(displayRecord.dueDate) : '—'}
              </Text>
              {!isPrototypePreview && displayRecord.id && outstandingVal > 0 ? (
                <TouchableOpacity
                  onPress={openEditDueModal}
                  style={styles.changeDueBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Change rent due date"
                >
                  <Text style={styles.changeDueText}>Edit</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Outstanding Balance</Text>
            <Text
              style={[
                styles.value,
                { color: outstandingVal > 0 ? COLORS.warning : COLORS.success },
              ]}
            >
              {formatINR(outstandingVal)}
            </Text>
          </View>
        </View>

        {canRecordMore ? (
          <CustomButton
            title={
              displayRecord.paidAmount > 0
                ? 'Record Partial / Balance Payment'
                : 'Record Rent Payment'
            }
            variant="primary"
            leftIcon={<Ionicons name="add-circle-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.RECORD_PAYMENT, {
                rentRecordId: displayRecord.id,
                rentRecord: displayRecord,
              })
            }
            fullWidth
            style={styles.payMoreBtn}
          />
        ) : null}

        {/* Transaction Breakdown List (Partial & Full Payments) */}
        <SectionHeader
          title="Payment Transactions"
          subtitle={`${transactions.length} ${
            transactions.length === 1 ? 'entry' : 'entries'
          }`}
          actionLabel="All History"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.PAYMENT_HISTORY, {
              tenantId: displayRecord.tenantId,
              billingMonth: displayRecord.billingMonth,
            })
          }
        />

        {transactions.length > 0 ? (
          <View style={styles.card}>
            {transactions.map((tx, idx) => (
              <TouchableOpacity
                key={tx.id || `ptx-${idx}`}
                style={[
                  styles.txRow,
                  idx < transactions.length - 1 ? styles.dividerBottom : null,
                  heroTransaction?.id === tx.id ? styles.txRowHighlight : null,
                ]}
                onPress={async () => {
                  setSelectedTransaction(tx);
                  try {
                    const rec = await getReceiptByTransactionId(tx.id);
                    setLinkedReceipt(rec);
                  } catch {
                    setLinkedReceipt(null);
                  }
                }}
                activeOpacity={0.8}
              >
                <View style={styles.txCopy}>
                  <Text style={styles.txMethod}>
                    {tx.paymentMethod} • {formatShortDate(tx.paymentDate)}
                  </Text>
                  <Text style={styles.txMeta}>
                    {tx.receiptNumber ? `Receipt: ${tx.receiptNumber}` : 'Receipt recorded'}
                    {tx.transactionReference ? ` • Ref: ${tx.transactionReference}` : ''}
                  </Text>
                  {tx.notes ? <Text style={styles.txNotes}>{tx.notes}</Text> : null}
                </View>
                <Text style={styles.txAmount}>{formatINR(tx.amount)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="receipt-outline"
            title="No payments recorded yet"
            description="Partial or full rent payments against this month will appear here in order."
            style={styles.sectionGap}
          />
        )}

        <SectionHeader
          title="Digital Receipt"
          actionLabel={!isPrototypePreview ? 'Receipt Archive' : undefined}
          onActionPress={
            !isPrototypePreview
              ? () =>
                  navigation?.navigate(STACK_ROUTES.RECEIPT_HISTORY, {
                    tenantId: displayRecord.tenantId,
                    billingMonth: displayRecord.billingMonth,
                  })
              : undefined
          }
        />
        <View style={styles.card}>
          {!isPrototypePreview && heroTransaction?.id ? (
            <>
              <View style={styles.receiptMetaRow}>
                <View style={styles.txCopy}>
                  <Text style={styles.receiptTitleText}>
                    {linkedReceipt?.receiptNumber ||
                      heroTransaction.receiptNumber ||
                      'Rent Receipt'}
                  </Text>
                  <Text style={styles.receiptDescriptionCompact}>
                    Receipt for {formatINR(heroTransaction.amount)} via{' '}
                    {heroTransaction.paymentMethod} on{' '}
                    {formatShortDate(heroTransaction.paymentDate)}
                  </Text>
                </View>
                <StatusBadge
                  status={
                    linkedReceipt?.pdfExists &&
                    linkedReceipt?.generationStatus === 'Generated'
                      ? 'Paid'
                      : linkedReceipt?.generationStatus === 'Failed'
                      ? 'Overdue'
                      : 'Pending'
                  }
                  label={linkedReceipt?.generationStatus || 'Ready'}
                  size="sm"
                />
              </View>

              {receiptActionError ? (
                <Text style={styles.receiptErrorText} accessibilityRole="alert">
                  {receiptActionError}
                </Text>
              ) : null}

              <View style={styles.receiptBtnRow}>
                <CustomButton
                  title="View Receipt"
                  variant="primary"
                  loading={pdfBusy}
                  disabled={pdfBusy}
                  leftIcon={
                    <Ionicons name="eye-outline" size={17} color={COLORS.white} />
                  }
                  onPress={handleOpenDigitalReceipt}
                  style={styles.receiptHalfBtn}
                />
                <CustomButton
                  title="Share Receipt"
                  variant="secondary"
                  loading={pdfBusy}
                  disabled={pdfBusy}
                  leftIcon={
                    <Ionicons
                      name="share-social-outline"
                      size={17}
                      color={COLORS.white}
                    />
                  }
                  onPress={handleShareDigitalReceipt}
                  style={styles.receiptHalfBtn}
                />
              </View>

              <CustomButton
                title="Open Receipt Details"
                variant="outlined"
                disabled={pdfBusy}
                leftIcon={
                  <Ionicons
                    name="receipt-outline"
                    size={17}
                    color={COLORS.primaryNavy}
                  />
                }
                onPress={() =>
                  navigation?.navigate(STACK_ROUTES.RECEIPT_DETAILS, {
                    receiptId: linkedReceipt?.id || '',
                    transactionId: heroTransaction.id,
                    receipt: linkedReceipt || null,
                  })
                }
                fullWidth
              />
            </>
          ) : (
            <>
              <Text style={styles.receiptDescription}>
                Digital PDF rent receipts can be generated, opened, and shared for
                any recorded rent payment transaction.
              </Text>

              {receiptPreviewVisible ? (
                <View style={styles.receiptNotice}>
                  <Ionicons
                    name="receipt-outline"
                    size={18}
                    color={COLORS.primaryNavy}
                    style={styles.noticeIcon}
                  />
                  <Text style={styles.noticeText}>
                    Receipt summary ready once a rent payment is recorded.
                  </Text>
                </View>
              ) : null}

              <CustomButton
                title={
                  receiptPreviewVisible ? 'Hide Receipt Info' : 'Open Receipt Section'
                }
                variant="primary"
                leftIcon={
                  <Ionicons name="receipt-outline" size={18} color={COLORS.white} />
                }
                onPress={() => setReceiptPreviewVisible((prev) => !prev)}
                fullWidth
              />
            </>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={dueModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => !savingDueDate && setDueModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Rent Due Date</Text>
            <Text style={styles.modalSubtitle}>
              Updating the due date automatically cancels old reminders and schedules updated local alerts.
            </Text>
            <CustomInput
              label="Due Date (YYYY-MM-DD)"
              value={dueDateInput}
              onChangeText={(text) => {
                setDueDateInput(text);
                setDueDateError('');
              }}
              placeholder="2027-01-10"
              error={dueDateError}
            />
            <View style={styles.modalActions}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                disabled={savingDueDate}
                onPress={() => setDueModalVisible(false)}
                style={styles.receiptHalfBtn}
              />
              <CustomButton
                title="Save Date"
                variant="primary"
                loading={savingDueDate}
                disabled={savingDueDate}
                onPress={handleSaveDueDate}
                style={styles.receiptHalfBtn}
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
    paddingTop: SPACING.LG,
  },
  centerWrapper: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.XL,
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
  bannerIcon: {
    marginRight: SPACING.SM,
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
  heroLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
  },
  heroAmount: {
    ...TYPOGRAPHY.financialHero,
    color: COLORS.white,
    marginVertical: SPACING.XS,
  },
  heroTenant: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
    marginBottom: SPACING.MD,
  },
  heroStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.SM + 2,
    paddingHorizontal: SPACING.MD,
  },
  heroCol: {
    flex: 1,
    alignItems: 'center',
  },
  heroDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  heroColLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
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
  dividerBottom: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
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
  payMoreBtn: {
    marginBottom: SPACING.XXL,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.MD,
    gap: SPACING.MD,
  },
  txRowHighlight: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.SM,
  },
  txCopy: {
    flex: 1,
  },
  txMethod: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  txMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  txNotes: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    marginTop: 4,
  },
  txAmount: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 16,
    color: COLORS.success,
  },
  receiptDescription: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
  receiptNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  noticeIcon: {
    marginRight: SPACING.SM,
  },
  noticeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
  receiptMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  receiptTitleText: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  receiptDescriptionCompact: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  receiptErrorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginBottom: SPACING.MD,
  },
  receiptBtnRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  receiptHalfBtn: {
    flex: 1,
  },
  dueDateValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
  },
  changeDueBtn: {
    paddingHorizontal: SPACING.SM,
    paddingVertical: 2,
    borderRadius: RADIUS.small,
    backgroundColor: COLORS.primaryNavySoft,
  },
  changeDueText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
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
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.XL,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    marginBottom: SPACING.XS,
  },
  modalSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: SPACING.LG,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
});
