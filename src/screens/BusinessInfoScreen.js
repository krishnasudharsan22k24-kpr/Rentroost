import { useCallback, useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  CustomInput,
  Header,
  LoadingIndicator,
} from '../components';
import { useAppTheme } from '../context/ThemeContext';
import { getLandlordProfile, saveBusinessInfo } from '../database';
import { RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  deleteStoredPhoto,
  openPhotoPermissionsSettings,
  pickMaintenancePhoto,
} from '../utils/maintenancePhotoStorage';
import { validateBusinessForm } from '../utils/validators';

/**
 * Rental Business Information screen (all fields optional; GST not required).
 * Configured details automatically appear on PDF rent receipts and financial reports.
 */
export default function BusinessInfoScreen({ navigation }) {
  const { colors } = useAppTheme();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickingLogo, setPickingLogo] = useState(false);
  const [banner, setBanner] = useState(null);
  const [permissionPrompt, setPermissionPrompt] = useState('');
  const [originalLogoUri, setOriginalLogoUri] = useState('');
  const [logoAvailable, setLogoAvailable] = useState(true);

  const [form, setForm] = useState({
    businessName: '',
    businessAddress: '',
    businessPhone: '',
    businessEmail: '',
    businessLogoUri: '',
    businessNotes: '',
  });
  const [errors, setErrors] = useState({});

  const loadBusiness = useCallback(async () => {
    setLoading(true);
    try {
      const profile = await getLandlordProfile();
      setForm({
        businessName: profile.businessName || '',
        businessAddress: profile.businessAddress || '',
        businessPhone: profile.businessPhone || '',
        businessEmail: profile.businessEmail || '',
        businessLogoUri: profile.businessLogoUri || '',
        businessNotes: profile.businessNotes || '',
      });
      setOriginalLogoUri(profile.businessLogoUri || '');
      setLogoAvailable(
        !profile.businessLogoUri || Boolean(profile.businessLogoAvailable)
      );
    } catch (error) {
      setBanner({
        type: 'error',
        text: error?.message || 'Unable to load rental business information.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBusiness();
  }, [loadBusiness]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: '' }));
    }
    setBanner(null);
  };

  const handlePickLogo = async (source) => {
    setPickingLogo(true);
    setPermissionPrompt('');
    setBanner(null);
    try {
      const result = await pickMaintenancePhoto({
        source,
        hint: 'business_logo',
      });
      if (result.permissionDenied) {
        setPermissionPrompt(
          result.error ||
            'Camera or photo library access was denied. Enable permission in Android Settings.'
        );
        return;
      }
      if (result.error) {
        setBanner({
          type: 'error',
          text: result.error,
        });
        return;
      }
      if (result.canceled || !result.asset?.uri) return;
      const previousTemp = form.businessLogoUri;
      if (previousTemp && previousTemp !== originalLogoUri) {
        await deleteStoredPhoto(previousTemp).catch(() => {});
      }
      setForm((prev) => ({ ...prev, businessLogoUri: result.asset.uri }));
      setLogoAvailable(true);
    } catch (error) {
      setBanner({
        type: 'error',
        text: error?.message || 'Unable to attach logo image.',
      });
    } finally {
      setPickingLogo(false);
    }
  };

  const handleRemoveLogo = () => {
    setForm((prev) => ({ ...prev, businessLogoUri: '' }));
    setLogoAvailable(true);
    setBanner(null);
  };

  const handleSave = async () => {
    const validation = validateBusinessForm(form);
    if (!validation.isValid) {
      setErrors(validation.errors);
      setBanner({
        type: 'error',
        text: 'Please fix the highlighted business fields before saving.',
      });
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      await saveBusinessInfo(form);
      if (originalLogoUri && originalLogoUri !== form.businessLogoUri) {
        await deleteStoredPhoto(originalLogoUri).catch(() => {});
      }
      setOriginalLogoUri(form.businessLogoUri);
      setBanner({
        type: 'success',
        text: 'Rental business information saved to local storage.',
      });
      navigation.goBack();
    } catch (error) {
      if (error?.validationErrors) {
        setErrors(error.validationErrors);
      }
      setBanner({
        type: 'error',
        text: error?.message || 'Could not save business information.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="Rental Business Info"
        subtitle="Optional details for PDF receipts & reports"
        onBackPress={() => navigation.goBack()}
      />

      {loading ? (
        <LoadingIndicator message="Loading business information..." />
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.infoBanner,
                {
                  backgroundColor: colors.primaryNavySoft,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={colors.secondaryEmerald}
                style={styles.bannerIcon}
              />
              <Text style={[styles.infoText, { color: colors.primaryText }]}>
                Individual landlords without a registered firm or GST number can
                leave any fields blank. Personal profile details will be used
                automatically instead.
              </Text>
            </View>

            {banner ? (
              <View
                style={[
                  styles.feedbackBanner,
                  {
                    backgroundColor:
                      banner.type === 'error'
                        ? colors.errorSoft
                        : colors.successSoft,
                    borderColor:
                      banner.type === 'error' ? colors.error : colors.success,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    {
                      color:
                        banner.type === 'error' ? colors.error : colors.success,
                    },
                  ]}
                >
                  {banner.text}
                </Text>
              </View>
            ) : null}

            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.cardBg,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
                Business Logo (Optional)
              </Text>

              <View style={styles.logoRow}>
                {form.businessLogoUri && logoAvailable ? (
                  <Image
                    source={{ uri: form.businessLogoUri }}
                    style={styles.logoPreview}
                  />
                ) : (
                  <View
                    style={[
                      styles.logoPlaceholder,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name="business-outline"
                      size={28}
                      color={colors.secondaryText}
                    />
                  </View>
                )}

                <View style={styles.logoActions}>
                  {form.businessLogoUri && !logoAvailable ? (
                    <Text
                      style={[styles.warningCaption, { color: colors.warning }]}
                    >
                      Previous logo file is unavailable on this device. Choose a
                      new logo or remove it.
                    </Text>
                  ) : (
                    <Text
                      style={[
                        styles.caption,
                        { color: colors.secondaryText },
                      ]}
                    >
                      Stored locally on this device for business identification.
                    </Text>
                  )}

                  <View style={styles.photoButtonRow}>
                    <CustomButton
                      title={pickingLogo ? 'Selecting...' : 'Gallery'}
                      variant="outlined"
                      onPress={() => handlePickLogo('gallery')}
                      disabled={pickingLogo || saving}
                      style={styles.smallBtn}
                    />
                    <CustomButton
                      title="Camera"
                      variant="outlined"
                      onPress={() => handlePickLogo('camera')}
                      disabled={pickingLogo || saving}
                      style={styles.smallBtn}
                    />
                  </View>
                  {form.businessLogoUri ? (
                    <CustomButton
                      title="Remove Logo"
                      variant="secondary"
                      onPress={handleRemoveLogo}
                      disabled={saving}
                      style={styles.removeBtn}
                    />
                  ) : null}
                </View>
              </View>

              {permissionPrompt ? (
                <View
                  style={[
                    styles.permissionBox,
                    {
                      backgroundColor: colors.warningSoft,
                      borderColor: colors.warning,
                    },
                  ]}
                >
                  <Text style={[styles.permissionText, { color: colors.warning }]}>
                    {permissionPrompt}
                  </Text>
                  <CustomButton
                    title="Open Android Settings"
                    variant="outlined"
                    onPress={openPhotoPermissionsSettings}
                  />
                </View>
              ) : null}
            </View>

            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.cardBg,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
                Business Identity & Contact
              </Text>

              <CustomInput
                label="Business Name (Optional)"
                value={form.businessName}
                onChangeText={(text) => updateField('businessName', text)}
                placeholder="e.g., Sharma Residency & Estates"
              />
              <CustomInput
                label="Business Phone Number"
                value={form.businessPhone}
                onChangeText={(text) => updateField('businessPhone', text)}
                placeholder="10-digit office / manager number"
                keyboardType="phone-pad"
                error={errors.businessPhone}
              />
              <CustomInput
                label="Business Email Address"
                value={form.businessEmail}
                onChangeText={(text) => updateField('businessEmail', text)}
                placeholder="e.g., billing@sharmaestates.example"
                keyboardType="email-address"
                autoCapitalize="none"
                error={errors.businessEmail}
              />
              <CustomInput
                label="Business Address"
                value={form.businessAddress}
                onChangeText={(text) => updateField('businessAddress', text)}
                placeholder="Office or billing correspondence address"
                multiline
              />
              <CustomInput
                label="Additional Business Information"
                value={form.businessNotes}
                onChangeText={(text) => updateField('businessNotes', text)}
                placeholder="Optional note printed as business context (e.g., UPI ID note or rent inquiry hours)"
                multiline
              />
            </View>

            <View style={styles.actions}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                onPress={() => navigation.goBack()}
                disabled={saving}
                style={styles.actionBtn}
              />
              <CustomButton
                title="Save Business Info"
                variant="primary"
                onPress={handleSave}
                loading={saving}
                disabled={saving}
                style={styles.actionBtn}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  scrollContent: { padding: SPACING.LG, paddingBottom: SPACING.XXXL },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  bannerIcon: { marginRight: SPACING.SM, marginTop: 2 },
  infoText: { ...TYPOGRAPHY.caption, flex: 1, lineHeight: 18 },
  feedbackBanner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  feedbackText: { ...TYPOGRAPHY.bodySecondary, fontWeight: '600' },
  card: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.LG,
    marginBottom: SPACING.LG,
  },
  sectionTitle: {
    ...TYPOGRAPHY.cardTitle,
    marginBottom: SPACING.MD,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
  },
  logoPreview: {
    width: 76,
    height: 76,
    borderRadius: RADIUS.md,
    resizeMode: 'cover',
  },
  logoPlaceholder: {
    width: 76,
    height: 76,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoActions: { flex: 1 },
  caption: { ...TYPOGRAPHY.caption, marginBottom: SPACING.SM },
  warningCaption: { ...TYPOGRAPHY.caption, fontWeight: '600', marginBottom: SPACING.SM },
  photoButtonRow: { flexDirection: 'row', gap: SPACING.SM },
  smallBtn: { flex: 1 },
  removeBtn: { marginTop: SPACING.SM },
  permissionBox: {
    marginTop: SPACING.MD,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.SM,
  },
  permissionText: { ...TYPOGRAPHY.caption, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: SPACING.MD, marginTop: SPACING.SM },
  actionBtn: { flex: 1 },
});
