import { useState } from 'react';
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
import StatusBadge from './StatusBadge';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  FLAT_TYPES,
  FURNISHING_STATUSES,
  validateFlatForm,
} from '../utils/validators';

const DEFAULT_FLAT_VALUES = {
  flatNumber: '',
  blockWing: '',
  floorNumber: '',
  flatType: '',
  furnishingStatus: 'Unfurnished',
  monthlyRent: '',
  securityDeposit: '',
  bedrooms: '',
  bathrooms: '',
  description: '',
  notes: '',
};

const EDITABLE_UNASSIGNED_STATUSES = [
  'Vacant',
  'Reserved',
  'Under Maintenance',
  'Unavailable',
];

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
          blockWing: initialValues.blockWing ?? '',
          floorNumber:
            initialValues.floorNumber !== undefined &&
            initialValues.floorNumber !== null
              ? String(initialValues.floorNumber)
              : '',
          flatType: initialValues.flatType ?? '',
          furnishingStatus: initialValues.furnishingStatus || 'Unfurnished',
          monthlyRent:
            initialValues.monthlyRent !== undefined &&
            initialValues.monthlyRent !== null
              ? String(initialValues.monthlyRent)
              : '',
          securityDeposit:
            initialValues.securityDeposit !== undefined &&
            initialValues.securityDeposit !== null &&
            Number(initialValues.securityDeposit) > 0
              ? String(initialValues.securityDeposit)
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
          notes: initialValues.notes ?? '',
        }
      : {}),
  }));
  const [selectedStatus, setSelectedStatus] = useState(
    () => initialValues?.status || 'Vacant'
  );
  const [errors, setErrors] = useState({});

  const isTenantBound = Boolean(
    initialValues?.activeAssignmentId ||
      initialValues?.activeAgreementId ||
      initialValues?.rawStatus === 'occupied' ||
      (initialValues?.rawStatus === 'reserved' && initialValues?.tenantId)
  );
  const currentStatus = isTenantBound
    ? initialValues?.status || 'Occupied'
    : selectedStatus;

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
      const payload = {
        flatNumber: values.flatNumber.trim(),
        blockWing: values.blockWing.trim(),
        floorNumber: Number(values.floorNumber),
        flatType: values.flatType.trim(),
        furnishingStatus: values.furnishingStatus.trim(),
        monthlyRent: Number(values.monthlyRent),
        securityDeposit: values.securityDeposit ? Number(values.securityDeposit) : 0,
        bedrooms: Number(values.bedrooms),
        bathrooms: Number(values.bathrooms),
        description: values.description.trim(),
        notes: values.notes.trim(),
      };
      if (!isTenantBound) {
        payload.status = selectedStatus;
      }
      onSubmit(payload);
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

          <View style={styles.rowFields}>
            <CustomInput
              label="Block / Wing"
              value={values.blockWing}
              onChangeText={(text) => updateField('blockWing', text)}
              placeholder="e.g., Block A"
              editable={!loading}
              style={styles.halfField}
            />
            <CustomInput
              label="Security Deposit (₹)"
              value={values.securityDeposit}
              onChangeText={(text) =>
                updateField('securityDeposit', text.replace(/[^0-9.]/g, ''))
              }
              placeholder="e.g., 50000"
              keyboardType="numeric"
              error={errors.securityDeposit}
              editable={!loading}
              style={styles.halfField}
            />
          </View>

          <View style={styles.chipSection}>
            <Text style={styles.chipSectionLabel}>Flat Type</Text>
            <View style={styles.chipsWrap}>
              {FLAT_TYPES.map((typeItem) => {
                const selected = values.flatType === typeItem;
                return (
                  <TouchableOpacity
                    key={typeItem}
                    style={[styles.chip, selected ? styles.chipSelected : null]}
                    onPress={() =>
                      updateField('flatType', selected ? '' : typeItem)
                    }
                    activeOpacity={0.8}
                    disabled={loading}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected ? styles.chipTextSelected : null,
                      ]}
                    >
                      {typeItem}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.chipSection}>
            <Text style={styles.chipSectionLabel}>Furnishing Status</Text>
            <View style={styles.chipsWrap}>
              {FURNISHING_STATUSES.map((furnishing) => {
                const selected = values.furnishingStatus === furnishing;
                return (
                  <TouchableOpacity
                    key={furnishing}
                    style={[styles.chip, selected ? styles.chipSelected : null]}
                    onPress={() => updateField('furnishingStatus', furnishing)}
                    activeOpacity={0.8}
                    disabled={loading}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected ? styles.chipTextSelected : null,
                      ]}
                    >
                      {furnishing}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.chipSection}>
            <Text style={styles.chipSectionLabel}>Occupancy Status</Text>
            {isTenantBound ? (
              <Text style={styles.helperStatusNote}>
                This unit has an active tenant or rental agreement ({currentStatus}) and cannot be manually marked vacant until the tenancy ends.
              </Text>
            ) : (
              <View style={styles.chipsWrap}>
                {EDITABLE_UNASSIGNED_STATUSES.map((st) => {
                  const selected = selectedStatus === st;
                  return (
                    <TouchableOpacity
                      key={st}
                      style={[styles.chip, selected ? styles.chipSelected : null]}
                      onPress={() => setSelectedStatus(st)}
                      activeOpacity={0.8}
                      disabled={loading}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected ? styles.chipTextSelected : null,
                        ]}
                      >
                        {st}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          <CustomInput
            label="Flat Description"
            value={values.description}
            onChangeText={(text) => updateField('description', text)}
            placeholder="Optional unit notes (balcony, water meter, facing)"
            multiline
            numberOfLines={2}
            editable={!loading}
          />

          <CustomInput
            label="Flat-Specific Notes"
            value={values.notes}
            onChangeText={(text) => updateField('notes', text)}
            placeholder="Keys handed over, EB meter ID, parking slot number"
            multiline
            numberOfLines={2}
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
  chipSection: {
    marginBottom: SPACING.LG,
  },
  chipSectionLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
  },
  chip: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.SM,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
  },
  chipSelected: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  chipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: COLORS.white,
  },
  helperStatusNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
});
