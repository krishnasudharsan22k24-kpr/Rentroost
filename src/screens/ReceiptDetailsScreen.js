import { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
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
import {
  ensureReceiptForTransaction,
  ensureReceiptPdf,
  generateAndStoreReceiptPdf,
  getReceiptById,
} from '../database';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { openReceiptPdf, shareReceiptPdf } from '../utils/receiptPdf';

/**
 * Full-screen digital & PDF receipt inspector showing Landlord info, Tenant info,
 * cumulative partial-payment breakdown, acknowledgement signature block, and PDF Open/Share/Regenerate actions.
 */
export default function ReceiptDetailsScreen({ navigation, route, receipt: propReceipt }) {
  const incoming = propReceipt || route?.params?.receipt || null;
  const receiptId = route?.params?.receiptId || incoming?.id || '';
  const transactionId =
    route?.params?.transactionId || incoming?.paymentTransactionId || '';

  const [receipt, setReceipt] = useState(incoming);
  const [loading, setLoading] = useState(!incoming && Boolean(receiptId || transactionId));
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');

  const loadReceipt = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!receiptId && !transactionId) {
        setLoading(false);
        if (!incoming) {
          setLoadError('Receipt ID is missing.');
        }
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!incoming) {
        setLoading(true);
      }
      setLoadError('');

      try {
        const record = receiptId
          ? await getReceiptById(receiptId)
          : await ensureReceiptForTransaction(transactionId);

        if (!record) {
          if (!incoming) {
            setReceipt(null);
            setLoadError('Rent receipt could not be found in SQLite storage.');
          }
          return;
        }
        setReceipt(record);
      } catch (error) {
        if (!incoming) {
          setLoadError(
            error?.message || 'Unable to load rent receipt details.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [receiptId, transactionId, incoming]
  );

  useEffect(() => {
    loadReceipt();
  }, [loadReceipt]);

  const handleBack = () => {
    if (busyAction) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleOpenPdf = async () => {
    if (!receipt?.id || busyAction) return;
    setBusyAction('open');
    setActionError('');
    setFeedback('');

    try {
      const ensured = await ensureReceiptPdf(receipt.id);
      setReceipt(ensured.receipt);
      await openReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Receipt ${ensured.receipt.receiptNumber}`
      );
      if (ensured.regenerated) {
        setFeedback(
          `Missing PDF was regenerated from stored SQLite transaction data (${ensured.receipt.receiptNumber}).`
        );
      }
    } catch (error) {
      setActionError(error?.message || 'Unable to open receipt PDF.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSharePdf = async () => {
    if (!receipt?.id || busyAction) return;
    setBusyAction('share');
    setActionError('');
    setFeedback('');

    try {
      const ensured = await ensureReceiptPdf(receipt.id);
      setReceipt(ensured.receipt);
      await shareReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Share Rent Receipt ${ensured.receipt.receiptNumber}`
      );
    } catch (error) {
      setActionError(error?.message || 'Unable to share receipt PDF.');
    } finally {
      setBusyAction('');
    }
  };

  const handleRegeneratePdf = async () => {
    if (!receipt?.id || busyAction) return;
    setBusyAction('regen');
    setActionError('');
    setFeedback('');

    try {
      const res = await generateAndStoreReceiptPdf(receipt.id, { throwOnError: true });
      setReceipt(res.receipt);
      setFeedback(
        `PDF regenerated and stored securely for ${res.receipt.receiptNumber}. No duplicate payment was created.`
      );
    } catch (error) {
      setActionError(error?.message || 'Failed to regenerate receipt PDF.');
    } finally {
      setBusyAction('');
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Receipt Details"
          subtitle="Loading Receipt"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading rent receipt..." />
      </View>
    );
  }

  if (loadError || !receipt) {
    return (
      <View style={styles.screen}>
        <Header
          title="Receipt Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="receipt-outline"
            title="Receipt Not Found"
            description={loadError || 'This receipt record could not be loaded.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const isPaidInFull = Number(receipt.outstandingAfterTransaction || 0) <= 0;
  const pdfReady = Boolean(receipt.pdfExists && receipt.generationStatus === 'Generated');

  return (
    <View style={styles.screen}>
      <Header
        title="Receipt Details"
        subtitle={receipt.receiptNumber}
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
            onRefresh={() => loadReceipt({ isRefresh: true })}
            colors={[COLORS.primaryNavy]}
            tintColor={COLORS.primaryNavy}
          />
        }
      >
        {feedback ? (
          <View style={styles.successBanner} accessibilityRole="text">
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={styles.bannerIcon}
            />
            <Text style={styles.successText}>{feedback}</Text>
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorBannerText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Formatted Receipt Document Preview */}
        <View style={styles.receiptPaper}>
          {/* Header */}
          <View style={styles.paperHeader}>
            <View>
              <Text style={styles.paperBrand}>RentRoost</Text>
              <Text style={styles.paperTitle}>RENT PAYMENT RECEIPT</Text>
            </View>
            <View style={styles.paperHeaderRight}>
              <Text style={styles.paperReceiptNo}>{receipt.receiptNumber}</Text>
              <Text style={styles.paperDate}>
                Issued {formatShortDate(receipt.generatedDate || receipt.createdAt)}
              </Text>
            </View>
          </View>

          {/* Landlord & Tenant Information */}
          <View style={styles.partySection}>
            <View style={styles.partyBox}>
              <Text style={styles.partyHeading}>LANDLORD INFORMATION</Text>
              <Text style={styles.partyName}>
                {receipt.landlordName || receipt.landlordBusinessName}
              </Text>
              {receipt.landlordBusinessName &&
              receipt.landlordBusinessName !== receipt.landlordName ? (
                <Text style={styles.partyLine}>{receipt.landlordBusinessName}</Text>
              ) : null}
              {receipt.landlordPhone ? (
                <Text style={styles.partyLine}>Phone: {receipt.landlordPhone}</Text>
              ) : null}
              {receipt.landlordEmail ? (
                <Text style={styles.partyLine}>Email: {receipt.landlordEmail}</Text>
              ) : null}
              <Text style={styles.partyLine}>Address: {receipt.propertyAddress}</Text>
            </View>

            <View style={styles.partyBox}>
              <Text style={styles.partyHeading}>TENANT INFORMATION</Text>
              <Text style={styles.partyName}>{receipt.tenantName}</Text>
              <Text style={styles.partyLine}>Phone: {receipt.tenantPhone || '—'}</Text>
              <Text style={styles.partyLine}>
                Property: {receipt.propertyName} • Flat {receipt.flatNumber}
              </Text>
            </View>
          </View>

          {/* Payment Information */}
          <View style={styles.paymentSection}>
            <View style={styles.statusHeader}>
              <Text style={styles.partyHeading}>PAYMENT INFORMATION</Text>
              <StatusBadge
                status={isPaidInFull ? 'Paid' : 'Partial'}
                label={isPaidInFull ? 'PAID IN FULL' : 'PARTIAL'}
                size="sm"
              />
            </View>

            {[
              ['Receipt Number', receipt.receiptNumber],
              ['Rent Month & Year', receipt.monthLabel],
              ['Monthly Rent Amount', formatINR(receipt.monthlyRent)],
              ['Amount Received', formatINR(receipt.amountReceived), COLORS.success],
              ['Total Paid Up To Receipt', formatINR(receipt.totalPaidAfterTransaction)],
              [
                'Remaining Outstanding',
                formatINR(receipt.outstandingAfterTransaction),
                isPaidInFull ? COLORS.success : COLORS.warning,
              ],
              ['Payment Date', formatShortDate(receipt.paymentDate)],
              ['Payment Method', receipt.paymentMethod],
              ...(receipt.transactionReference
                ? [['Transaction Reference', receipt.transactionReference]]
                : []),
            ].map(([label, value, color], idx, arr) => (
              <View key={label}>
                <View style={styles.row}>
                  <Text style={styles.label}>{label}</Text>
                  <Text style={[styles.value, color ? { color } : null]}>{value}</Text>
                </View>
                {idx < arr.length - 1 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </View>

          {/* Footer Acknowledgement & Signature */}
          <View style={styles.paperFooter}>
            <Text style={styles.ackText}>
              Received with thanks {formatINR(receipt.amountReceived)} from{' '}
              {receipt.tenantName} towards rent for {receipt.propertyName} (Flat{' '}
              {receipt.flatNumber}) for {receipt.monthLabel}.
            </Text>
            <View style={styles.footerBottomRow}>
              <Text style={styles.generatedBy}>Generated by RentRoost</Text>
              <View style={styles.sigArea}>
                <View style={styles.sigLine} />
                <Text style={styles.sigLabel}>Landlord Signature</Text>
              </View>
            </View>
          </View>
        </View>

        {/* PDF File Status & Actions */}
        <SectionHeader title="PDF Document & Sharing" />
        <View style={styles.card}>
          <View style={styles.pdfStatusRow}>
            <View style={styles.pdfIconBox}>
              <Ionicons
                name={pdfReady ? 'document-attach-outline' : 'warning-outline'}
                size={20}
                color={pdfReady ? COLORS.success : COLORS.warning}
              />
            </View>
            <View style={styles.pdfMetaCopy}>
              <Text style={styles.pdfTitle}>
                {pdfReady
                  ? `${receipt.receiptNumber}.pdf`
                  : receipt.generationStatus === 'Missing PDF'
                  ? 'PDF Missing on Storage'
                  : 'PDF Pending / Retry'}
              </Text>
              <Text style={styles.pdfSub}>
                {pdfReady
                  ? `${
                      receipt.pdfSize
                        ? `${Math.max(1, Math.round(receipt.pdfSize / 1024))} KB • `
                        : ''
                    }Saved locally on device`
                  : 'Tap Open PDF or Regenerate PDF to recreate the PDF from stored payment data'}
              </Text>
            </View>
            <StatusBadge
              status={
                pdfReady
                  ? 'Paid'
                  : receipt.generationStatus === 'Failed'
                  ? 'Overdue'
                  : 'Pending'
              }
              label={receipt.generationStatus}
              size="sm"
            />
          </View>

          <View style={styles.actionButtonsRow}>
            <CustomButton
              title="Open PDF"
              variant="primary"
              loading={busyAction === 'open'}
              disabled={Boolean(busyAction)}
              leftIcon={<Ionicons name="eye-outline" size={18} color={COLORS.white} />}
              onPress={handleOpenPdf}
              style={styles.halfBtn}
            />
            <CustomButton
              title="Share Receipt"
              variant="secondary"
              loading={busyAction === 'share'}
              disabled={Boolean(busyAction)}
              leftIcon={<Ionicons name="share-social-outline" size={18} color={COLORS.white} />}
              onPress={handleSharePdf}
              style={styles.halfBtn}
            />
          </View>

          <CustomButton
            title={pdfReady ? 'Regenerate PDF' : 'Retry PDF Generation'}
            variant="outlined"
            loading={busyAction === 'regen'}
            disabled={Boolean(busyAction)}
            leftIcon={<Ionicons name="refresh-outline" size={18} color={COLORS.primaryNavy} />}
            onPress={handleRegeneratePdf}
            fullWidth
          />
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
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  receiptPaper: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: SPACING.XXL,
    ...SHADOWS.propertyCard,
  },
  paperHeader: {
    backgroundColor: COLORS.primaryNavy,
    padding: SPACING.LG,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.SM,
  },
  paperBrand: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.white,
  },
  paperTitle: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
    marginTop: 2,
  },
  paperHeaderRight: {
    alignItems: 'flex-end',
  },
  paperReceiptNo: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.white,
  },
  paperDate: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: '#CBD5E1',
    marginTop: 2,
  },
  partySection: {
    padding: SPACING.LG,
    gap: SPACING.MD,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  partyBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  partyHeading: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.XS,
  },
  partyName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
    marginBottom: 2,
  },
  partyLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  paymentSection: {
    padding: SPACING.LG,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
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
  paperFooter: {
    backgroundColor: COLORS.surfaceAlt,
    padding: SPACING.LG,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  ackText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    lineHeight: 18,
    marginBottom: SPACING.LG,
  },
  footerBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.LG,
  },
  generatedBy: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  sigArea: {
    alignItems: 'flex-end',
    minWidth: 130,
  },
  sigLine: {
    width: '100%',
    height: 22,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.secondaryText,
    marginBottom: 4,
  },
  sigLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  pdfStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  pdfIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfMetaCopy: {
    flex: 1,
  },
  pdfTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  pdfSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  halfBtn: {
    flex: 1,
  },
});
