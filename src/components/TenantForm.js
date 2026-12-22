import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CustomButton from './CustomButton';
import CustomInput from './CustomInput';
import SectionHeader from './SectionHeader';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';
import { TENANT_STATUSES, validateTenantForm } from '../utils/validators';

const DEFAULT_VALUES = {
  fullName: '',
  mobile: '',
  email: '',
  emergencyContact: '',
  propertyId: '',
  propertyName: '',
  flatId: '',
  flatNumber: '',
  joiningDate: '',
  monthlyRent: '',
  securityDeposit: '',
  status: 'Active',
};

/**
 * Shared tenant registration/edit form linking to Property and Flat selection screens.
 */
export default function TenantForm({
  initialValues,
  selectedPropertyParam,
  selectedFlatParam,
  submitLabel = 'Save Tenant',
  onSelectProperty,
  onSelectFlat,
  onSubmit,
  onCancel,
}) {
  const [formValues, setFormValues] = useState(() => ({
    ...DEFAULT_VALUES,
    ...(initialValues
      ? {
          fullName: initialValues.fullName ?? '',
          mobile: initialValues.mobile ?? '',
          email: initialValues.email ?? '',
          emergencyContact: initialValues.emergencyContact ?? '',
          propertyId: initialValues.propertyId ?? '',
          propertyName: initialValues.propertyName ?? '',
          flatId: initialValues.flatId ?? '',
          flatNumber: initialValues.flatNumber ?? '',
          joiningDate: initialValues.joiningDate ?? '',
          monthlyRent:
            initialValues.monthlyRent !== undefined && initialValues.monthlyRent !== null
              ? String(initialValues.monthlyRent)
              : '',
          securityDeposit:
            initialValues.securityDeposit !== undefined &&
            initialValues.securityDeposit !== null
              ? String(initialValues.securityDeposit)
              : '',
          status: initialValues.status || 'Active',
        }
      : {}),
  }));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (selectedPropertyParam) {
      const nextPropId = selectedPropertyParam.id || selectedPropertyParam.name;
      setFormValues((prev) => {
        const changedProperty = Boolean(prev.propertyId) && prev.propertyId !== nextPropId;
        return {
          ...prev,
          propertyId: nextPropId,
          propertyName: selectedPropertyParam.name || '',
          flatId: changedProperty ? '' : prev.flatId,
          flatNumber: changedProperty ? '' : prev.flatNumber,
        };
      });
      setErrors((prev) => {
        const next = { ...prev };
        delete next.property;
        delete next.flat;
        return next;
      });
    }
  }, [selectedPropertyParam]);

  useEffect(() => {
    if (selectedFlatParam) {
      setFormValues((prev) => ({
        ...prev,
        flatId: selectedFlatParam.id || selectedFlatParam.flatNumber,
        flatNumber: selectedFlatParam.flatNumber || '',
        monthlyRent:
          !prev.monthlyRent && selectedFlatParam.monthlyRent
            ? String(selectedFlatParam.monthlyRent)
            : prev.monthlyRent,
      }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next.flat;
        return next;
      });
    }
  }, [selectedFlatParam]);

  const updateField = (field, value) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleFlatPress = () => {
    if (!formValues.propertyId && !formValues.propertyName) {
      setErrors((prev) => ({
        ...prev,
        flat: 'Select a property first before choosing a flat.',
      }));
      return;
    }
    if (typeof onSelectFlat === 'function') {
      onSelectFlat({
        id: formValues.propertyId,
        name: formValues.propertyName,
      });
    }
  };

  const handleSubmit = () => {
    const result = validateTenantForm(formValues);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    if (typeof onSubmit === 'function') {
      onSubmit({
        ...formValues,
        fullName: formValues.fullName.trim(),
        mobile: result.normalizedMobile,
        email: formValues.email.trim(),
        emergencyContact: formValues.emergencyContact.trim(),
        joiningDate: formValues.joiningDate.trim(),
        monthlyRent: Number(formValues.monthlyRent),
        securityDeposit: Number(formValues.securityDeposit),
      });
    }
  };

  const hasProperty = Boolean(formValues.propertyId || formValues.propertyName);
  const hasFlat = Boolean(formValues.flatId || formValues.flatNumber);

  return (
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
        <SectionHeader title="Personal Information" />
        <View style={styles.card}>
          <CustomInput
            label="Full Name"
            required
            value={formValues.fullName}
            onChangeText={(text) => updateField('fullName', text)}
            placeholder="e.g., Aarav Sharma"
            error={errors.fullName}
          />

          <CustomInput
            label="Mobile Number"
            required
            value={formValues.mobile}
            onChangeText={(text) => updateField('mobile', text)}
            placeholder="10-digit mobile (e.g., 9876543210)"
            keyboardType="phone-pad"
            maxLength={14}
            error={errors.mobile}
          />

          <CustomInput
            label="Email Address"
            value={formValues.email}
            onChangeText={(text) => updateField('email', text)}
            placeholder="Optional (e.g., aarav@example.com)"
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />

          <CustomInput
            label="Emergency Contact"
            value={formValues.emergencyContact}
            onChangeText={(text) => updateField('emergencyContact', text)}
            placeholder="Optional contact name or phone number"
            error={errors.emergencyContact}
            style={styles.lastField}
          />
        </View>

        <SectionHeader title="Rental Information" />
        <View style={styles.card}>
          {/* Property Selection */}
          <Text style={styles.selectorLabel}>
            Property Selection <Text style={styles.requiredMark}>*</Text>
          </Text>
          <TouchableOpacity
            style={[
              styles.selectorBox,
              errors.property ? styles.selectorBoxError : null,
            ]}
            onPress={() =>
              typeof onSelectProperty === 'function' &&
              onSelectProperty(formValues.propertyId)
            }
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Select Rental Property"
          >
            <View style={styles.selectorLeft}>
              <Ionicons
                name="business-outline"
                size={18}
                color={hasProperty ? COLORS.primaryNavy : COLORS.secondaryText}
                style={styles.selectorIcon}
              />
              <Text
                style={[
                  styles.selectorValue,
                  !hasProperty ? styles.selectorPlaceholder : null,
                ]}
                numberOfLines={1}
              >
                {hasProperty ? formValues.propertyName : 'Tap to select property'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
          </TouchableOpacity>
          {errors.property ? (
            <Text style={styles.errorText}>{errors.property}</Text>
          ) : null}

          {/* Flat Selection */}
          <Text style={[styles.selectorLabel, styles.selectorSpacing]}>
            Flat Selection <Text style={styles.requiredMark}>*</Text>
          </Text>
          <TouchableOpacity
            style={[
              styles.selectorBox,
              !hasProperty ? styles.selectorDisabled : null,
              errors.flat ? styles.selectorBoxError : null,
            ]}
            onPress={handleFlatPress}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Select Flat Unit"
          >
            <View style={styles.selectorLeft}>
              <Ionicons
                name="home-outline"
                size={18}
                color={hasFlat ? COLORS.primaryNavy : COLORS.secondaryText}
                style={styles.selectorIcon}
              />
              <Text
                style={[
                  styles.selectorValue,
                  !hasFlat ? styles.selectorPlaceholder : null,
                ]}
                numberOfLines={1}
              >
                {hasFlat
                  ? `Flat ${formValues.flatNumber}`
                  : hasProperty
                  ? 'Tap to select vacant flat'
                  : 'Select a property first'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
          </TouchableOpacity>
          {errors.flat ? <Text style={styles.errorText}>{errors.flat}</Text> : null}

          <View style={styles.fieldTopGap}>
            <CustomInput
              label="Joining Date"
              required
              value={formValues.joiningDate}
              onChangeText={(text) => updateField('joiningDate', text)}
              placeholder="YYYY-MM-DD (e.g., 2026-12-01)"
              maxLength={10}
              error={errors.joiningDate}
            />
          </View>

          <View style={styles.rowFields}>
            <CustomInput
              label="Monthly Rent (₹)"
              required
              value={formValues.monthlyRent}
              onChangeText={(text) =>
                updateField('monthlyRent', text.replace(/[^0-9.]/g, ''))
              }
              placeholder="e.g., 18500"
              keyboardType="numeric"
              error={errors.monthlyRent}
              helperText={
                Number(formValues.monthlyRent) > 0
                  ? formatINR(formValues.monthlyRent)
                  : ''
              }
              style={styles.halfField}
            />
            <CustomInput
              label="Security Deposit (₹)"
              required
              value={formValues.securityDeposit}
              onChangeText={(text) =>
                updateField('securityDeposit', text.replace(/[^0-9.]/g, ''))
              }
              placeholder="e.g., 50000"
              keyboardType="numeric"
              error={errors.securityDeposit}
              helperText={
                formValues.securityDeposit !== '' &&
                Number(formValues.securityDeposit) >= 0
                  ? formatINR(formValues.securityDeposit)
                  : ''
              }
              style={styles.halfField}
            />
          </View>

          {/* Tenant Status */}
          <Text style={styles.selectorLabel}>
            Tenant Status <Text style={styles.requiredMark}>*</Text>
          </Text>
          <View style={styles.statusRow}>
            {TENANT_STATUSES.map((statusOption) => {
              const isSelected = formValues.status === statusOption;
              return (
                <TouchableOpacity
                  key={statusOption}
                  style={[
                    styles.statusChip,
                    isSelected ? styles.statusChipSelected : null,
                  ]}
                  onPress={() => updateField('status', statusOption)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`Tenant status ${statusOption}`}
                >
                  <Text
                    style={[
                      styles.statusChipText,
                      isSelected ? styles.statusChipTextSelected : null,
                    ]}
                  >
                    {statusOption}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errors.status ? <Text style={styles.errorText}>{errors.status}</Text> : null}
        </View>

        <View style={styles.actionsRow}>
          <CustomButton
            title="Cancel"
            variant="outlined"
            onPress={onCancel}
            style={styles.actionButton}
          />
          <CustomButton
            title={submitLabel}
            variant="primary"
            onPress={handleSubmit}
            style={styles.actionButton}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XL,
  },
  lastField: {
    marginBottom: 0,
  },
  selectorLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  requiredMark: {
    color: COLORS.error,
  },
  selectorSpacing: {
    marginTop: SPACING.LG,
  },
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    minHeight: 48,
    paddingHorizontal: SPACING.LG,
  },
  selectorDisabled: {
    backgroundColor: COLORS.surfaceAlt,
  },
  selectorBoxError: {
    borderColor: COLORS.error,
    borderWidth: 1.5,
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  selectorIcon: {
    marginRight: SPACING.SM,
  },
  selectorValue: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    flex: 1,
  },
  selectorPlaceholder: {
    color: COLORS.mutedText,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
  },
  fieldTopGap: {
    marginTop: SPACING.LG,
  },
  rowFields: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfField: {
    flex: 1,
  },
  statusRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  statusChip: {
    flex: 1,
    paddingVertical: SPACING.SM + 2,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
  },
  statusChipSelected: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  statusChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  statusChipTextSelected: {
    color: COLORS.white,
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
