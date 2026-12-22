import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CustomButton from './CustomButton';
import CustomInput from './CustomInput';
import StatusBadge from './StatusBadge';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { validateFlatForm } from '../utils/validators';

const DEFAULT_FLAT_VALUES = {
  flatNumber: '',
  floorNumber: '',
  monthlyRent: '',
  bedrooms: '',
  bathrooms: '',
  description: '',
};

/**
 * Shared flat registration & editing form reused by AddFlatScreen and EditFlatScreen.
 */
export default function FlatForm({
  property = {},
  initialValues = null,
  submitLabel = 'Save Flat',
  loading = false,
  submitError = '',
  capacitySummary = '',
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() => ({
    ...DEFAULT_FLAT_VALUES,
    ...(initialValues
      ? {
          flatNumber: initialValues.flatNumber ?? '',
          floorNumber:
            initialValues.floorNumber !== undefined &&
            initialValues.floorNumber !== null
              ? String(initialValues.floorNumber)
              : '',
          monthlyRent:
            initialValues.monthlyRent !== undefined &&
            initialValues.monthlyRent !== null
              ? String(initialValues.monthlyRent)
              : '',
          bedrooms:
            initialValues.bedrooms !== undefined && initialValues.bedrooms !== null
              ? String(initialValues.bedrooms)
              : '',
          bathrooms:
            initialValues.bathrooms !== undefined &&
            initialValues.bathrooms !== null
              ? String(initialValues.bathrooms)
              : '',
          description: initialValues.description ?? '',
        }
      : {}),
  }));
  const [errors, setErrors] = useState({});

  const currentStatus = initialValues?.status || 'Vacant';

  const updateField = (field, nextValue) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = () => {
    if (loading) return;
    const result = validateFlatForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    if (typeof onSubmit === 'function') {
      onSubmit({
        flatNumber: values.flatNumber.trim(),
        floorNumber: Number(values.floorNumber),
        monthlyRent: Number(values.monthlyRent),
        bedrooms: Number(values.bedrooms),
        bathrooms: Number(values.bathrooms),
        description: values.description.trim(),
      });
    }
  };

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
        <View style={styles.propertyBanner}>
          <View style={styles.bannerIconBox}>
            <Ionicons name="business-outline" size={18} color={COLORS.primaryNavy} />
          </View>
          <View style={styles.bannerTextWrap}>
            <Text style={styles.bannerEyebrow}>ASSOCIATED PROPERTY</Text>
            <Text style={styles.bannerName} numberOfLines={1}>
              {property?.name || 'Selected Property'}
            </Text>
            {capacitySummary ? (
              <Text style={styles.bannerMeta} numberOfLines={1}>
                {capacitySummary}
              </Text>
            ) : null}
          </View>
          <StatusBadge status={currentStatus} size="sm" />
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
          <View style={styles.rowFields}>
            <CustomInput
              label="Flat Number"
              required
              value={values.flatNumber}
              onChangeText={(text) => updateField('flatNumber', text)}
              placeholder="e.g., 101 or A-204"
              error={errors.flatNumber}
              editable={!loading}
              style={styles.halfField}
            />
            <CustomInput
              label="Floor Number"
              required
              value={values.floorNumber}
              onChangeText={(text) =>
                updateField('floorNumber', text.replace(/[^0-9]/g, ''))
              }
              placeholder="0 for Ground"
              keyboardType="number-pad"
              error={errors.floorNumber}
              editable={!loading}
              style={styles.halfField}
            />
          </View>

          <CustomInput
            label="Monthly Rent (INR ₹)"
            required
            value={values.monthlyRent}
            onChangeText={(text) =>
              updateField('monthlyRent', text.replace(/[^0-9.]/g, ''))
            }
            placeholder="e.g., 18500"
            keyboardType="numeric"
            error={errors.monthlyRent}
            editable={!loading}
            helperText="Enter standard monthly rent in Indian Rupees (₹)."
          />

          <View style={styles.rowFields}>
            <CustomInput
              label="Bedrooms"
              required
              value={values.bedrooms}
              onChangeText={(text) =>
                updateField('bedrooms', text.replace(/[^0-9]/g, ''))
              }
              placeholder="e.g., 2"
              keyboardType="number-pad"
              error={errors.bedrooms}
              editable={!loading}
              style={styles.halfField}
            />
            <CustomInput
              label="Bathrooms"
              required
              value={values.bathrooms}
              onChangeText={(text) =>
                updateField('bathrooms', text.replace(/[^0-9]/g, ''))
              }
              placeholder="e.g., 2"
              keyboardType="number-pad"
              error={errors.bathrooms}
              editable={!loading}
              style={styles.halfField}
            />
          </View>

          <CustomInput
            label="Flat Description"
            value={values.description}
            onChangeText={(text) => updateField('description', text)}
            placeholder="Optional unit notes (balcony, furnishing, meter info)"
            multiline
            numberOfLines={3}
            editable={!loading}
            style={styles.lastField}
          />
        </View>

        <View style={styles.actionsRow}>
          <CustomButton
            title="Cancel"
            variant="outlined"
            onPress={onCancel}
            disabled={loading}
            style={styles.actionButton}
          />
          <CustomButton
            title={submitLabel}
            variant="primary"
            onPress={handleSubmit}
            loading={loading}
            disabled={loading}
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
  propertyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.card,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
    gap: SPACING.SM,
  },
  bannerIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerEyebrow: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryText,
  },
  bannerName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  bannerMeta: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginTop: 1,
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
