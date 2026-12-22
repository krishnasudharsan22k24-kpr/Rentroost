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
import { MAINTENANCE_CATEGORIES, validateMaintenanceForm } from '../utils/validators';

const INITIAL_VALUES = {
  title: '',
  propertyName: '',
  flatNumber: '',
  tenantName: '',
  category: 'Plumbing',
  description: '',
  requestDate: '',
  estimatedCost: '',
  assignedPerson: '',
  status: 'Pending',
};

/**
 * Form screen for creating or editing a maintenance request (UI prototype pending SQLite).
 */
export default function AddMaintenanceScreen({ navigation, route }) {
  const existing = route?.params?.maintenance || null;
  const isEditing = Boolean(existing);

  const [values, setValues] = useState({
    ...INITIAL_VALUES,
    ...(existing || {}),
    estimatedCost:
      existing?.estimatedCost !== undefined && existing?.estimatedCost !== null
        ? String(existing.estimatedCost)
        : '',
  });
  const [errors, setErrors] = useState({});
  const [validatedRequest, setValidatedRequest] = useState(null);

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
    const result = validateMaintenanceForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setValidatedRequest({
      ...values,
      title: values.title.trim(),
      propertyName: values.propertyName.trim(),
      flatNumber: values.flatNumber.trim(),
      tenantName: values.tenantName.trim(),
      description: values.description.trim(),
      requestDate: values.requestDate.trim(),
      estimatedCost: values.estimatedCost !== '' ? Number(values.estimatedCost) : 0,
      assignedPerson: values.assignedPerson.trim(),
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title={isEditing ? 'Edit Maintenance' : 'Add Maintenance'}
        subtitle="Repair & Service Request"
        showBack
        onBackPress={handleBack}
      />

      {validatedRequest ? (
        <PrototypeNoticeCard
          title="Maintenance Validated (UI Prototype)"
          message={`Request "${validatedRequest.title}" (${validatedRequest.category}, est. ${formatINR(
            validatedRequest.estimatedCost
          )}) passed validation. Database saving will be connected later.`}
          actions={[
            {
              title: 'Preview Request Details',
              variant: 'primary',
              onPress: () =>
                navigation?.navigate(STACK_ROUTES.MAINTENANCE_DETAILS, {
                  maintenance: validatedRequest,
                  isPrototypePreview: true,
                }),
            },
            {
              title: 'Edit Request Form',
              variant: 'outlined',
              onPress: () => setValidatedRequest(null),
            },
            {
              title: 'Back to Maintenance',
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
                label="Request Title"
                required
                value={values.title}
                onChangeText={(t) => updateField('title', t)}
                placeholder="e.g., Kitchen sink pipe leak"
                error={errors.title}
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
                label="Tenant"
                value={values.tenantName}
                onChangeText={(t) => updateField('tenantName', t)}
                placeholder="Optional tenant name"
              />

              <FilterChipRow
                label="Category"
                required
                options={MAINTENANCE_CATEGORIES}
                selectedValue={values.category}
                onSelect={(c) => updateField('category', c)}
                error={errors.category}
              />

              <CustomInput
                label="Description"
                required
                value={values.description}
                onChangeText={(t) => updateField('description', t)}
                placeholder="Describe the repair issue and urgency"
                multiline
                numberOfLines={3}
                error={errors.description}
              />

              <View style={styles.rowFields}>
                <CustomInput
                  label="Request Date"
                  required
                  value={values.requestDate}
                  onChangeText={(t) => updateField('requestDate', t)}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  error={errors.requestDate}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Estimated Cost (₹)"
                  value={values.estimatedCost}
                  onChangeText={(t) =>
                    updateField('estimatedCost', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 1500"
                  keyboardType="numeric"
                  error={errors.estimatedCost}
                  style={styles.halfField}
                />
              </View>

              <CustomInput
                label="Assigned Person"
                value={values.assignedPerson}
                onChangeText={(t) => updateField('assignedPerson', t)}
                placeholder="Optional technician or vendor name"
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
                title={isEditing ? 'Save Changes' : 'Save Request'}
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
