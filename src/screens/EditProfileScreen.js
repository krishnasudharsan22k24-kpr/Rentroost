import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { CustomButton, CustomInput, Header, PrototypeNoticeCard } from '../components';
import { COMPONENT_STYLES, SPACING } from '../styles/theme';
import { validateProfileForm } from '../utils/validators';

/**
 * Landlord profile editing form with validation and Cancel/Save actions.
 */
export default function EditProfileScreen({ navigation, route, profile: propProfile }) {
  const initialProfile = propProfile || route?.params?.profile || {};

  const [values, setValues] = useState({
    fullName: initialProfile.fullName || '',
    mobile: initialProfile.mobile || '',
    email: initialProfile.email || '',
    address: initialProfile.address || '',
    businessName: initialProfile.businessName || '',
  });
  const [errors, setErrors] = useState({});
  const [validatedProfile, setValidatedProfile] = useState(null);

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
    const result = validateProfileForm(values);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setValidatedProfile({
      fullName: values.fullName.trim(),
      mobile: result.normalizedMobile,
      email: values.email.trim(),
      address: values.address.trim(),
      businessName: values.businessName.trim(),
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Edit Profile"
        subtitle="Landlord Contact & Business Info"
        showBack
        onBackPress={handleBack}
      />

      {validatedProfile ? (
        <PrototypeNoticeCard
          title="Profile Validated (UI Prototype)"
          message={`Landlord profile for "${validatedProfile.fullName}" passed validation. Persistent saving to SQLite will be connected later.`}
          actions={[
            {
              title: 'Continue Editing',
              variant: 'outlined',
              onPress: () => setValidatedProfile(null),
            },
            {
              title: 'Back to Profile',
              variant: 'primary',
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
                label="Landlord Name"
                required
                value={values.fullName}
                onChangeText={(t) => updateField('fullName', t)}
                placeholder="e.g., Rajesh Kulkarni"
                error={errors.fullName}
              />

              <CustomInput
                label="Mobile Number"
                required
                value={values.mobile}
                onChangeText={(t) => updateField('mobile', t)}
                placeholder="10-digit mobile (e.g., 9876543210)"
                keyboardType="phone-pad"
                maxLength={14}
                error={errors.mobile}
              />

              <CustomInput
                label="Email Address"
                value={values.email}
                onChangeText={(t) => updateField('email', t)}
                placeholder="Optional (e.g., landlord@example.com)"
                keyboardType="email-address"
                autoCapitalize="none"
                error={errors.email}
              />

              <CustomInput
                label="Address"
                required
                value={values.address}
                onChangeText={(t) => updateField('address', t)}
                placeholder="Full mailing address for rent receipts"
                multiline
                numberOfLines={3}
                error={errors.address}
              />

              <CustomInput
                label="Optional Business Name"
                value={values.businessName}
                onChangeText={(t) => updateField('businessName', t)}
                placeholder="Optional (e.g., Kulkarni Properties)"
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
                title="Save Profile"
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
