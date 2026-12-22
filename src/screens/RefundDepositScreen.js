import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  CustomButton,
  CustomInput,
  FilterChipRow,
  Header,
  PrototypeNoticeCard,
} from '../components';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';
import { PAYMENT_METHODS, validateRefundDepositForm } from '../utils/validators';

/**
 * Security deposit refund form enforcing refundAmount <= remaining refundable balance.
 */
export default function RefundDepositScreen({ navigation, route }) {
  const depositRecord = route?.params?.deposit || null;
  const hasLockedDeposit = Boolean(depositRecord);

  const [values, setValues] = useState({
    tenantName: depositRecord?.tenantName || '',
    originalDeposit:
      depositRecord?.depositAmount !== undefined
        ? String(depositRecord.depositAmount)
        : '',
    remainingRefundable:
      depositRecord?.remainingAmount !== undefined
        ? String(depositRecord.remainingAmount)
        : depositRecord?.depositAmount !== undefined
        ? String(depositRecord.depositAmount)
        : '',
    refundAmount: '',
    refundDate: '',
    refundMethod: 'Bank Transfer',
    description: '',
  });
  const [errors, setErrors] = useState({});
  const [validatedRefund, setValidatedRefund] = useState(null);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const updateField = (field, nextVal) => {
    setValues((prev) => ({
      ...prev,
      [field]: nextVal,
      ...(field === 'originalDeposit' && !hasLockedDeposit
        ? { remainingRefundable: nextVal }
        : {}),
    }));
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

  const handleSubmit = () => {
    const result = validateRefundDepositForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setValidatedRefund({
      ...values,
      tenantName: values.tenantName.trim(),
      originalDeposit: Number(values.originalDeposit),
      refundAmount: Number(values.refundAmount),
      refundDate: values.refundDate.trim(),
      description: values.description.trim(),
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Refund Deposit"
        subtitle={values.tenantName || 'Security Deposit Settlement'}
        showBack
        onBackPress={handleBack}
      />

      {validatedRefund ? (
        <PrototypeNoticeCard
          title="Refund Validated (UI Prototype)"
          message={`Refund of ${formatINR(validatedRefund.refundAmount)} for "${
            validatedRefund.tenantName
          }" passed validation within the remaining refundable balance. Database updates will be connected later.`}
          actions={[
            {
              title: 'Edit Refund Form',
              variant: 'outlined',
              onPress: () => setValidatedRefund(null),
            },
            {
              title: 'Back to Deposits',
              variant: 'primary',
              onPress: handleBack,
            },
          ]}
        />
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
            </View>

            <View style={styles.card}>
              <CustomInput
                label="Tenant"
                required
                value={values.tenantName}
                onChangeText={(t) => updateField('tenantName', t)}
                placeholder="e.g., Aarav Sharma"
                editable={!hasLockedDeposit}
                error={errors.tenantName}
              />

              <CustomInput
                label="Original Deposit (₹)"
                required
                value={values.originalDeposit}
                onChangeText={(t) =>
                  updateField('originalDeposit', t.replace(/[^0-9.]/g, ''))
                }
                placeholder="e.g., 50000"
                keyboardType="numeric"
                editable={!hasLockedDeposit}
                error={errors.originalDeposit}
              />

              <View style={styles.rowFields}>
                <CustomInput
                  label="Refund Amount (₹)"
                  required
                  value={values.refundAmount}
                  onChangeText={(t) =>
                    updateField('refundAmount', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 45000"
                  keyboardType="numeric"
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
                label="Description"
                value={values.description}
                onChangeText={(t) => updateField('description', t)}
                placeholder="Deductions, painting charges, or settlement remarks"
                multiline
                numberOfLines={3}
                style={styles.lastField}
              />
            </View>

            <View style={styles.actionsRow}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                onPress={handleBack}
                style={styles.actionButton}
              />
              <CustomButton
                title="Process Refund"
                variant="primary"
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
