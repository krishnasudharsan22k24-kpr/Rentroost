import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import CustomButton from './CustomButton';
import CustomInput from './CustomInput';
import EmptyState from './EmptyState';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { persistAgreementDocument, validatePdfAsset } from '../utils/documentStorage';
import { formatINR } from '../utils/formatters';
import { validateAgreementForm } from '../utils/validators';

const DEFAULT_VALUES = {
  agreementNumber: '',
  tenantId: '',
  tenantAssignmentId: '',
  tenantName: '',
  propertyId: '',
  propertyName: '',
  flatId: '',
  flatNumber: '',
  startDate: '',
  endDate: '',
  monthlyRent: '',
  securityDeposit: '',
  renewalDate: '',
  document: null,
};

/**
 * Shared rental agreement form linking active tenant assignments, dates, INR terms,
 * and persistent PDF attachment across AddAgreementScreen and EditAgreementScreen.
 */
export default function AgreementForm({
  activeTenants = [],
  initialValues = null,
  isEditMode = false,
  submitLabel = 'Save Agreement',
  loading = false,
  submitError = '',
  showDepositToggle = false,
  onNavigateAddTenant,
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() => ({
    ...DEFAULT_VALUES,
    ...(initialValues
      ? {
          agreementNumber: initialValues.agreementNumber ?? '',
          tenantId: initialValues.tenantId ?? '',
          tenantAssignmentId: initialValues.tenantAssignmentId ?? '',
          tenantName: initialValues.tenantName ?? '',
          propertyId: initialValues.propertyId ?? '',
          propertyName: initialValues.propertyName ?? '',
          flatId: initialValues.flatId ?? '',
          flatNumber: initialValues.flatNumber ?? '',
          startDate: initialValues.startDate ?? '',
          endDate: initialValues.endDate ?? '',
          monthlyRent:
            initialValues.monthlyRent !== undefined &&
            initialValues.monthlyRent !== null &&
            initialValues.monthlyRent !== ''
              ? String(initialValues.monthlyRent)
              : '',
          securityDeposit:
            initialValues.securityDeposit !== undefined &&
            initialValues.securityDeposit !== null &&
            initialValues.securityDeposit !== ''
              ? String(initialValues.securityDeposit)
              : '',
          renewalDate: initialValues.renewalDate ?? '',
          document: initialValues.document || null,
        }
      : {}),
  }));

  const [autoCreateDeposit, setAutoCreateDeposit] = useState(true);
  const [tenantModalVisible, setTenantModalVisible] = useState(false);
  const [pickingPdf, setPickingPdf] = useState(false);
  const [pickerError, setPickerError] = useState('');
  const [errors, setErrors] = useState({});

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

  const handleSelectTenant = (tenant) => {
    setValues((prev) => ({
      ...prev,
      tenantId: tenant.id,
      tenantAssignmentId: tenant.activeAssignmentId || '',
      tenantName: tenant.fullName || '',
      propertyId: tenant.propertyId || '',
      propertyName: tenant.propertyName || '',
      flatId: tenant.flatId || '',
      flatNumber: tenant.flatNumber || '',
      startDate: prev.startDate || tenant.joiningDate || new Date().toISOString().slice(0, 10),
      monthlyRent:
        tenant.monthlyRent !== undefined && tenant.monthlyRent !== null
          ? String(tenant.monthlyRent)
          : prev.monthlyRent,
      securityDeposit:
        tenant.securityDeposit !== undefined && tenant.securityDeposit !== null
          ? String(tenant.securityDeposit)
          : prev.securityDeposit,
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.tenantName;
      delete next.propertyName;
      delete next.flatNumber;
      delete next.monthlyRent;
      delete next.securityDeposit;
      return next;
    });
    setTenantModalVisible(false);
  };

  const handlePickPdf = async () => {
    if (loading || pickingPdf) return;
    setPickingPdf(true);
    setPickerError('');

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
          values.agreementNumber || 'agreement'
        );
        updateField('document', persisted);
      }
    } catch (error) {
      setPickerError(error?.message || 'Unable to attach PDF document.');
    } finally {
      setPickingPdf(false);
    }
  };

  const handleSubmit = () => {
    if (loading || pickingPdf) return;
    const validation = validateAgreementForm(values);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    if (typeof onSubmit === 'function') {
      onSubmit({
        agreementNumber: values.agreementNumber.trim(),
        tenantId: values.tenantId,
        tenantAssignmentId: values.tenantAssignmentId,
        tenantName: values.tenantName.trim(),
        propertyId: values.propertyId,
        propertyName: values.propertyName.trim(),
        flatId: values.flatId,
        flatNumber: values.flatNumber.trim(),
        startDate: values.startDate.trim(),
        endDate: values.endDate.trim(),
        renewalDate: values.renewalDate.trim(),
        monthlyRent: Number(values.monthlyRent),
        securityDeposit: Number(values.securityDeposit || 0),
        document: values.document,
        documentUri: values.document?.uri || '',
        documentName: values.document?.name || '',
        documentSize: values.document?.size ?? null,
        autoCreateDeposit: showDepositToggle ? autoCreateDeposit : false,
      });
    }
  };

  const hasTenantSelected = Boolean(values.tenantId || values.tenantName);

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

        <View style={styles.card}>
          <CustomInput
            label="Agreement Number"
            required
            value={values.agreementNumber}
            onChangeText={(t) => updateField('agreementNumber', t)}
            placeholder="e.g., RR-2026-001"
            editable={!loading}
            error={errors.agreementNumber}
          />

          {/* Active Assigned Tenant Selector */}
          <Text style={styles.selectorLabel}>
            Tenant Assignment <Text style={styles.requiredMark}>*</Text>
          </Text>
          <TouchableOpacity
            style={[
              styles.selectorBox,
              isEditMode || loading ? styles.selectorDisabled : null,
              errors.tenantName ? styles.selectorBoxError : null,
            ]}
            disabled={isEditMode || loading}
            onPress={() => setTenantModalVisible(true)}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel="Select Assigned Tenant"
          >
            <View style={styles.selectorLeft}>
              <Ionicons
                name="person-outline"
                size={18}
                color={hasTenantSelected ? COLORS.primaryNavy : COLORS.secondaryText}
                style={styles.selectorIcon}
              />
              <Text
                style={[
                  styles.selectorValue,
                  !hasTenantSelected ? styles.selectorPlaceholder : null,
                ]}
                numberOfLines={1}
              >
                {hasTenantSelected
                  ? values.tenantName
                  : 'Tap to select assigned active tenant'}
              </Text>
            </View>
            {isEditMode ? (
              <Ionicons name="lock-closed-outline" size={16} color={COLORS.mutedText} />
            ) : (
              <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
            )}
          </TouchableOpacity>
          {errors.tenantName ? (
            <Text style={styles.errorText} accessibilityRole="alert">
              {errors.tenantName}
            </Text>
          ) : null}

          <View style={[styles.rowFields, styles.unitRow]}>
            <CustomInput
              label="Property"
              required
              value={values.propertyName}
              placeholder="Auto-filled from assignment"
              editable={false}
              error={errors.propertyName}
              style={styles.halfField}
            />
            <CustomInput
              label="Flat"
              required
              value={values.flatNumber ? `Flat ${values.flatNumber}` : ''}
              placeholder="Auto-filled"
              editable={false}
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
              editable={!loading}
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
              editable={!loading}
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
              editable={!loading}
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
              editable={!loading}
              error={errors.securityDeposit}
              style={styles.halfField}
            />
          </View>

          <CustomInput
            label="Renewal Reminder Date"
            value={values.renewalDate}
            onChangeText={(t) => updateField('renewalDate', t)}
            placeholder="Optional YYYY-MM-DD"
            maxLength={10}
            editable={!loading}
            error={errors.renewalDate}
          />

          {showDepositToggle && Number(values.securityDeposit) >= 0 ? (
            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.toggleTitle}>Record in Deposit Ledger</Text>
                <Text style={styles.toggleSubtitle}>
                  Save {formatINR(values.securityDeposit || 0)} into security deposit tracking
                </Text>
              </View>
              <Switch
                value={autoCreateDeposit}
                onValueChange={setAutoCreateDeposit}
                disabled={loading}
                trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
                thumbColor={
                  autoCreateDeposit ? COLORS.secondaryEmerald : COLORS.mutedText
                }
              />
            </View>
          ) : null}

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
              <View style={styles.docTextWrap}>
                <Text style={styles.docName} numberOfLines={1}>
                  {values.document?.name || 'No PDF document attached'}
                </Text>
                {values.document?.size ? (
                  <Text style={styles.docMeta}>
                    {Math.max(1, Math.round(values.document.size / 1024))} KB • Persistent PDF
                  </Text>
                ) : null}
              </View>
            </View>

            <CustomButton
              title={
                pickingPdf
                  ? 'Attaching PDF...'
                  : values.document
                  ? 'Change PDF'
                  : 'Select PDF'
              }
              variant="outlined"
              loading={pickingPdf}
              disabled={loading || pickingPdf}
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
            onPress={onCancel}
            disabled={loading || pickingPdf}
            style={styles.actionButton}
          />
          <CustomButton
            title={submitLabel}
            variant="primary"
            onPress={handleSubmit}
            loading={loading}
            disabled={loading || pickingPdf}
            style={styles.actionButton}
          />
        </View>
      </ScrollView>

      {/* Tenant Assignment Selection Modal */}
      <Modal
        visible={tenantModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setTenantModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Assigned Tenant</Text>
              <TouchableOpacity
                onPress={() => setTenantModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close tenant picker"
              >
                <Ionicons name="close" size={22} color={COLORS.secondaryText} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {activeTenants.length > 0 ? (
                activeTenants.map((tenant) => {
                  const selected = values.tenantId === tenant.id;
                  return (
                    <TouchableOpacity
                      key={tenant.id}
                      style={[
                        styles.tenantOption,
                        selected ? styles.tenantOptionSelected : null,
                      ]}
                      onPress={() => handleSelectTenant(tenant)}
                      activeOpacity={0.82}
                      accessibilityRole="button"
                      accessibilityLabel={`Select tenant ${tenant.fullName}, ${tenant.propertyName}, Flat ${tenant.flatNumber}`}
                    >
                      <View style={styles.tenantOptionCopy}>
                        <Text style={styles.tenantOptionName}>{tenant.fullName}</Text>
                        <Text style={styles.tenantOptionMeta}>
                          {tenant.propertyName} • Flat {tenant.flatNumber} •{' '}
                          {formatINR(tenant.monthlyRent)}/mo
                        </Text>
                      </View>
                      {selected ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={22}
                          color={COLORS.secondaryEmerald}
                        />
                      ) : (
                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color={COLORS.secondaryText}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })
              ) : (
                <EmptyState
                  iconName="people-outline"
                  title="No assigned active tenants"
                  description="Register an active tenant and assign them to a vacant flat before creating a rental agreement."
                  actionLabel={onNavigateAddTenant ? 'Add Tenant' : undefined}
                  onActionPress={
                    onNavigateAddTenant
                      ? () => {
                          setTenantModalVisible(false);
                          onNavigateAddTenant();
                        }
                      : undefined
                  }
                />
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  unitRow: {
    marginTop: SPACING.LG,
  },
  rowFields: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfField: {
    flex: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
    gap: SPACING.MD,
  },
  toggleCopy: {
    flex: 1,
  },
  toggleTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  toggleSubtitle: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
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
  docTextWrap: {
    flex: 1,
  },
  docName: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
  },
  docMeta: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryEmerald,
    fontWeight: '600',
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
    maxHeight: '78%',
    ...SHADOWS.floating,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.LG,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
  },
  modalScroll: {
    maxHeight: 380,
  },
  tenantOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.SM,
    gap: SPACING.SM,
  },
  tenantOptionSelected: {
    borderColor: COLORS.secondaryEmerald,
    backgroundColor: COLORS.secondaryEmeraldSoft,
  },
  tenantOptionCopy: {
    flex: 1,
  },
  tenantOptionName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  tenantOptionMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
});
