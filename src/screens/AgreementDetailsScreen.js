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
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  ConfirmationDialog,
  CustomButton,
  CustomInput,
  EmptyState,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  generateNextAgreementNumber,
  getAgreementById,
  renewAgreement,
  terminateAgreement,
  updateAgreement,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import {
  inspectAgreementDocument,
  persistAgreementDocument,
  shareAgreementDocument,
  validatePdfAsset,
  viewAgreementDocument,
} from '../utils/documentStorage';
import { formatINR, formatShortDate } from '../utils/formatters';
import { isValidISODate } from '../utils/validators';

function addDaysISO(isoDate, days) {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return new Date().toISOString().slice(0, 10);
  const ms = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return new Date(ms + days * 86400000).toISOString().slice(0, 10);
}

function addMonthsISO(isoDate, months) {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return new Date().toISOString().slice(0, 10);
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1 + months, Number(parts[2])));
  return d.toISOString().slice(0, 10);
}

/**
 * Rental agreement details screen backed by SQLite with PDF persistence, viewing,
 * sharing, Edit, Renew Agreement modal, and ConfirmationDialog-guarded Termination.
 */
export default function AgreementDetailsScreen({ navigation, route, agreement: propItem }) {
  const incoming = propItem || route?.params?.agreement || null;
  const agreementId = route?.params?.agreementId || incoming?.id || '';

  const [agreement, setAgreement] = useState(incoming);
  const [docStatus, setDocStatus] = useState(() =>
    inspectAgreementDocument(incoming?.documentUri)
  );
  const [loading, setLoading] = useState(Boolean(agreementId) && !incoming);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);

  const [terminateDialogVisible, setTerminateDialogVisible] = useState(false);
  const [terminating, setTerminating] = useState(false);

  const [renewModalVisible, setRenewModalVisible] = useState(false);
  const [renewValues, setRenewValues] = useState({
    agreementNumber: '',
    startDate: '',
    endDate: '',
    monthlyRent: '',
    securityDeposit: '',
    renewalDate: '',
  });
  const [renewError, setRenewError] = useState('');
  const [renewing, setRenewing] = useState(false);

  const hasLoadedRef = useRef(false);

  const loadDetails = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!agreementId) {
        setLoading(false);
        if (!incoming) {
          setLoadError('Agreement ID is missing.');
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
        const record = await getAgreementById(agreementId);
        if (!record) {
          if (!incoming || hasLoadedRef.current) {
            setAgreement(null);
            setLoadError('Rental agreement could not be found in SQLite storage.');
          }
          return;
        }
        hasLoadedRef.current = true;
        setAgreement(record);
        setDocStatus(inspectAgreementDocument(record.documentUri));
      } catch (error) {
        if (!incoming) {
          setLoadError(
            error?.message || 'Unable to load agreement details from database.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [agreementId, incoming]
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
  }, [agreementId]);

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
    if (terminating || renewing || pdfBusy) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleAttachOrReplacePdf = async () => {
    if (!agreement?.id || pdfBusy) return;
    setPdfBusy(true);
    setActionError('');

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (!result.canceled && Array.isArray(result.assets) && result.assets[0]) {
        const asset = result.assets[0];
        validatePdfAsset(asset);
        const persisted = await persistAgreementDocument(
          asset,
          agreement.agreementNumber || agreement.id
        );
        const updated = await updateAgreement(agreement.id, {
          documentUri: persisted.uri,
          documentName: persisted.name,
          documentSize: persisted.size,
        });
        setAgreement(updated);
        setDocStatus(inspectAgreementDocument(updated.documentUri));
        setFeedbackMessage(`PDF "${persisted.name}" saved persistently.`);
      }
    } catch (error) {
      setActionError(error?.message || 'Unable to attach PDF document.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleViewPdf = async () => {
    if (!agreement?.documentUri || pdfBusy) return;
    setPdfBusy(true);
    setActionError('');
    try {
      await viewAgreementDocument(
        agreement.documentUri,
        agreement.agreementNumber || 'Rental Agreement'
      );
    } catch (error) {
      setActionError(error?.message || 'Unable to open PDF document.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleSharePdf = async () => {
    if (!agreement?.documentUri || pdfBusy) return;
    setPdfBusy(true);
    setActionError('');
    try {
      await shareAgreementDocument(
        agreement.documentUri,
        `Share ${agreement.agreementNumber}`
      );
    } catch (error) {
      setActionError(error?.message || 'Unable to share PDF document.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleOpenRenewModal = async () => {
    if (!agreement) return;
    setRenewError('');
    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultStart =
      agreement.status === 'Expired' && agreement.endDate
        ? addDaysISO(agreement.endDate, 1)
        : todayStr;
    const defaultEnd = addMonthsISO(defaultStart, 11);
    const nextNo = await generateNextAgreementNumber();

    setRenewValues({
      agreementNumber: nextNo,
      startDate: defaultStart,
      endDate: defaultEnd,
      monthlyRent: String(agreement.monthlyRent || ''),
      securityDeposit: String(agreement.securityDeposit || 0),
      renewalDate: '',
    });
    setRenewModalVisible(true);
  };

  const handleSubmitRenewal = async () => {
    if (!agreement?.id || renewing) return;
    setRenewError('');

    const start = renewValues.startDate.trim();
    const end = renewValues.endDate.trim();
    const rent = Number(renewValues.monthlyRent);

    if (!renewValues.agreementNumber.trim()) {
      setRenewError('Renewal agreement number is required.');
      return;
    }
    if (!isValidISODate(start) || !isValidISODate(end) || end <= start) {
      setRenewError('Provide valid Start and End dates (End Date must be after Start Date).');
      return;
    }
    if (!Number.isFinite(rent) || rent <= 0) {
      setRenewError('Monthly rent must be greater than ₹0.');
      return;
    }

    setRenewing(true);
    try {
      const renewed = await renewAgreement(agreement.id, {
        agreementNumber: renewValues.agreementNumber.trim(),
        startDate: start,
        endDate: end,
        monthlyRent: rent,
        securityDeposit: Number(renewValues.securityDeposit || 0),
        renewalDate: renewValues.renewalDate.trim(),
      });
      setRenewModalVisible(false);
      setAgreement(renewed);
      setDocStatus(inspectAgreementDocument(renewed.documentUri));
      setFeedbackMessage(
        `Renewed! Created agreement "${renewed.agreementNumber}" while preserving previous agreement history.`
      );
    } catch (error) {
      setRenewError(error?.message || 'Unable to renew rental agreement.');
    } finally {
      setRenewing(false);
    }
  };

  const handleConfirmTerminate = async () => {
    if (!agreement?.id || terminating) return;
    setTerminating(true);
    setActionError('');

    try {
      const updated = await terminateAgreement(agreement.id);
      setTerminateDialogVisible(false);
      setAgreement(updated);
      setFeedbackMessage(
        `Agreement "${updated.agreementNumber}" terminated. Historical record preserved.`
      );
    } catch (error) {
      setTerminateDialogVisible(false);
      setActionError(error?.message || 'Unable to terminate agreement.');
    } finally {
      setTerminating(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Agreement Details"
          subtitle="Loading Contract"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading rental agreement..." />
      </View>
    );
  }

  if (loadError || !agreement) {
    return (
      <View style={styles.screen}>
        <Header
          title="Agreement Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="document-text-outline"
            title="Agreement Not Found"
            description={loadError || 'This rental agreement could not be loaded.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const canEdit =
    agreement.status !== 'Terminated' && agreement.status !== 'Expired';
  const canTerminate = agreement.status !== 'Terminated';
  const hasDocumentUri = Boolean(agreement.documentUri);
  const docMissing = hasDocumentUri && !docStatus.exists;

  return (
    <View style={styles.screen}>
      <Header
        title="Agreement Details"
        subtitle={agreement.agreementNumber}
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
            <TouchableOpacity
              onPress={() => setFeedbackMessage('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss notification"
            >
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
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
            <TouchableOpacity
              onPress={() => setActionError('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss error"
            >
              <Text style={styles.errorDismiss}>Close</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIconBox}>
              <Ionicons name="document-text-outline" size={22} color={COLORS.white} />
            </View>
            <StatusBadge status={agreement.status || 'Active'} size="sm" />
          </View>
          <Text style={styles.heroEyebrow}>AGREEMENT NUMBER</Text>
          <Text style={styles.heroTitle}>{agreement.agreementNumber}</Text>
          <Text style={styles.heroSubtitle}>
            {agreement.tenantName} • {agreement.propertyName} (Flat {agreement.flatNumber})
          </Text>
          {agreement.tenantPhone ? (
            <Text style={styles.heroPhone}>Phone: {agreement.tenantPhone}</Text>
          ) : null}
        </View>

        <SectionHeader title="Lease Terms & Financials" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Tenant</Text>
            <Text style={styles.value}>{agreement.tenantName || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Start Date</Text>
            <Text style={styles.value}>
              {agreement.startDate ? formatShortDate(agreement.startDate) : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>End Date</Text>
            <Text style={styles.value}>
              {agreement.endDate ? formatShortDate(agreement.endDate) : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Renewal Date</Text>
            <Text style={styles.value}>
              {agreement.renewalDate
                ? formatShortDate(agreement.renewalDate)
                : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Monthly Rent</Text>
            <Text style={[styles.value, styles.amountValue]}>
              {formatINR(agreement.monthlyRent)}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Security Deposit</Text>
            <Text style={[styles.value, styles.amountValue]}>
              {formatINR(agreement.securityDeposit)}
            </Text>
          </View>
        </View>

        {/* Linked Deposit Summary */}
        <SectionHeader
          title="Security Deposit Status"
          actionLabel={agreement.depositId ? 'View Deposit' : 'Deposits'}
          onActionPress={() =>
            agreement.depositId
              ? navigation?.navigate(STACK_ROUTES.DEPOSIT_DETAILS, {
                  depositId: agreement.depositId,
                })
              : navigation?.navigate(STACK_ROUTES.DEPOSITS)
          }
        />
        <View style={styles.card}>
          {agreement.depositRecorded ? (
            <>
              <View style={styles.row}>
                <Text style={styles.label}>Original Deposit</Text>
                <Text style={styles.value}>
                  {formatINR(agreement.depositOriginalAmount)}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.label}>Refunded</Text>
                <Text style={styles.value}>
                  {formatINR(agreement.depositRefundedAmount)}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.label}>Remaining Balance</Text>
                <Text style={[styles.value, styles.amountValue]}>
                  {formatINR(agreement.depositRemainingBalance)}
                </Text>
              </View>
            </>
          ) : (
            <Text style={styles.emptyDepositNote}>
              Deposit ledger entry not created yet. Manage or record deposits in Security Deposits.
            </Text>
          )}
        </View>

        {/* Attached PDF Management */}
        <SectionHeader title="Agreement PDF Document" />
        <View style={styles.card}>
          <View style={styles.pdfRow}>
            <View style={styles.pdfIconBox}>
              <Ionicons
                name={docMissing ? 'warning-outline' : 'attach-outline'}
                size={20}
                color={docMissing ? COLORS.error : COLORS.primaryNavy}
              />
            </View>
            <View style={styles.pdfInfo}>
              <Text style={styles.pdfTitle}>
                {agreement.documentName || 'No PDF attached'}
              </Text>
              <Text style={styles.pdfSubtitle}>
                {docMissing
                  ? 'Stored PDF file is missing on device storage. Re-attach the PDF.'
                  : hasDocumentUri
                  ? `${Math.max(
                      1,
                      Math.round((docStatus.size || agreement.documentSize || 1024) / 1024)
                    )} KB • Saved in persistent app storage`
                  : 'Attach a PDF lease document to view or share anytime'}
              </Text>
            </View>
          </View>

          {hasDocumentUri ? (
            <View style={styles.pdfActionsRow}>
              <CustomButton
                title="View PDF"
                variant="primary"
                leftIcon={
                  <Ionicons name="eye-outline" size={16} color={COLORS.white} />
                }
                disabled={pdfBusy || docMissing}
                onPress={handleViewPdf}
                style={styles.pdfActionBtn}
              />
              <CustomButton
                title="Share PDF"
                variant="secondary"
                leftIcon={
                  <Ionicons name="share-social-outline" size={16} color={COLORS.white} />
                }
                disabled={pdfBusy || docMissing}
                onPress={handleSharePdf}
                style={styles.pdfActionBtn}
              />
            </View>
          ) : null}

          {canEdit ? (
            <CustomButton
              title={hasDocumentUri ? 'Replace PDF Document' : 'Select PDF Document'}
              variant="outlined"
              loading={pdfBusy}
              disabled={pdfBusy}
              leftIcon={
                <Ionicons name="document-text-outline" size={18} color={COLORS.primaryNavy} />
              }
              onPress={handleAttachOrReplacePdf}
              fullWidth
            />
          ) : null}
        </View>

        {/* Agreement Actions */}
        <SectionHeader title="Agreement Actions" />
        <View style={styles.card}>
          {canEdit ? (
            <CustomButton
              title="Edit Agreement"
              variant="primary"
              leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.EDIT_AGREEMENT, {
                  agreementId: agreement.id,
                  agreement,
                })
              }
              fullWidth
              style={styles.actionGap}
            />
          ) : null}

          <CustomButton
            title="Renew Agreement"
            variant="secondary"
            leftIcon={<Ionicons name="refresh-outline" size={18} color={COLORS.white} />}
            onPress={handleOpenRenewModal}
            fullWidth
            style={canTerminate ? styles.actionGap : null}
          />

          {canTerminate ? (
            <CustomButton
              title="Terminate Agreement"
              variant="danger"
              leftIcon={
                <Ionicons name="close-circle-outline" size={18} color={COLORS.white} />
              }
              onPress={() => {
                setActionError('');
                setTerminateDialogVisible(true);
              }}
              fullWidth
            />
          ) : null}
        </View>
      </ScrollView>

      {/* Renewal Modal */}
      <Modal
        visible={renewModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => !renewing && setRenewModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Renew Rental Agreement</Text>
              <TouchableOpacity
                onPress={() => !renewing && setRenewModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close renewal dialog"
              >
                <Ionicons name="close" size={22} color={COLORS.secondaryText} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalSubtitle}>
                Creates a new agreement record while keeping &quot;{agreement.agreementNumber}&quot; intact in history.
              </Text>

              {renewError ? (
                <Text style={styles.renewErrorText} accessibilityRole="alert">
                  {renewError}
                </Text>
              ) : null}

              <CustomInput
                label="New Agreement Number"
                required
                value={renewValues.agreementNumber}
                onChangeText={(t) =>
                  setRenewValues((prev) => ({ ...prev, agreementNumber: t }))
                }
                editable={!renewing}
              />

              <View style={styles.rowInputs}>
                <CustomInput
                  label="Start Date"
                  required
                  value={renewValues.startDate}
                  onChangeText={(t) =>
                    setRenewValues((prev) => ({ ...prev, startDate: t }))
                  }
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  editable={!renewing}
                  style={styles.halfInput}
                />
                <CustomInput
                  label="End Date"
                  required
                  value={renewValues.endDate}
                  onChangeText={(t) =>
                    setRenewValues((prev) => ({ ...prev, endDate: t }))
                  }
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  editable={!renewing}
                  style={styles.halfInput}
                />
              </View>

              <View style={styles.rowInputs}>
                <CustomInput
                  label="Monthly Rent (₹)"
                  required
                  value={renewValues.monthlyRent}
                  onChangeText={(t) =>
                    setRenewValues((prev) => ({
                      ...prev,
                      monthlyRent: t.replace(/[^0-9.]/g, ''),
                    }))
                  }
                  keyboardType="numeric"
                  editable={!renewing}
                  style={styles.halfInput}
                />
                <CustomInput
                  label="Security Deposit (₹)"
                  required
                  value={renewValues.securityDeposit}
                  onChangeText={(t) =>
                    setRenewValues((prev) => ({
                      ...prev,
                      securityDeposit: t.replace(/[^0-9.]/g, ''),
                    }))
                  }
                  keyboardType="numeric"
                  editable={!renewing}
                  style={styles.halfInput}
                />
              </View>

              <View style={styles.modalActionsRow}>
                <CustomButton
                  title="Cancel"
                  variant="outlined"
                  disabled={renewing}
                  onPress={() => setRenewModalVisible(false)}
                  style={styles.modalActionBtn}
                />
                <CustomButton
                  title="Confirm Renewal"
                  variant="primary"
                  loading={renewing}
                  disabled={renewing}
                  onPress={handleSubmitRenewal}
                  style={styles.modalActionBtn}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
        visible={terminateDialogVisible}
        title="Terminate Agreement?"
        description={`Are you sure you want to terminate agreement "${agreement.agreementNumber}"? Historical lease details and any recorded security deposits will be preserved.`}
        cancelText="Cancel"
        confirmText="Terminate"
        confirmVariant="danger"
        loading={terminating}
        onCancel={() => !terminating && setTerminateDialogVisible(false)}
        onConfirm={handleConfirmTerminate}
      />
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
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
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
  errorDismiss: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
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
  heroTitle: {
    ...TYPOGRAPHY.mainHeading,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.white,
    marginVertical: SPACING.XS,
  },
  heroSubtitle: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
  },
  heroPhone: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmeraldSoft,
    marginTop: 4,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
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
  amountValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  emptyDepositNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  pdfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.LG,
    gap: SPACING.MD,
  },
  pdfIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfInfo: {
    flex: 1,
  },
  pdfTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
  },
  pdfSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  pdfActionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  pdfActionBtn: {
    flex: 1,
    minHeight: 42,
  },
  actionGap: {
    marginBottom: SPACING.MD,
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
  renewErrorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    marginBottom: SPACING.MD,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfInput: {
    flex: 1,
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
