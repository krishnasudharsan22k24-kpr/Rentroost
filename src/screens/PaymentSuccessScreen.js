import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  ensureReceiptForTransaction,
  ensureReceiptPdf,
  getReceiptById,
  getRentRecordById,
} from '../database';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { openReceiptPdf, shareReceiptPdf } from '../utils/receiptPdf';

/**
 * Post-payment confirmation screen providing instant View Receipt PDF,
 * Share Receipt PDF, and failure-safe PDF regeneration retry without duplicate payment risk.
 */
export default function PaymentSuccessScreen({ navigation, route }) {
  const params = route?.params || {};
  const initialReceipt = params.receipt || null;
  const receiptIdParam = params.receiptId || initialReceipt?.id || '';
  const transactionIdParam = params.transactionId || initialReceipt?.paymentTransactionId || '';
  const rentRecordIdParam = params.rentRecordId || initialReceipt?.rentRecordId || '';

  const [receipt, setReceipt] = useState(initialReceipt);
  const [rentRecord, setRentRecord] = useState(params.rentRecord || null);
  const [loading, setLoading] = useState(!initialReceipt && Boolean(receiptIdParam || transactionIdParam));
  const [pdfError, setPdfError] = useState(params.receiptError || '');
  const [statusNotice, setStatusNotice] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const refreshContext = useCallback(async () => {
    try {
      const [loadedReceipt, loadedRent] = await Promise.all([
        receiptIdParam
          ? getReceiptById(receiptIdParam)
          : transactionIdParam
          ? ensureReceiptForTransaction(transactionIdParam)
          : Promise.resolve(null),
        rentRecordIdParam ? getRentRecordById(rentRecordIdParam) : Promise.resolve(null),
      ]);

      if (loadedReceipt) {
        setReceipt(loadedReceipt);
        if (loadedReceipt.generationError && !loadedReceipt.pdfExists) {
          setPdfError(loadedReceipt.generationError);
        }
      }
      if (loadedRent) setRentRecord(loadedRent);
    } catch {
      // Keep incoming params snapshot cleanly if refresh fails
    } finally {
      setLoading(false);
    }
  }, [receiptIdParam, transactionIdParam, rentRecordIdParam]);

  useEffect(() => {
    refreshContext();
  }, [refreshContext]);

  const handleViewReceipt = async () => {
    if (!receipt?.id || busyAction) return;
    setBusyAction('view');
    setPdfError('');
    setStatusNotice('');

    try {
      const ensured = await ensureReceiptPdf(receipt.id);
      setReceipt(ensured.receipt);
      await openReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Receipt ${ensured.receipt.receiptNumber}`
      );
      if (ensured.regenerated) {
        setStatusNotice(`PDF regenerated and opened (${ensured.receipt.receiptNumber}).`);
      }
    } catch (error) {
      setPdfError(error?.message || 'Unable to generate or open PDF receipt.');
    } finally {
      setBusyAction('');
    }
  };

  const handleShareReceipt = async () => {
    if (!receipt?.id || busyAction) return;
    setBusyAction('share');
    setPdfError('');
    setStatusNotice('');

    try {
      const ensured = await ensureReceiptPdf(receipt.id);
      setReceipt(ensured.receipt);
      await shareReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Share Rent Receipt ${ensured.receipt.receiptNumber}`
      );
    } catch (error) {
      setPdfError(error?.message || 'Unable to share PDF receipt.');
    } finally {
      setBusyAction('');
    }
  };

  const handleRetryPdf = async () => {
    if (!receipt?.id || busyAction) return;
    setBusyAction('retry');
    setPdfError('');
    setStatusNotice('');

    try {
      const ensured = await ensureReceiptPdf(receipt.id);
      setReceipt(ensured.receipt);
      setStatusNotice(
        `Receipt PDF "${ensured.receipt.receiptNumber}" generated successfully without touching payment records.`
      );
    } catch (error) {
      setPdfError(error?.message || 'PDF generation retry failed.');
    } finally {
      setBusyAction('');
    }
  };

  const goToPaymentsTab = () => {
    navigation?.navigate(STACK_ROUTES.MAIN_TABS, {
      screen: TAB_ROUTES.PAYMENTS,
      params: {
        successMessage: params.successMessage || 'Rent payment recorded successfully.',
      },
    });
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header title="Payment Recorded" subtitle="Preparing Receipt" />
        <LoadingIndicator fullScreen message="Preparing receipt details..." />
      </View>
    );
  }

  const amountReceived =
    receipt?.amountReceived ?? params.transaction?.amount ?? 0;
  const totalPaid =
    receipt?.totalPaidAfterTransaction ?? rentRecord?.paidAmount ?? amountReceived;
  const outstanding =
    receipt?.outstandingAfterTransaction ?? rentRecord?.outstandingBalance ?? 0;
  const isPaidFull = outstanding <= 0;
  const pdfReady = Boolean(receipt?.pdfExists && receipt?.generationStatus === 'Generated');

  return (
    <View style={styles.screen}>
      <Header
        title="Payment Recorded"
        subtitle={receipt?.receiptNumber || 'Rent Receipt Ready'}
        showBack
        onBackPress={goToPaymentsTab}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Confirmation Hero */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.checkBadge}>
              <Ionicons
                name="checkmark-circle"
                size={30}
                color={COLORS.secondaryEmerald}
              />
            </View>
            <StatusBadge
              status={isPaidFull ? 'Paid' : 'Partial'}
              label={isPaidFull ? 'PAID IN FULL' : 'PARTIAL PAYMENT'}
              size="sm"
            />
          </View>

          <Text style={styles.heroTitle}>Rent Payment Saved</Text>
          <Text style={styles.heroAmount}>{formatINR(amountReceived)}</Text>
          <Text style={styles.heroMeta}>
            {receipt?.tenantName || 'Tenant'} • {receipt?.monthLabel || 'Monthly Rent'}
          </Text>

          <View style={styles.heroStrip}>
            <View style={styles.heroCol}>
              <Text style={styles.heroColLabel}>Total Paid</Text>
              <Text style={styles.heroColValue}>{formatINR(totalPaid)}</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroCol}>
              <Text style={styles.heroColLabel}>Outstanding</Text>
              <Text style={styles.heroColValue}>{formatINR(outstanding)}</Text>
            </View>
          </View>
        </View>

        {statusNotice ? (
          <View style={styles.successBanner} accessibilityRole="text">
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={styles.bannerIcon}
            />
            <Text style={styles.successText}>{statusNotice}</Text>
          </View>
        ) : null}

        {pdfError ? (
          <View style={styles.warnBanner} accessibilityRole="alert">
            <Ionicons
              name="warning-outline"
              size={20}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <View style={styles.warnCopy}>
              <Text style={styles.warnTitle}>
                Payment Saved • PDF Generation Needs Retry
              </Text>
              <Text style={styles.warnSub}>
                Your rent payment and receipt number ({receipt?.receiptNumber || 'Saved'})
                are safely stored in SQLite. {pdfError}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Receipt Summary Card */}
        <SectionHeader
          title="Receipt Details"
          actionLabel="Inspect"
          onActionPress={() =>
            receipt?.id
              ? navigation?.navigate(STACK_ROUTES.RECEIPT_DETAILS, {
                  receiptId: receipt.id,
                  receipt,
                })
              : null
          }
        />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Receipt Number</Text>
            <Text style={styles.value}>{receipt?.receiptNumber || 'Pending'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Property &amp; Flat</Text>
            <Text style={styles.value}>
              {receipt?.propertyName || '—'} • Flat {receipt?.flatNumber || '—'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Payment Date</Text>
            <Text style={styles.value}>
              {receipt?.paymentDate ? formatShortDate(receipt.paymentDate) : '—'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Payment Method</Text>
            <Text style={styles.value}>{receipt?.paymentMethod || 'UPI'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>PDF File Status</Text>
            <StatusBadge
              status={pdfReady ? 'Paid' : pdfError ? 'Overdue' : 'Pending'}
              label={pdfReady ? 'PDF Ready' : pdfError ? 'Retry Needed' : 'Pending'}
              size="sm"
            />
          </View>
        </View>

        {/* Primary Receipt Actions */}
        <View style={styles.actionsCard}>
          <View style={styles.twoButtonsRow}>
            <CustomButton
              title="View Receipt"
              variant="primary"
              loading={busyAction === 'view'}
              disabled={Boolean(busyAction) || !receipt?.id}
              leftIcon={<Ionicons name="document-text-outline" size={18} color={COLORS.white} />}
              onPress={handleViewReceipt}
              style={styles.halfBtn}
            />
            <CustomButton
              title="Share Receipt"
              variant="secondary"
              loading={busyAction === 'share'}
              disabled={Boolean(busyAction) || !receipt?.id}
              leftIcon={<Ionicons name="share-social-outline" size={18} color={COLORS.white} />}
              onPress={handleShareReceipt}
              style={styles.halfBtn}
            />
          </View>

          {!pdfReady && receipt?.id ? (
            <CustomButton
              title="Retry PDF Generation"
              variant="outlined"
              loading={busyAction === 'retry'}
              disabled={Boolean(busyAction)}
              leftIcon={<Ionicons name="refresh-outline" size={18} color={COLORS.primaryNavy} />}
              onPress={handleRetryPdf}
              fullWidth
              style={styles.btnGap}
            />
          ) : null}

          {receipt?.id ? (
            <CustomButton
              title="View Full Receipt Sheet"
              variant="outlined"
              disabled={Boolean(busyAction)}
              leftIcon={<Ionicons name="receipt-outline" size={18} color={COLORS.primaryNavy} />}
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.RECEIPT_DETAILS, {
                  receiptId: receipt.id,
                  receipt,
                })
              }
              fullWidth
              style={styles.btnGap}
            />
          ) : null}

          <TouchableOpacity
            style={styles.doneLink}
            onPress={goToPaymentsTab}
            accessibilityRole="button"
            accessibilityLabel="Back to Payments"
          >
            <Text style={styles.doneLinkText}>Done • Return to Payments</Text>
          </TouchableOpacity>
        </View>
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
  heroCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XL,
    ...SHADOWS.propertyCard,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  checkBadge: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.card,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    ...TYPOGRAPHY.label,
    fontSize: 11,
    color: COLORS.secondaryEmeraldSoft,
  },
  heroAmount: {
    ...TYPOGRAPHY.financialHero,
    color: COLORS.white,
    marginVertical: SPACING.XS,
  },
  heroMeta: {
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
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  warnCopy: {
    flex: 1,
  },
  warnTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 13,
    color: COLORS.error,
    marginBottom: 2,
  },
  warnSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XL,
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
  actionsCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  twoButtonsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  halfBtn: {
    flex: 1,
  },
  btnGap: {
    marginBottom: SPACING.MD,
  },
  doneLink: {
    alignItems: 'center',
    paddingVertical: SPACING.SM,
  },
  doneLinkText: {
    ...TYPOGRAPHY.button,
    color: COLORS.primaryNavy,
  },
});
