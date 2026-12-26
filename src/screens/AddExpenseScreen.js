import { useCallback, useEffect, useState } from 'react';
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
import {
  CustomButton,
  CustomInput,
  EmptyState,
  FilterChipRow,
  Header,
  LoadingIndicator,
} from '../components';
import {
  createPropertyExpense,
  getAllProperties,
  getExpenseById,
  getFlatsByPropertyId,
  updatePropertyExpense,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  EXPENSE_RECEIPTS_DIR,
  pickAndPersistPropertyDocument,
} from '../utils/propertyDocumentStorage';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  validateExpenseForm,
} from '../utils/validators';

function getTodayISO() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * SQLite-backed Add / Edit Property Expense form with Property & Flat selection,
 * payment methods, categories, validation, and local private receipt attachment.
 */
export default function AddExpenseScreen({ navigation, route }) {
  const incomingExpense = route?.params?.expense || null;
  const expenseId = route?.params?.expenseId || incomingExpense?.id || '';
  const isEditing = Boolean(expenseId || incomingExpense?.id);
  const presetPropertyId =
    route?.params?.propertyId || incomingExpense?.propertyId || '';
  const presetFlatId = route?.params?.flatId || incomingExpense?.flatId || '';

  const [properties, setProperties] = useState([]);
  const [flats, setFlats] = useState([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickingAttachment, setPickingAttachment] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [pickerError, setPickerError] = useState('');
  const [errors, setErrors] = useState({});

  const [values, setValues] = useState({
    title: incomingExpense?.title || '',
    category: incomingExpense?.category || 'Repairs',
    propertyId: presetPropertyId || '',
    propertyName: incomingExpense?.propertyName || '',
    flatId: presetFlatId || '',
    expenseDate: incomingExpense?.expenseDate || getTodayISO(),
    amount:
      incomingExpense?.amount !== undefined && incomingExpense?.amount !== null
        ? String(incomingExpense.amount)
        : '',
    paymentMethod: incomingExpense?.paymentMethod || 'Cash',
    description: incomingExpense?.description || '',
    attachmentUri: incomingExpense?.attachmentUri || '',
  });

  const loadBootstrap = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [propsList, existingRecord] = await Promise.all([
        getAllProperties(),
        expenseId && !incomingExpense ? getExpenseById(expenseId) : Promise.resolve(incomingExpense),
      ]);
      setProperties(propsList);

      const resolvedPropId =
        existingRecord?.propertyId || presetPropertyId || propsList[0]?.id || '';
      const matchedProp = propsList.find((p) => p.id === resolvedPropId);

      if (existingRecord) {
        setValues({
          title: existingRecord.title || '',
          category: existingRecord.category || 'Repairs',
          propertyId: resolvedPropId,
          propertyName: matchedProp?.name || existingRecord.propertyName || '',
          flatId: existingRecord.flatId || '',
          expenseDate: existingRecord.expenseDate || getTodayISO(),
          amount:
            existingRecord.amount !== undefined && existingRecord.amount !== null
              ? String(existingRecord.amount)
              : '',
          paymentMethod: existingRecord.paymentMethod || 'Cash',
          description: existingRecord.description || '',
          attachmentUri: existingRecord.attachmentUri || '',
        });
      } else if (matchedProp) {
        setValues((prev) => ({
          ...prev,
          propertyId: matchedProp.id,
          propertyName: matchedProp.name,
        }));
      }
    } catch (error) {
      setSubmitError(error?.message || 'Unable to load properties for expense entry.');
    } finally {
      setLoadingInit(false);
    }
  }, [expenseId, incomingExpense, presetPropertyId]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    let active = true;
    const loadFlats = async () => {
      if (!values.propertyId) {
        setFlats([]);
        return;
      }
      try {
        const list = await getFlatsByPropertyId(values.propertyId);
        if (active) setFlats(list);
      } catch {
        if (active) setFlats([]);
      }
    };
    loadFlats();
    return () => {
      active = false;
    };
  }, [values.propertyId]);

  const handleBack = () => {
    if (saving) return;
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

  const handleSelectProperty = (prop) => {
    setValues((prev) => ({
      ...prev,
      propertyId: prop.id,
      propertyName: prop.name,
      flatId: '',
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.property;
      delete next.propertyName;
      return next;
    });
  };

  const handlePickReceipt = async (source = 'document') => {
    if (pickingAttachment || saving) return;
    setPickingAttachment(true);
    setPickerError('');
    try {
      const res = await pickAndPersistPropertyDocument({
        source,
        directory: EXPENSE_RECEIPTS_DIR,
        hint: values.title || 'expense_receipt',
      });
      if (res.canceled) {
        if (res.error) setPickerError(res.error);
        return;
      }
      if (res.asset?.uri) {
        updateField('attachmentUri', res.asset.uri);
      }
    } catch (error) {
      setPickerError(error?.message || 'Unable to attach receipt.');
    } finally {
      setPickingAttachment(false);
    }
  };

  const handleSubmit = async () => {
    if (saving) return;
    setSubmitError('');

    const validation = validateExpenseForm(values);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const targetId = expenseId || incomingExpense?.id;
      const saved = isEditing && targetId
        ? await updatePropertyExpense(targetId, {
            ...values,
            amount: Number(values.amount),
          })
        : await createPropertyExpense({
            ...values,
            amount: Number(values.amount),
          });

      const msg = isEditing
        ? `Expense "${saved.title}" updated.`
        : `Expense "${saved.title}" recorded.`;

      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];

      if (prevRoute?.name === STACK_ROUTES.PROPERTY_DETAILS) {
        navigation.navigate({
          name: STACK_ROUTES.PROPERTY_DETAILS,
          params: {
            propertyId: saved.propertyId,
            successMessage: msg,
          },
          merge: true,
        });
      } else if (prevRoute?.name === STACK_ROUTES.EXPENSE_DETAILS) {
        navigation.navigate({
          name: STACK_ROUTES.EXPENSE_DETAILS,
          params: {
            expenseId: saved.id,
            expense: saved,
            successMessage: msg,
          },
          merge: true,
        });
      } else if (prevRoute?.name === STACK_ROUTES.EXPENSES) {
        navigation.navigate({
          name: STACK_ROUTES.EXPENSES,
          params: { successMessage: msg },
          merge: true,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(error?.message || 'Unable to save expense in SQLite.');
    } finally {
      setSaving(false);
    }
  };

  if (loadingInit) {
    return (
      <View style={styles.screen}>
        <Header
          title={isEditing ? 'Edit Expense' : 'Add Expense'}
          subtitle="Property Expense"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading properties..." />
      </View>
    );
  }

  if (properties.length === 0) {
    return (
      <View style={styles.screen}>
        <Header
          title={isEditing ? 'Edit Expense' : 'Add Expense'}
          subtitle="Property Required"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="business-outline"
            title="No Properties Found"
            description="Create a rental property first before recording property expenses."
            actionLabel="Add Property"
            onActionPress={() => navigation?.navigate(STACK_ROUTES.ADD_PROPERTY)}
          />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Header
        title={isEditing ? 'Edit Expense' : 'Add Expense'}
        subtitle={
          isEditing
            ? 'Update Property Outflow'
            : 'Record Property Operating Expense'
        }
        showBack
        onBackPress={handleBack}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {submitError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={{ marginRight: SPACING.SM }}
            />
            <Text style={styles.errorBannerText}>{submitError}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <CustomInput
            label="Expense Title"
            required
            value={values.title}
            onChangeText={(text) => updateField('title', text)}
            placeholder="e.g., Common Area Electricity Bill"
            error={errors.title}
          />

          <Text style={styles.sectionLabel}>
            Property <Text style={styles.requiredMark}>*</Text>
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {properties.map((p) => {
              const selected = values.propertyId === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.chip, selected ? styles.chipSelected : null]}
                  onPress={() => handleSelectProperty(p)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selected ? styles.chipTextSelected : null,
                    ]}
                  >
                    {p.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {errors.property || errors.propertyName ? (
            <Text style={styles.errorText}>
              {errors.property || errors.propertyName}
            </Text>
          ) : null}

          {flats.length > 0 ? (
            <>
              <Text style={styles.sectionLabel}>Flat (Optional)</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <TouchableOpacity
                  style={[styles.chip, !values.flatId ? styles.chipSelected : null]}
                  onPress={() => updateField('flatId', '')}
                >
                  <Text
                    style={[
                      styles.chipText,
                      !values.flatId ? styles.chipTextSelected : null,
                    ]}
                  >
                    Entire Building
                  </Text>
                </TouchableOpacity>
                {flats.map((f) => {
                  const selected = values.flatId === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.chip, selected ? styles.chipSelected : null]}
                      onPress={() => updateField('flatId', f.id)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected ? styles.chipTextSelected : null,
                        ]}
                      >
                        Flat {f.flatNumber}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <Text style={styles.sectionLabel}>
            Expense Category <Text style={styles.requiredMark}>*</Text>
          </Text>
          <FilterChipRow
            options={EXPENSE_CATEGORIES}
            selected={values.category}
            onSelect={(cat) => updateField('category', cat)}
            style={styles.chipsSpacing}
          />
          {errors.category ? (
            <Text style={styles.errorText}>{errors.category}</Text>
          ) : null}

          <View style={styles.rowFields}>
            <CustomInput
              label="Amount (₹)"
              required
              value={values.amount}
              onChangeText={(text) => updateField('amount', text.replace(/[^0-9.]/g, ''))}
              placeholder="e.g., 2400"
              keyboardType="numeric"
              error={errors.amount}
              style={styles.halfField}
            />
            <CustomInput
              label="Expense Date"
              required
              value={values.expenseDate}
              onChangeText={(text) => updateField('expenseDate', text)}
              placeholder="YYYY-MM-DD"
              error={errors.expenseDate}
              style={styles.halfField}
            />
          </View>

          <Text style={styles.sectionLabel}>Payment Method</Text>
          <FilterChipRow
            options={PAYMENT_METHODS}
            selected={values.paymentMethod}
            onSelect={(method) => updateField('paymentMethod', method)}
            style={styles.chipsSpacing}
          />

          <Text style={styles.sectionLabel}>Receipt / Bill Attachment (Optional)</Text>
          <View style={styles.attachButtonRow}>
            <CustomButton
              title={pickingAttachment ? 'Attaching...' : 'Pick PDF / Image'}
              variant="outlined"
              size="sm"
              leftIcon={
                <Ionicons name="attach-outline" size={16} color={COLORS.primaryNavy} />
              }
              onPress={() => handlePickReceipt('document')}
              disabled={pickingAttachment || saving}
              style={styles.halfField}
            />
            <CustomButton
              title="Receipt Photo"
              variant="outlined"
              size="sm"
              leftIcon={
                <Ionicons name="camera-outline" size={16} color={COLORS.primaryNavy} />
              }
              onPress={() => handlePickReceipt('gallery')}
              disabled={pickingAttachment || saving}
              style={styles.halfField}
            />
          </View>
          {pickerError ? <Text style={styles.errorText}>{pickerError}</Text> : null}

          {values.attachmentUri ? (
            <View style={styles.attachedPill}>
              <Ionicons
                name="document-text-outline"
                size={16}
                color={COLORS.secondaryEmerald}
              />
              <Text style={styles.attachedText} numberOfLines={1}>
                Receipt attached privately on device
              </Text>
              <TouchableOpacity onPress={() => updateField('attachmentUri', '')}>
                <Text style={styles.removeAttach}>Remove</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <CustomInput
            label="Notes / Description"
            value={values.description}
            onChangeText={(text) => updateField('description', text)}
            placeholder="Vendor name, invoice number, or details"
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
            disabled={saving}
            style={styles.halfField}
          />
          <CustomButton
            title={isEditing ? 'Save Changes' : 'Save Expense'}
            variant="primary"
            onPress={handleSubmit}
            loading={saving}
            disabled={saving}
            style={styles.halfField}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  centerWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.error,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  sectionLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  requiredMark: {
    color: COLORS.error,
  },
  chipRow: {
    gap: SPACING.SM,
    paddingBottom: SPACING.MD,
  },
  chip: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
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
  chipsSpacing: {
    marginBottom: SPACING.MD,
  },
  rowFields: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfField: {
    flex: 1,
  },
  attachButtonRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.SM,
  },
  attachedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.secondaryEmeraldSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.SM,
    marginBottom: SPACING.MD,
    gap: SPACING.SM,
  },
  attachedText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  removeAttach: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '700',
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: -SPACING.SM,
    marginBottom: SPACING.MD,
  },
  lastField: {
    marginBottom: 0,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.LG,
  },
});
