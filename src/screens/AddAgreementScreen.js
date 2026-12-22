import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  CustomInput,
  FilterChipRow,
  Header,
  PrototypeNoticeCard,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';
import { AGREEMENT_STATUSES, validateAgreementForm } from '../utils/validators';

const INITIAL_VALUES = {
  agreementNumber: '',
  tenantName: '',
  propertyName: '',
  flatNumber: '',
  startDate: '',
  endDate: '',
  monthlyRent: '',
  securityDeposit: '',
  renewalDate: '',
  status: 'Active',
  document: null,
};

/**
 * Rental agreement registration form with Expo Document Picker PDF selection.
 */
export default function AddAgreementScreen({ navigation, route }) {
  const prefill = route?.params?.agreement || {};
  const [values, setValues] = useState({
    ...INITIAL_VALUES,
    ...prefill,
    monthlyRent: prefill.monthlyRent ? String(prefill.monthlyRent) : '',
    securityDeposit: prefill.securityDeposit ? String(prefill.securityDeposit) : '',
  });
  const [errors, setErrors] = useState({});
  const [pickerError, setPickerError] = useState('');
  const [validatedAgreement, setValidatedAgreement] = useState(null);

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

  const handlePickPdf = async () => {
    try {
      setPickerError('');
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (!result.canceled && Array.isArray(result.assets) && result.assets[0]) {
        updateField('document', result.assets[0]);
      }
    } catch (error) {
      setPickerError(error?.message || 'Unable to select PDF document.');
    }
  };

  const handleSave = () => {
    const result = validateAgreementForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setValidatedAgreement({
      ...values,
      agreementNumber: values.agreementNumber.trim(),
      tenantName: values.tenantName.trim(),
      propertyName: values.propertyName.trim(),
      flatNumber: values.flatNumber.trim(),
      monthlyRent: Number(values.monthlyRent),
      securityDeposit: Number(values.securityDeposit),
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Add Agreement"
        subtitle="Lease Contract & PDF Attachment"
        showBack
        onBackPress={handleBack}
      />

      {validatedAgreement ? (
        <PrototypeNoticeCard
          title="Agreement Validated (UI Prototype)"
          message={`Agreement "${validatedAgreement.agreementNumber}" for ${
            validatedAgreement.tenantName
          } (${formatINR(validatedAgreement.monthlyRent)}/mo) passed validation. Database saving will be connected later.`}
          actions={[
            {
              title: 'Preview Agreement Details',
              variant: 'primary',
              onPress: () =>
                navigation?.navigate(STACK_ROUTES.AGREEMENT_DETAILS, {
                  agreement: validatedAgreement,
                  isPrototypePreview: true,
                }),
            },
            {
              title: 'Edit Form',
              variant: 'outlined',
              onPress: () => setValidatedAgreement(null),
            },
            {
              title: 'Back to Agreements',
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
                label="Agreement Number"
                required
                value={values.agreementNumber}
                onChangeText={(t) => updateField('agreementNumber', t)}
                placeholder="e.g., AGR-2026-001"
                error={errors.agreementNumber}
              />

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

              <View style={styles.rowFields}>
                <CustomInput
                  label="Start Date"
                  required
                  value={values.startDate}
                  onChangeText={(t) => updateField('startDate', t)}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  error={errors.startDate}
                  style={styles.halfField}
                />
                <CustomInput
                  label="End Date"
                  required
                  value={values.endDate}
                  onChangeText={(t) => updateField('endDate', t)}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  error={errors.endDate}
                  style={styles.halfField}
                />
              </View>

              <View style={styles.rowFields}>
                <CustomInput
                  label="Monthly Rent (₹)"
                  required
                  value={values.monthlyRent}
                  onChangeText={(t) =>
                    updateField('monthlyRent', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 18500"
                  keyboardType="numeric"
                  error={errors.monthlyRent}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Security Deposit (₹)"
                  required
                  value={values.securityDeposit}
                  onChangeText={(t) =>
                    updateField('securityDeposit', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 50000"
                  keyboardType="numeric"
                  error={errors.securityDeposit}
                  style={styles.halfField}
                />
              </View>

              <CustomInput
                label="Renewal Date"
                value={values.renewalDate}
                onChangeText={(t) => updateField('renewalDate', t)}
                placeholder="Optional YYYY-MM-DD"
                maxLength={10}
                error={errors.renewalDate}
              />

              <FilterChipRow
                label="Agreement Status"
                required
                options={AGREEMENT_STATUSES}
                selectedValue={values.status}
                onSelect={(s) => updateField('status', s)}
                error={errors.status}
              />

              {/* Agreement PDF Document Picker */}
              <Text style={styles.docLabel}>Agreement Document (PDF)</Text>
              <View style={styles.docBox}>
                <View style={styles.docInfo}>
                  <Ionicons
                    name="document-text-outline"
                    size={20}
                    color={COLORS.primaryNavy}
                    style={styles.docIcon}
                  />
                  <Text style={styles.docName} numberOfLines={1}>
                    {values.document?.name || 'No PDF document selected'}
                  </Text>
                </View>

                <CustomButton
                  title={values.document ? 'Change PDF' : 'Select PDF'}
                  variant="outlined"
                  onPress={handlePickPdf}
                  style={styles.docButton}
                />
              </View>
              {pickerError ? <Text style={styles.errorText}>{pickerError}</Text> : null}
            </View>

            <View style={styles.actionsRow}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                onPress={handleBack}
                style={styles.actionButton}
              />
              <CustomButton
                title="Save Agreement"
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
  docLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  docBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
  },
  docInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.MD,
  },
  docIcon: {
    marginRight: SPACING.SM,
  },
  docName: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    flex: 1,
  },
  docButton: {
    minHeight: 40,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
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
