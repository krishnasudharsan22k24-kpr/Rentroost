import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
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
} from '../components';
import { getDepositById, recordDepositRefund } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';
import { PAYMENT_METHODS, validateRefundDepositForm } from '../utils/validators';

/**
 * Security deposit refund screen connected to SQLite deposit_transactions.
 * Supports partial & full refunds while enforcing remaining refundable balance caps.
 */
export default function RefundDepositScreen({ navigation, route, deposit: propDeposit }) {
  const incomingDeposit = propDeposit || route?.params?.deposit || null;
  const depositId = route?.params?.depositId || incomingDeposit?.id || '';

  const [depositRecord, setDepositRecord] = useState(incomingDeposit);
  const [loading, setLoading] = useState(Boolean(depositId) && !incomingDeposit);
  const [loadError, setLoadError] = useState('');

  const [values, setValues] = useState({
    tenantName: incomingDeposit?.tenantName || '',
    agreementNumber: incomingDeposit?.agreementNumber || '',
    originalDeposit:
      incomingDeposit?.originalAmount !== undefined
        ? String(incomingDeposit.originalAmount)
        : incomingDeposit?.depositAmount !== undefined
        ? String(incomingDeposit.depositAmount)
        : '',
    previouslyRefunded:
      incomingDeposit?.totalRefunded !== undefined
        ? String(incomingDeposit.totalRefunded)
        : incomingDeposit?.refundAmount !== undefined
        ? String(incomingDeposit.refundAmount)
        : '0',
    remainingRefundable:
      incomingDeposit?.remainingBalance !== undefined
        ? String(incomingDeposit.remainingBalance)
        : incomingDeposit?.remainingAmount !== undefined
        ? String(incomingDeposit.remainingAmount)
        : incomingDeposit?.depositAmount !== undefined
        ? String(incomingDeposit.depositAmount)
        : '',
    refundAmount: '',
    refundDate: new Date().toISOString().slice(0, 10),
    refundMethod: 'Bank Transfer',
    reference: '',
    description: '',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDeposit = useCallback(async () => {
    if (!depositId) {
      setLoading(false);
      return;
    }

    if (!incomingDeposit) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const saved = await getDepositById(depositId);
      if (!saved) {
        if (!incomingDeposit) {
          setDepositRecord(null);
          setLoadError('Security deposit record could not be found in SQLite storage.');
        }
        return;
      }

      setDepositRecord(saved);
      setValues((prev) => ({
        ...prev,
        tenantName: saved.tenantName || '',
        agreementNumber: saved.agreementNumber || '',
        originalDeposit: String(saved.originalAmount ?? 0),
        previouslyRefunded: String(saved.totalRefunded ?? 0),
        remainingRefundable: String(saved.remainingBalance ?? 0),
      }));
    } catch (error) {
      if (!incomingDeposit) {
        setLoadError(
          error?.message || 'Unable to load deposit balance from database.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [depositId, incomingDeposit]);

  useEffect(() => {
    loadDeposit();
  }, [loadDeposit]);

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

  const remainingBalanceNum = Number(
    values.remainingRefundable !== ''
      ? values.remainingRefundable
      : values.originalDeposit || 0
  );

  const handleSubmit = async () => {
    if (saving) return;
    const result = validateRefundDepositForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }

    if (!depositRecord?.id) {
      setSubmitError(
        'Select a saved deposit from the Security Deposits ledger before processing a refund.'
      );
      return;
    }

    setErrors({});
    setSubmitError('');
    setSaving(true);

    try {
      const updated = await recordDepositRefund({
        depositId: depositRecord.id,
        amount: Number(values.refundAmount),
        refundDate: values.refundDate.trim(),
        paymentMethod: values.refundMethod,
        reference: values.reference.trim(),
        description: values.description.trim(),
      });

      const successMessage = `Refund of ${formatINR(values.refundAmount)} processed. Remaining balance: ${formatINR(updated.remainingBalance)}.`;
      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];

      if (
        (prevRoute?.name === STACK_ROUTES.DEPOSIT_DETAILS ||
          prevRoute?.name === STACK_ROUTES.DEPOSITS) &&
        typeof navigation?.navigate === 'function'
      ) {
        navigation.navigate({
          name: prevRoute.name,
          params: {
            depositId: updated.id,
            deposit: updated,
            successMessage,
          },
          merge: true,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to process security deposit refund.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Refund Deposit"
        subtitle={values.tenantName || 'Security Deposit Settlement'}
        showBack
        onBackPress={handleBack}
      />

      {loading ? (
        <LoadingIndicator fullScreen message="Loading refundable deposit balance..." />
      ) : loadError ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="shield-checkmark-outline"
            title="Deposit Unavailable"
            description={loadError}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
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
            <View style={styles.balanceBanner}>
              <Text style={styles.balanceLabel}>REMAINING REFUNDABLE DEPOSIT</Text>
              <Text style={styles.balanceAmount}>
                {formatINR(Number.isFinite(remainingBalanceNum) ? remainingBalanceNum : 0)}
              </Text>
              {values.agreementNumber ? (
                <Text style={styles.balanceSubtext}>
                  Agreement {values.agreementNumber} • Refunded so far:{' '}
                  {formatINR(Number(values.previouslyRefunded || 0))}
                </Text>
              ) : null}
            </View>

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

            <View style={styles.card}>
              <CustomInput
                label="Tenant"
                required
                value={values.tenantName}
                onChangeText={(t) => updateField('tenantName', t)}
                placeholder="Select deposit from ledger"
                editable={false}
                error={errors.tenantName}
              />

              <View style={styles.rowFields}>
                <CustomInput
                  label="Original Deposit (₹)"
                  required
                  value={values.originalDeposit}
                  editable={false}
                  error={errors.originalDeposit}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Previously Refunded (₹)"
                  value={values.previouslyRefunded}
                  editable={false}
                  style={styles.halfField}
                />
              </View>

              <View style={styles.rowFields}>
                <CustomInput
                  label="Refund Amount (₹)"
                  required
                  value={values.refundAmount}
                  onChangeText={(t) =>
                    updateField('refundAmount', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 25000"
                  keyboardType="numeric"
                  editable={!saving}
                  error={errors.refundAmount}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Refund Date"
                  required
                  value={values.refundDate}
                  onChangeText={(t) => updateField('refundDate', t)}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  editable={!saving}
                  error={errors.refundDate}
                  style={styles.halfField}
                />
              </View>

              <FilterChipRow
                label="Refund Method"
                required
                options={PAYMENT_METHODS}
                selectedValue={values.refundMethod}
                onSelect={(m) => updateField('refundMethod', m)}
                error={errors.refundMethod}
              />

              <CustomInput
                label="Transaction Reference"
                value={values.reference}
                onChangeText={(t) => updateField('reference', t)}
                placeholder="Optional UPI ID, Cheque No., or NEFT ref"
                editable={!saving}
              />

              <CustomInput
                label="Description"
                value={values.description}
                onChangeText={(t) => updateField('description', t)}
                placeholder="Deductions, painting charges, or settlement remarks"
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
                title="Process Refund"
                variant="primary"
                loading={saving}
                disabled={saving}
                onPress={handleSubmit}
                style={styles.actionButton}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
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
  flex: {
    flex: 1,
  },
  scrollContent: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  balanceBanner: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.card,
    padding: SPACING.LG,
    marginBottom: SPACING.LG,
    alignItems: 'center',
  },
  balanceLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
    marginBottom: SPACING.XS,
  },
  balanceAmount: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 22,
    color: COLORS.white,
  },
  balanceSubtext: {
    ...TYPOGRAPHY.caption,
    color: '#CBD5E1',
    marginTop: SPACING.XS,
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
  rowFields: {
    flexDirection: 'row',
    gap: SPACING.MD,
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
    marginBottom: SPACING.LG,
  },
  actionButton: {
    flex: 1,
  },
});
