import { useEffect, useState } from 'react';
import {
  Image,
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
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import { formatINR } from '../utils/formatters';
import {
  deleteStoredPhoto,
  openPhotoPermissionsSettings,
  pickMaintenancePhoto,
} from '../utils/maintenancePhotoStorage';
import { formatLocalDateISO } from '../utils/rentStatus';
import {
  EMERGENCY_RELATIONSHIPS,
  TENANT_STATUSES,
  isValidISODate,
  validateTenantForm,
} from '../utils/validators';

const DEFAULT_VALUES = {
  fullName: '',
  mobile: '',
  email: '',
  permanentAddress: '',
  profilePhotoUri: '',
  notes: '',
  emergencyContact: '',
  emergencyContactName: '',
  emergencyContactRelationship: '',
  emergencyContactPhone: '',
  emergencyContactAltPhone: '',
  propertyId: '',
  propertyName: '',
  flatId: '',
  flatNumber: '',
  joiningDate: '',
  noticeDate: '',
  expectedMoveOutDate: '',
  moveOutDate: '',
  monthlyRent: '',
  securityDeposit: '',
  status: 'Active',
};

/**
 * Shared tenant registration/edit form supporting profile photos, structured emergency contact,
 * permanent address, notes, 5 lifecycle statuses, and property/flat assignment.
 */
export default function TenantForm({
  initialValues,
  selectedPropertyParam,
  selectedFlatParam,
  submitLabel = 'Save Tenant',
  loading = false,
  submitError = '',
  isEditMode = false,
  onSelectProperty,
  onSelectFlat,
  onSubmit,
  onCancel,
}) {
  const hasExistingActiveAssignment = Boolean(
    !isEditMode ||
      initialValues?.hasActiveAssignment ||
      initialValues?.activeAssignmentId ||
      initialValues?.flatId ||
      initialValues?.flatNumber
  );
  const requireAssignment = !isEditMode || hasExistingActiveAssignment;

  const [formValues, setFormValues] = useState(() => ({
    ...DEFAULT_VALUES,
    ...(initialValues
      ? {
          fullName: initialValues.fullName ?? '',
          mobile: initialValues.mobile ?? '',
          email: initialValues.email ?? '',
          permanentAddress: initialValues.permanentAddress ?? '',
          profilePhotoUri: initialValues.profilePhotoUri ?? '',
          notes: initialValues.notes ?? '',
          emergencyContact: initialValues.emergencyContact ?? '',
          emergencyContactName: initialValues.emergencyContactName ?? '',
          emergencyContactRelationship:
            initialValues.emergencyContactRelationship ?? '',
          emergencyContactPhone: initialValues.emergencyContactPhone ?? '',
          emergencyContactAltPhone: initialValues.emergencyContactAltPhone ?? '',
          propertyId: initialValues.propertyId ?? '',
          propertyName: initialValues.propertyName ?? '',
          flatId: initialValues.flatId ?? '',
          flatNumber: initialValues.flatNumber ?? '',
          joiningDate: initialValues.joiningDate ?? '',
          noticeDate: initialValues.noticeDate ?? '',
          expectedMoveOutDate: initialValues.expectedMoveOutDate ?? '',
          moveOutDate: initialValues.moveOutDate ?? '',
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
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [photoPrompt, setPhotoPrompt] = useState('');
  const [photoNotice, setPhotoNotice] = useState('');
  const initialPhotoUri = initialValues?.profilePhotoUri || '';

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
      const nextFlatId = selectedFlatParam.id || selectedFlatParam.flatNumber;
      setFormValues((prev) => ({
        ...prev,
        flatId: nextFlatId,
        flatNumber: selectedFlatParam.flatNumber || '',
        monthlyRent:
          nextFlatId !== prev.flatId && selectedFlatParam.monthlyRent
            ? String(selectedFlatParam.monthlyRent)
            : !prev.monthlyRent && selectedFlatParam.monthlyRent
            ? String(selectedFlatParam.monthlyRent)
            : prev.monthlyRent,
      }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next.flat;
        delete next.monthlyRent;
        return next;
      });
    }
  }, [selectedFlatParam]);

  const updateField = (field, value) => {
    setFormValues((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'joiningDate' && isValidISODate(value)) {
        const today = formatLocalDateISO(new Date());
        if (value > today && (prev.status === 'Active' || prev.status === 'Upcoming')) {
          next.status = 'Upcoming';
        }
      }
      return next;
    });
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handlePickPhoto = async (source) => {
    setPickingPhoto(true);
    setPhotoPrompt('');
    setPhotoNotice('');
    try {
      const result = await pickMaintenancePhoto({
        source,
        hint: 'tenant_profile_photo',
      });
      if (result.permissionDenied) {
        setPhotoPrompt(
          result.error ||
            'Camera or photo permission was denied. Open Android Settings to grant permission.'
        );
        return;
      }
      if (result.error) {
        setPhotoNotice(result.error);
        return;
      }
      if (result.canceled || !result.asset?.uri) return;

      const prevUri = formValues.profilePhotoUri;
      if (prevUri && prevUri !== initialPhotoUri) {
        await deleteStoredPhoto(prevUri).catch(() => {});
      }
      updateField('profilePhotoUri', result.asset.uri);
    } catch (error) {
      setPhotoNotice(error?.message || 'Unable to select tenant profile photo.');
    } finally {
      setPickingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    const prevUri = formValues.profilePhotoUri;
    if (prevUri && prevUri !== initialPhotoUri) {
      deleteStoredPhoto(prevUri).catch(() => {});
    }
    updateField('profilePhotoUri', '');
  };

  const handleFlatPress = () => {
    if (isEditMode || loading) return;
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
    if (loading) return;
    const result = validateTenantForm(formValues, { requireAssignment });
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
        permanentAddress: formValues.permanentAddress.trim(),
        profilePhotoUri: formValues.profilePhotoUri.trim(),
        notes: formValues.notes.trim(),
        emergencyContact: formValues.emergencyContact.trim(),
        emergencyContactName: formValues.emergencyContactName.trim(),
        emergencyContactRelationship: formValues.emergencyContactRelationship.trim(),
        emergencyContactPhone: result.normalizedEmergencyPhone || '',
        emergencyContactAltPhone: result.normalizedEmergencyAltPhone || '',
        joiningDate: formValues.joiningDate.trim(),
        noticeDate: formValues.noticeDate.trim(),
        expectedMoveOutDate: formValues.expectedMoveOutDate.trim(),
        moveOutDate: formValues.moveOutDate.trim(),
        monthlyRent:
          formValues.monthlyRent !== '' ? Number(formValues.monthlyRent) : undefined,
        securityDeposit:
          formValues.securityDeposit !== '' ? Number(formValues.securityDeposit) : 0,
      });
    }
  };

  const hasProperty = Boolean(formValues.propertyId || formValues.propertyName);
  const hasFlat = Boolean(formValues.flatId || formValues.flatNumber);
  const todayISO = formatLocalDateISO(new Date());
  const isFutureMoveIn =
    Boolean(formValues.joiningDate) &&
    isValidISODate(formValues.joiningDate) &&
    formValues.joiningDate > todayISO;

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

        {/* PROFILE PHOTO */}
        <SectionHeader title="Profile Photograph (Optional)" />
        <View style={styles.card}>
          <View style={styles.photoRow}>
            {formValues.profilePhotoUri ? (
              <Image
                source={{ uri: formValues.profilePhotoUri }}
                style={styles.avatarPreview}
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Ionicons
                  name="person-outline"
                  size={28}
                  color={COLORS.secondaryText}
                />
              </View>
            )}

            <View style={styles.photoControls}>
              <View style={styles.photoButtonRow}>
                <CustomButton
                  title={pickingPhoto ? 'Loading...' : 'Gallery'}
                  variant="outlined"
                  onPress={() => handlePickPhoto('library')}
                  disabled={pickingPhoto || loading}
                  style={styles.smallPhotoBtn}
                />
                <CustomButton
                  title="Camera"
                  variant="outlined"
                  onPress={() => handlePickPhoto('camera')}
                  disabled={pickingPhoto || loading}
                  style={styles.smallPhotoBtn}
                />
              </View>
              {formValues.profilePhotoUri ? (
                <CustomButton
                  title="Remove Photo"
                  variant="secondary"
                  onPress={handleRemovePhoto}
                  disabled={loading}
                  style={styles.removePhotoBtn}
                />
              ) : null}
            </View>
          </View>

          {photoPrompt ? (
            <View style={styles.permBox}>
              <Text style={styles.permText}>{photoPrompt}</Text>
              <CustomButton
                title="Open Android Settings"
                variant="outlined"
                onPress={openPhotoPermissionsSettings}
              />
            </View>
          ) : null}
          {photoNotice ? <Text style={styles.errorText}>{photoNotice}</Text> : null}
        </View>

        {/* PERSONAL INFORMATION */}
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
            label="Permanent Address"
            value={formValues.permanentAddress}
            onChangeText={(text) => updateField('permanentAddress', text)}
            placeholder="Home town / permanent residential address"
            multiline
          />

          <CustomInput
            label="Additional Notes"
            value={formValues.notes}
            onChangeText={(text) => updateField('notes', text)}
            placeholder="Optional occupation, family size, vehicle or lease notes"
            multiline
            style={styles.lastField}
          />
        </View>

        {/* EMERGENCY CONTACT INFORMATION */}
        <SectionHeader title="Emergency Contact Information" />
        <View style={styles.card}>
          <CustomInput
            label="Contact Person's Name"
            value={formValues.emergencyContactName}
            onChangeText={(text) => updateField('emergencyContactName', text)}
            placeholder="e.g., Rajesh Sharma"
            error={errors.emergencyContactName}
          />

          <Text style={styles.selectorLabel}>Relationship With Tenant</Text>
          <View style={styles.chipWrapRow}>
            {EMERGENCY_RELATIONSHIPS.map((rel) => {
              const isSelected = formValues.emergencyContactRelationship === rel;
              return (
                <TouchableOpacity
                  key={rel}
                  style={[styles.relChip, isSelected ? styles.statusChipSelected : null]}
                  onPress={() =>
                    updateField('emergencyContactRelationship', isSelected ? '' : rel)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Relationship ${rel}`}
                >
                  <Text
                    style={[
                      styles.statusChipText,
                      isSelected ? styles.statusChipTextSelected : null,
                    ]}
                  >
                    {rel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <CustomInput
            label="Emergency Phone Number"
            value={formValues.emergencyContactPhone}
            onChangeText={(text) => updateField('emergencyContactPhone', text)}
            placeholder="10-digit emergency mobile number"
            keyboardType="phone-pad"
            maxLength={15}
            error={errors.emergencyContactPhone}
          />

          <CustomInput
            label="Alternative Phone Number (Optional)"
            value={formValues.emergencyContactAltPhone}
            onChangeText={(text) => updateField('emergencyContactAltPhone', text)}
            placeholder="Optional secondary emergency phone"
            keyboardType="phone-pad"
            maxLength={15}
            error={errors.emergencyContactAltPhone}
            style={styles.lastField}
          />
        </View>

        {/* RENTAL & LIFECYCLE INFORMATION */}
        <SectionHeader title="Rental & Lifecycle Information" />
        <View style={styles.card}>
          {/* Property Selection */}
          <Text style={styles.selectorLabel}>
            Property Selection {requireAssignment ? <Text style={styles.requiredMark}>*</Text> : null}
          </Text>
          <TouchableOpacity
            style={[
              styles.selectorBox,
              isEditMode || loading ? styles.selectorDisabled : null,
              errors.property ? styles.selectorBoxError : null,
            ]}
            disabled={isEditMode || loading}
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
                {hasProperty
                  ? formValues.propertyName
                  : isEditMode
                  ? 'No active property assignment'
                  : 'Tap to select property'}
              </Text>
            </View>
            {!isEditMode ? (
              <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
            ) : (
              <Ionicons name="lock-closed-outline" size={16} color={COLORS.mutedText} />
            )}
          </TouchableOpacity>
          {errors.property ? (
            <Text style={styles.errorText}>{errors.property}</Text>
          ) : null}

          {/* Flat Selection */}
          <Text style={[styles.selectorLabel, styles.selectorSpacing]}>
            Flat Selection {requireAssignment ? <Text style={styles.requiredMark}>*</Text> : null}
          </Text>
          <TouchableOpacity
            style={[
              styles.selectorBox,
              !hasProperty || isEditMode || loading ? styles.selectorDisabled : null,
              errors.flat ? styles.selectorBoxError : null,
            ]}
            disabled={isEditMode || loading}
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
                  : isEditMode
                  ? 'No active flat assignment'
                  : hasProperty
                  ? 'Tap to select vacant flat'
                  : 'Select a property first'}
              </Text>
            </View>
            {!isEditMode ? (
              <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
            ) : (
              <Ionicons name="lock-closed-outline" size={16} color={COLORS.mutedText} />
            )}
          </TouchableOpacity>
          {isEditMode ? (
            <Text style={styles.lockHint}>
              Flat assignment history is preserved. Use Mark as Vacated on Tenant Details to record move-out and free this unit.
            </Text>
          ) : null}
          {errors.flat ? <Text style={styles.errorText}>{errors.flat}</Text> : null}

          <View style={styles.fieldTopGap}>
            <CustomInput
              label="Occupancy Start / Move-In Date"
              required={requireAssignment}
              value={formValues.joiningDate}
              onChangeText={(text) => updateField('joiningDate', text)}
              placeholder="YYYY-MM-DD (e.g., 2026-12-01)"
              maxLength={10}
              error={errors.joiningDate}
              editable={!loading}
            />
          </View>

          {isFutureMoveIn ? (
            <View style={styles.upcomingHintBox}>
              <Ionicons
                name="calendar-outline"
                size={16}
                color={COLORS.secondaryEmerald}
                style={styles.submitErrorIcon}
              />
              <Text style={styles.upcomingHintText}>
                Future move-in date detected — lifecycle status is set to Upcoming automatically.
              </Text>
            </View>
          ) : null}

          <View style={styles.rowFields}>
            <CustomInput
              label="Monthly Rent (₹)"
              required={requireAssignment}
              value={formValues.monthlyRent}
              onChangeText={(text) =>
                updateField('monthlyRent', text.replace(/[^0-9.]/g, ''))
              }
              placeholder="e.g., 18500"
              keyboardType="numeric"
              error={errors.monthlyRent}
              editable={!loading}
              helperText={
                Number(formValues.monthlyRent) > 0
                  ? formatINR(formValues.monthlyRent)
                  : ''
              }
              style={styles.halfField}
            />
            <CustomInput
              label="Security Deposit (₹)"
              required={requireAssignment}
              value={formValues.securityDeposit}
              onChangeText={(text) =>
                updateField('securityDeposit', text.replace(/[^0-9.]/g, ''))
              }
              placeholder="e.g., 50000"
              keyboardType="numeric"
              error={errors.securityDeposit}
              editable={!loading}
              helperText={
                formValues.securityDeposit !== '' &&
                Number(formValues.securityDeposit) >= 0
                  ? formatINR(formValues.securityDeposit)
                  : ''
              }
              style={styles.halfField}
            />
          </View>

          {/* Tenant Lifecycle Status */}
          <Text style={styles.selectorLabel}>
            Tenant Lifecycle Status <Text style={styles.requiredMark}>*</Text>
          </Text>
          <View style={styles.chipWrapRow}>
            {TENANT_STATUSES.map((statusOption) => {
              const isSelected = formValues.status === statusOption;
              return (
                <TouchableOpacity
                  key={statusOption}
                  style={[
                    styles.statusChipWrap,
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

          {formValues.status === 'Notice Period' ? (
            <View style={styles.lifecycleSubBox}>
              <CustomInput
                label="Notice Given Date"
                value={formValues.noticeDate}
                onChangeText={(text) => updateField('noticeDate', text)}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                error={errors.noticeDate}
              />
              <CustomInput
                label="Expected Move-Out Date"
                value={formValues.expectedMoveOutDate}
                onChangeText={(text) => updateField('expectedMoveOutDate', text)}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                error={errors.expectedMoveOutDate}
                style={styles.lastField}
              />
            </View>
          ) : null}

          {formValues.status === 'Vacated' ? (
            <View style={styles.lifecycleSubBox}>
              <CustomInput
                label="Move-Out Date"
                value={formValues.moveOutDate}
                onChangeText={(text) => updateField('moveOutDate', text)}
                placeholder="YYYY-MM-DD (defaults to today)"
                maxLength={10}
                error={errors.moveOutDate}
                style={styles.lastField}
              />
            </View>
          ) : null}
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
  flex: { flex: 1 },
  scrollContent: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
    paddingBottom: SPACING.XXXL,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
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
  submitErrorIcon: { marginRight: SPACING.SM },
  submitErrorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
  },
  avatarPreview: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  avatarPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoControls: { flex: 1 },
  photoButtonRow: { flexDirection: 'row', gap: SPACING.SM },
  smallPhotoBtn: { flex: 1 },
  removePhotoBtn: { marginTop: SPACING.SM },
  permBox: {
    marginTop: SPACING.MD,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.SM,
  },
  permText: { ...TYPOGRAPHY.caption, color: COLORS.warning, fontWeight: '600' },
  lastField: { marginBottom: 0 },
  selectorLabel: {
    ...COMPONENT_STYLES.inputLabel,
    marginBottom: SPACING.XS,
  },
  selectorSpacing: { marginTop: SPACING.MD },
  requiredMark: { color: COLORS.error },
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.MD,
  },
  selectorDisabled: {
    backgroundColor: COLORS.surfaceAlt,
  },
  selectorBoxError: {
    borderColor: COLORS.error,
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: SPACING.SM,
  },
  selectorIcon: { marginRight: SPACING.SM },
  selectorValue: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    flex: 1,
  },
  selectorPlaceholder: { color: COLORS.mutedText },
  lockHint: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: SPACING.XS,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
  },
  fieldTopGap: { marginTop: SPACING.LG },
  upcomingHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.secondaryEmeraldSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.SM + 2,
    marginBottom: SPACING.MD,
  },
  upcomingHintText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
  rowFields: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfField: { flex: 1 },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  relChip: {
    paddingVertical: SPACING.XS + 2,
    paddingHorizontal: SPACING.MD,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  statusChipWrap: {
    paddingVertical: SPACING.SM,
    paddingHorizontal: SPACING.MD,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  statusChipSelected: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  statusChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  statusChipTextSelected: { color: COLORS.white },
  lifecycleSubBox: {
    marginTop: SPACING.SM,
    paddingTop: SPACING.MD,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  actionButton: { flex: 1 },
});
