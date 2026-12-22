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
import { EXPENSE_CATEGORIES, validateExpenseForm } from '../utils/validators';

const INITIAL_VALUES = {
  title: '',
  category: 'Repairs',
  propertyName: '',
  expenseDate: '',
  amount: '',
  description: '',
  receipt: null,
};

/**
 * Expense creation/editing form with optional receipt document picker.
 */
export default function AddExpenseScreen({ navigation, route }) {
  const existing = route?.params?.expense || null;
  const isEditing = Boolean(existing);

  const [values, setValues] = useState({
    ...INITIAL_VALUES,
    ...(existing || {}),
    amount:
      existing?.amount !== undefined && existing?.amount !== null
        ? String(existing.amount)
        : '',
  });
  const [errors, setErrors] = useState({});
  const [pickerError, setPickerError] = useState('');
  const [validatedExpense, setValidatedExpense] = useState(null);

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

  const handlePickReceipt = async () => {
    try {
      setPickerError('');
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && Array.isArray(result.assets) && result.assets[0]) {
        updateField('receipt', result.assets[0]);
      }
    } catch (error) {
      setPickerError(error?.message || 'Unable to select receipt file.');
    }
  };

  const handleSave = () => {
    const result = validateExpenseForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setValidatedExpense({
      ...values,
      title: values.title.trim(),
      propertyName: values.propertyName.trim(),
      expenseDate: values.expenseDate.trim(),
      amount: Number(values.amount),
      description: values.description.trim(),
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title={isEditing ? 'Edit Expense' : 'Add Expense'}
        subtitle="Property Outflow Entry (INR)"
        showBack
        onBackPress={handleBack}
      />

      {validatedExpense ? (
        <PrototypeNoticeCard
          title="Expense Validated (UI Prototype)"
          message={`Expense "${validatedExpense.title}" (${formatINR(
            validatedExpense.amount
          )}) passed validation. Database persistence will be enabled later.`}
          actions={[
            {
              title: 'Preview Expense Details',
              variant: 'primary',
              onPress: () =>
                navigation?.navigate(STACK_ROUTES.EXPENSE_DETAILS, {
                  expense: validatedExpense,
                  isPrototypePreview: true,
                }),
            },
            {
              title: 'Edit Form',
              variant: 'outlined',
              onPress: () => setValidatedExpense(null),
            },
            {
              title: 'Back to Expenses',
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
                label="Expense Title"
                required
                value={values.title}
                onChangeText={(t) => updateField('title', t)}
                placeholder="e.g., Water motor servicing"
                error={errors.title}
              />

              <FilterChipRow
                label="Category"
                required
                options={EXPENSE_CATEGORIES}
                selectedValue={values.category}
                onSelect={(c) => updateField('category', c)}
                error={errors.category}
              />

              <CustomInput
                label="Property"
                required
                value={values.propertyName}
                onChangeText={(t) => updateField('propertyName', t)}
                placeholder="e.g., Sunrise Residency"
                error={errors.propertyName}
              />

              <View style={styles.rowFields}>
                <CustomInput
                  label="Expense Date"
                  required
                  value={values.expenseDate}
                  onChangeText={(t) => updateField('expenseDate', t)}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  error={errors.expenseDate}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Amount (₹)"
                  required
                  value={values.amount}
                  onChangeText={(t) =>
                    updateField('amount', t.replace(/[^0-9.]/g, ''))
                  }
                  placeholder="e.g., 2400"
                  keyboardType="numeric"
                  error={errors.amount}
                  helperText={Number(values.amount) > 0 ? formatINR(values.amount) : ''}
                  style={styles.halfField}
                />
              </View>

              <CustomInput
                label="Description"
                value={values.description}
                onChangeText={(t) => updateField('description', t)}
                placeholder="Optional invoice or vendor details"
                multiline
                numberOfLines={3}
              />

              <Text style={styles.docLabel}>Optional Receipt Attachment</Text>
              <View style={styles.docBox}>
                <View style={styles.docInfo}>
                  <Ionicons
                    name="attach-outline"
                    size={18}
                    color={COLORS.primaryNavy}
                    style={styles.docIcon}
                  />
                  <Text style={styles.docName} numberOfLines={1}>
                    {values.receipt?.name || 'No receipt file selected'}
                  </Text>
                </View>
                <CustomButton
                  title={values.receipt ? 'Change Receipt' : 'Attach Receipt'}
                  variant="outlined"
                  onPress={handlePickReceipt}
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
                title={isEditing ? 'Save Changes' : 'Save Expense'}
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
