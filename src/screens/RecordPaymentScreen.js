import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import {
  CustomButton,
  CustomInput,
  FilterChipRow,
  Header,
  PrototypeNoticeCard,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES, SPACING } from '../styles/theme';
import { formatINR } from '../utils/formatters';
import { PAYMENT_METHODS, validatePaymentForm } from '../utils/validators';

const INITIAL_VALUES = {
  tenantName: '',
  propertyName: '',
  flatNumber: '',
  billingMonth: '',
  amount: '',
  paymentDate: '',
  paymentMethod: 'UPI',
  transactionRef: '',
  description: '',
};

/**
 * Form screen for recording a monthly rent payment (UI prototype pending SQLite).
 */
export default function RecordPaymentScreen({ navigation, route }) {
  const prefill = route?.params?.payment || {};
  const [values, setValues] = useState({
    ...INITIAL_VALUES,
    ...prefill,
    amount: prefill.amount ? String(prefill.amount) : '',
  });
  const [errors, setErrors] = useState({});
  const [validatedPayment, setValidatedPayment] = useState(null);

  const handleBack = () => {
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

  const handleSave = () => {
    const result = validatePaymentForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setValidatedPayment({
      ...values,
      tenantName: values.tenantName.trim(),
      propertyName: values.propertyName.trim(),
      flatNumber: values.flatNumber.trim(),
      billingMonth: values.billingMonth.trim(),
      amount: Number(values.amount),
      paymentDate: values.paymentDate.trim(),
      transactionRef: values.transactionRef.trim(),
      description: values.description.trim(),
      status: 'Paid',
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Record Payment"
        subtitle="Rent Collection Entry (INR)"
        showBack
        onBackPress={handleBack}
      />

      {validatedPayment ? (
        <PrototypeNoticeCard
          title="Payment Validated (UI Prototype)"
          message={`Rent payment of ${formatINR(validatedPayment.amount)} for "${
            validatedPayment.tenantName
          }" (${validatedPayment.billingMonth}) passed validation. Database saving will be enabled in later milestones.`}
          actions={[
            {
              title: 'Preview Payment Details',
              variant: 'primary',
              onPress: () =>
                navigation?.navigate(STACK_ROUTES.PAYMENT_DETAILS, {
                  payment: validatedPayment,
                  isPrototypePreview: true,
                }),
            },
            {
              title: 'Edit Entry',
              variant: 'outlined',
              onPress: () => setValidatedPayment(null),
            },
            {
              title: 'Back to Payments',
              variant: 'secondary',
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
            <View style={styles.card}>
              <CustomInput
                label="Tenant"
                required
                value={values.tenantName}
                onChangeText={(t) => updateField('tenantName', t)}
                placeholder="e.g., Aarav Sharma"
                error={errors.tenantName}
              />

              <View style={styles.rowFields}>
                <CustomInput
                  label="Property"
                  required
                  value={values.propertyName}
                  onChangeText={(t) => updateField('propertyName', t)}
                  placeholder="e.g., Sunrise Residency"
                  error={errors.propertyName}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Flat"
                  required
                  value={values.flatNumber}
                  onChangeText={(t) => updateField('flatNumber', t)}
                  placeholder="e.g., 101"
                  error={errors.flatNumber}
                  style={styles.halfField}
                />
              </View>

              <CustomInput
                label="Billing Month"
                required
                value={values.billingMonth}
                onChangeText={(t) => updateField('billingMonth', t)}
                placeholder="e.g., Dec 2026"
                error={errors.billingMonth}
              />

              <View style={styles.rowFields}>
                <CustomInput
                  label="Payment Amount (₹)"
                  required
                  value={values.amount}
                  onChangeText={(t) =>
                    updateField('amount', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 18500"
                  keyboardType="numeric"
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
                  error={errors.paymentDate}
                  style={styles.halfField}
                />
              </View>

              <FilterChipRow
                label="Payment Method"
                required
                options={PAYMENT_METHODS}
                selectedValue={values.paymentMethod}
                onSelect={(m) => updateField('paymentMethod', m)}
                error={errors.paymentMethod}
              />

              <CustomInput
                label="Transaction Reference"
                value={values.transactionRef}
                onChangeText={(t) => updateField('transactionRef', t)}
                placeholder="Optional UPI UTR / NEFT / Cash receipt ref"
              />

              <CustomInput
                label="Description"
                value={values.description}
                onChangeText={(t) => updateField('description', t)}
                placeholder="Optional payment notes"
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
                title="Save Payment"
                variant="primary"
                onPress={handleSave}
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
