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
import { CustomButton, CustomInput, Header } from '../components';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';
import { validateFlatForm } from '../utils/validators';

const INITIAL_FLAT_VALUES = {
  flatNumber: '',
  floorNumber: '',
  monthlyRent: '',
  bedrooms: '',
  bathrooms: '',
  description: '',
};

/**
 * Form screen for adding a flat associated with a selected property
 * (UI validation prototype pending SQLite integration).
 */
export default function AddFlatScreen({ navigation, route, property: propItem }) {
  const property = propItem || route?.params?.property || { name: 'Selected Property' };

  const [values, setValues] = useState(INITIAL_FLAT_VALUES);
  const [errors, setErrors] = useState({});
  const [validatedFlat, setValidatedFlat] = useState(null);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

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

  const handleSaveFlat = () => {
    const result = validateFlatForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setValidatedFlat({
      propertyId: property.id || null,
      propertyName: property.name,
      flatNumber: values.flatNumber.trim(),
      floorNumber: Number(values.floorNumber),
      monthlyRent: Number(values.monthlyRent),
      bedrooms: Number(values.bedrooms),
      bathrooms: Number(values.bathrooms),
      description: values.description.trim(),
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Add Flat"
        subtitle={property.name ? `For ${property.name}` : 'New Flat Unit'}
        showBack
        onBackPress={handleBack}
      />

      {validatedFlat ? (
        <View style={styles.noticeWrapper}>
          <View style={styles.noticeCard}>
            <View style={styles.noticeIconBox}>
              <Ionicons
                name="information-circle-outline"
                size={22}
                color={COLORS.primaryNavy}
              />
            </View>
            <Text style={styles.noticeTitle}>Flat Validated (UI Prototype)</Text>
            <Text style={styles.noticeBody}>
              Flat {validatedFlat.flatNumber} ({formatINR(validatedFlat.monthlyRent)}/mo)
              for &quot;{validatedFlat.propertyName}&quot; passed validation. Database
              persistence will be added in Modules 10–11.
            </Text>

            <CustomButton
              title="Edit Flat Details"
              variant="outlined"
              onPress={() => setValidatedFlat(null)}
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Back to Flats"
              variant="primary"
              onPress={handleBack}
              fullWidth
            />
          </View>
        </View>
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
            {/* Associated Property Context */}
            <View style={styles.propertyBanner}>
              <View style={styles.bannerIconBox}>
                <Ionicons name="business-outline" size={18} color={COLORS.primaryNavy} />
              </View>
              <View style={styles.bannerTextWrap}>
                <Text style={styles.bannerEyebrow}>ASSOCIATED PROPERTY</Text>
                <Text style={styles.bannerName} numberOfLines={1}>
                  {property.name || 'Selected Property'}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.rowFields}>
                <CustomInput
                  label="Flat Number"
                  required
                  value={values.flatNumber}
                  onChangeText={(text) => updateField('flatNumber', text)}
                  placeholder="e.g., 101 or A-204"
                  error={errors.flatNumber}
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
                title="Save Flat"
                variant="primary"
                onPress={handleSaveFlat}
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
  propertyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.card,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  bannerIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.MD,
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
  noticeWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  noticeCard: {
    ...COMPONENT_STYLES.whiteCard,
    padding: SPACING.XL,
    alignItems: 'center',
  },
  noticeIconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.MD,
  },
  noticeTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.SM,
    textAlign: 'center',
  },
  noticeBody: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    marginBottom: SPACING.XL,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
});
