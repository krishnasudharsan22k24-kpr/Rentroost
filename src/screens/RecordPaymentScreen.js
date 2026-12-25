import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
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
  FilterChipRow,
  Header,
  LoadingIndicator,
  StatusBadge,
} from '../components';
import {
  getRentRecordById,
  getRentRecords,
  recordRentPayment,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import {
  RENT_PAYMENT_METHODS,
  validateRentPaymentForm,
} from '../utils/validators';

/**
 * SQLite-backed rent payment recording screen supporting full and partial payments,
 * cumulative balance tracking, and manual UPI / Cash / Bank Transfer logging.
 */
export default function RecordPaymentScreen({ navigation, route }) {
  const incomingRecord = route?.params?.rentRecord || null;
  const requestedRentRecordId =
    route?.params?.rentRecordId || incomingRecord?.id || '';
  const requestedTenantId = route?.params?.tenantId || '';

  const [unpaidRecords, setUnpaidRecords] = useState([]);
  const [selectedRecord, setSelectedRecord] = useState(incomingRecord);
  const [loadingInit, setLoadingInit] = useState(!incomingRecord);
  const [pickerVisible, setPickerVisible] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [values, setValues] = useState({
    rentRecordId: requestedRentRecordId,
    tenantName: incomingRecord?.tenantName || '',
    propertyName: incomingRecord?.propertyName || '',
    flatNumber: incomingRecord?.flatNumber || '',
    billingMonth: incomingRecord?.monthLabel || incomingRecord?.billingMonth || '',
    amount:
      incomingRecord?.outstandingBalance > 0
        ? String(incomingRecord.outstandingBalance)
        : '',
    paymentDate: todayIso,
    paymentMethod: 'UPI',
    transactionReference: '',
    notes: '',
  });

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const applySelectedRecord = useCallback((record) => {
    if (!record) return;
    setSelectedRecord(record);
    setValues((prev) => ({
      ...prev,
      rentRecordId: record.id,
      tenantName: record.tenantName || '',
      propertyName: record.propertyName || '',
      flatNumber: record.flatNumber || '',
      billingMonth: record.monthLabel || record.billingMonth || '',
      amount:
        record.outstandingBalance > 0 ? String(record.outstandingBalance) : '',
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.rentRecordId;
      delete next.amount;
      return next;
    });
  }, []);

  const loadRentChoices = useCallback(async () => {
    if (!incomingRecord) {
      setLoadingInit(true);
    }
    try {
      const [directRecord, availableUnpaid] = await Promise.all([
        requestedRentRecordId
          ? getRentRecordById(requestedRentRecordId)
          : Promise.resolve(null),
        getRentRecords({
          unpaidOnly: true,
          tenantId: requestedTenantId || undefined,
        }),
      ]);

      setUnpaidRecords(availableUnpaid);

      if (directRecord) {
        applySelectedRecord(directRecord);
      } else if (!selectedRecord && availableUnpaid.length > 0 && requestedTenantId) {
        applySelectedRecord(availableUnpaid[0]);
      }
    } catch {
      // Allow graceful display even if SQLite read returns empty
    } finally {
      setLoadingInit(false);
    }
  }, [requestedRentRecordId, requestedTenantId, incomingRecord, selectedRecord, applySelectedRecord]);

  useEffect(() => {
    loadRentChoices();
  }, [requestedRentRecordId, requestedTenantId]);

  const handleBack = () => {
    if (saving) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const updateField = (field, nextVal) => {
    setValues((prev) => ({ ...prev, [field]: nextVal }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSubmitError('');

    const maxOutstanding = selectedRecord
      ? selectedRecord.outstandingBalance
      : undefined;

    const validation = validateRentPaymentForm(values, { maxOutstanding });
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    if (!selectedRecord?.id) {
      setErrors((prev) => ({
        ...prev,
        rentRecordId: 'Select an unpaid or partial rent record to record payment.',
      }));
      return;
    }

    setErrors({});
    setSaving(true);

    try {
      const saved = await recordRentPayment({
        rentRecordId: selectedRecord.id,
        amount: Number(values.amount),
        paymentDate: values.paymentDate.trim(),
        paymentMethod: values.paymentMethod,
        transactionReference: values.transactionReference.trim(),
        notes: values.notes.trim(),
      });

      const statusMsg =
        saved.rentRecord.outstandingBalance === 0
          ? `Full payment of ${formatINR(saved.transaction.amount)} recorded. Rent marked PAID.`
          : `Partial payment of ${formatINR(saved.transaction.amount)} recorded. Remaining balance: ${formatINR(saved.rentRecord.outstandingBalance)}.`;

      if (typeof navigation?.navigate === 'function') {
        navigation.navigate(STACK_ROUTES.PAYMENT_SUCCESS, {
          receiptId: saved.receipt?.id || '',
          transactionId: saved.transaction?.id || '',
          rentRecordId: saved.rentRecord?.id || '',
          receipt: saved.receipt || null,
          transaction: saved.transaction || null,
          rentRecord: saved.rentRecord || null,
          pdfGenerated: saved.pdfGenerated,
          receiptError: saved.receiptError || '',
          successMessage: statusMsg,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to save rent payment in SQLite database.'
      );
    } finally {
      setSaving(false);
    }
  };

  const outstandingAmount = selectedRecord?.outstandingBalance ?? 0;

  return (
    <View style={styles.screen}>
      <Header
        title="Record Payment"
        subtitle="Rent Collection Entry (INR)"
        showBack
        onBackPress={handleBack}
      />

      {loadingInit ? (
        <LoadingIndicator fullScreen message="Loading pending rent records..." />
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {submitError ? (
              <View style={styles.submitErrorBox} accessibilityRole="alert">
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={COLORS.error}
                  style={styles.submitErrorIcon}
                />
                <Text style={styles.submitErrorText}>{submitError}</Text>
              </View>
            ) : null}

            {/* Select Tenant & Rent Month */}
            <View style={styles.card}>
              <Text style={styles.selectorLabel}>
                Tenant &amp; Rent Month <Text style={styles.requiredMark}>*</Text>
              </Text>
              <TouchableOpacity
                style={[
                  styles.selectorBox,
                  errors.rentRecordId ? styles.selectorBoxError : null,
                ]}
                onPress={() => setPickerVisible(true)}
                activeOpacity={0.82}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Select Tenant Rent Record"
              >
                <View style={styles.selectorLeft}>
                  <Ionicons
                    name="person-outline"
                    size={18}
                    color={selectedRecord ? COLORS.primaryNavy : COLORS.secondaryText}
                  />
                  <Text
                    style={[
                      styles.selectorText,
                      !selectedRecord ? styles.selectorPlaceholder : null,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedRecord
                      ? `${selectedRecord.tenantName} • ${selectedRecord.monthLabel}`
                      : 'Tap to select pending rent obligation'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
              </TouchableOpacity>
              {errors.rentRecordId ? (
                <Text style={styles.errorText} accessibilityRole="alert">
                  {errors.rentRecordId}
                </Text>
              ) : null}

              {/* Read-only Obligation Summary */}
              {selectedRecord ? (
                <View style={styles.summaryBox}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Property &amp; Flat</Text>
                    <Text style={styles.summaryValue}>
                      {selectedRecord.propertyName} • Flat {selectedRecord.flatNumber}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Monthly Rent</Text>
                    <Text style={styles.summaryValue}>
                      {formatINR(selectedRecord.expectedAmount)}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Paid So Far</Text>
                    <Text style={[styles.summaryValue, { color: COLORS.success }]}>
                      {formatINR(selectedRecord.paidAmount)}
                    </Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryRow}>
                    <Text style={styles.outstandingLabel}>Outstanding Balance</Text>
                    <Text style={styles.outstandingValue}>
                      {formatINR(outstandingAmount)}
                    </Text>
                  </View>
                </View>
              ) : null}

              {selectedRecord && outstandingAmount > 0 ? (
                <View style={styles.quickAmtRow}>
                  <TouchableOpacity
                    style={styles.quickAmtChip}
                    onPress={() => updateField('amount', String(outstandingAmount))}
                  >
                    <Text style={styles.quickAmtText}>
                      Pay Full ({formatINR(outstandingAmount)})
                    </Text>
                  </TouchableOpacity>
                  {outstandingAmount >= 2 ? (
                    <TouchableOpacity
                      style={styles.quickAmtChip}
                      onPress={() =>
                        updateField('amount', String(Math.round(outstandingAmount / 2)))
                      }
                    >
                      <Text style={styles.quickAmtText}>
                        50% Partial ({formatINR(Math.round(outstandingAmount / 2))})
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.rowFields}>
                <CustomInput
                  label="Amount Received (₹)"
                  required
                  value={values.amount}
                  onChangeText={(t) =>
                    updateField('amount', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 10000"
                  keyboardType="numeric"
                  editable={!saving}
                  error={errors.amount}
                  helperText={Number(values.amount) > 0 ? formatINR(values.amount) : ''}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Payment Date"
                  required
                  value={values.paymentDate}
                  onChangeText={(t) => updateField('paymentDate', t)}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  editable={!saving}
                  error={errors.paymentDate}
                  style={styles.halfField}
                />
              </View>

              <FilterChipRow
                label="Payment Method (Manual Entry)"
                required
                options={RENT_PAYMENT_METHODS}
                selectedValue={values.paymentMethod}
                onSelect={(m) => updateField('paymentMethod', m)}
                error={errors.paymentMethod}
              />

              <CustomInput
                label="Transaction Reference"
                value={values.transactionReference}
                onChangeText={(t) => updateField('transactionReference', t)}
                placeholder="Optional UPI UTR / NEFT / Cash receipt ref"
                editable={!saving}
              />

              <CustomInput
                label="Notes"
                value={values.notes}
                onChangeText={(t) => updateField('notes', t)}
                placeholder="Optional rent payment notes or remarks"
                multiline
                numberOfLines={3}
                editable={!saving}
                style={styles.lastField}
              />
            </View>

            <View style={styles.actionsRow}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                disabled={saving}
                onPress={handleBack}
                style={styles.actionButton}
              />
              <CustomButton
                title="Save Payment"
                variant="primary"
                loading={saving}
                disabled={saving}
                onPress={handleSave}
                style={styles.actionButton}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Rent Obligation Selection Modal */}
      <Modal
        visible={pickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Pending Rent</Text>
              <TouchableOpacity onPress={() => setPickerVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.primaryNavy} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {unpaidRecords.length > 0 ? (
                unpaidRecords.map((item) => {
                  const selected = selectedRecord?.id === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.optionRow,
                        selected ? styles.optionRowSelected : null,
                      ]}
                      onPress={() => {
                        applySelectedRecord(item);
                        setPickerVisible(false);
                      }}
                    >
                      <View style={styles.optionCopy}>
                        <Text style={styles.optionTitle}>
                          {item.tenantName} • {item.monthLabel}
                        </Text>
                        <Text style={styles.optionMeta}>
                          {item.propertyName} • Flat {item.flatNumber} • Due{' '}
                          {formatShortDate(item.dueDate)}
                        </Text>
                      </View>
                      <View style={styles.optionRight}>
                        <Text style={styles.optionAmount}>
                          {formatINR(item.outstandingBalance)}
                        </Text>
                        <StatusBadge
                          status={item.badgeStatus || item.status}
                          label={item.badgeLabel}
                          size="sm"
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })
              ) : (
                <EmptyState
                  iconName="wallet-outline"
                  title="No pending rent obligations"
                  description="All generated monthly rent records are paid, or generate this month's rent first on the Payments screen."
                />
              )}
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
  flex: {
    flex: 1,
  },
  scrollContent: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  submitErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  submitErrorIcon: {
    marginRight: SPACING.SM,
  },
  submitErrorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  selectorLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  requiredMark: {
    color: COLORS.error,
  },
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.MD,
    marginBottom: SPACING.XS,
  },
  selectorBoxError: {
    borderColor: COLORS.error,
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    flex: 1,
  },
  selectorText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
  selectorPlaceholder: {
    color: COLORS.secondaryText,
    fontWeight: '400',
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: 2,
    marginBottom: SPACING.SM,
  },
  summaryBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginTop: SPACING.SM,
    marginBottom: SPACING.MD,
    gap: SPACING.XS,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: COLORS.divider,
    marginVertical: SPACING.XS,
  },
  summaryLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  summaryValue: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  outstandingLabel: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 13,
    color: COLORS.primaryNavy,
  },
  outstandingValue: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 16,
    color: COLORS.warning,
  },
  quickAmtRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
    flexWrap: 'wrap',
  },
  quickAmtChip: {
    backgroundColor: COLORS.secondaryEmeraldSoft,
    borderWidth: 1,
    borderColor: COLORS.secondaryEmerald,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
  },
  quickAmtText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '700',
  },
  rowFields: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginTop: SPACING.XS,
  },
  halfField: {
    flex: 1,
  },
  lastField: {
    marginBottom: 0,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.XXL,
  },
  actionButton: {
    flex: 1,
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
    maxHeight: '75%',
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
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.MD,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.SM,
    gap: SPACING.SM,
  },
  optionRowSelected: {
    borderColor: COLORS.secondaryEmerald,
    backgroundColor: COLORS.secondaryEmeraldSoft,
  },
  optionCopy: {
    flex: 1,
  },
  optionTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  optionMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  optionRight: {
    alignItems: 'flex-end',
    gap: SPACING.XS,
  },
  optionAmount: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
});
