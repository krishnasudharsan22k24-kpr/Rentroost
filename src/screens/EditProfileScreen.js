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
import { getLandlordProfile, saveLandlordProfile } from '../database';
import { RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  deleteStoredPhoto,
  openPhotoPermissionsSettings,
  pickMaintenancePhoto,
} from '../utils/maintenancePhotoStorage';
import { validateProfileForm } from '../utils/validators';

/**
 * Landlord Personal Profile edit form persisted permanently to SQLite.
 */
export default function EditProfileScreen({ navigation, route }) {
  const { colors } = useAppTheme();
  const initialParam = route?.params?.profile;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [permissionPrompt, setPermissionPrompt] = useState('');
  const [originalPhotoUri, setOriginalPhotoUri] = useState('');
  const [photoAvailable, setPhotoAvailable] = useState(true);

  const [form, setForm] = useState({
    fullName: initialParam?.fullName || '',
    phone: initialParam?.phone || '',
    email: initialParam?.email || '',
    address: initialParam?.address || '',
    city: initialParam?.city || '',
    state: initialParam?.state || '',
    pinCode: initialParam?.pinCode || '',
    profilePhotoUri: initialParam?.profilePhotoUri || '',
  });
  const [errors, setErrors] = useState({});

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const saved = await getLandlordProfile();
      setForm({
        fullName: saved.fullName || initialParam?.fullName || '',
        phone: saved.phone || initialParam?.phone || '',
        email: saved.email || initialParam?.email || '',
        address: saved.address || initialParam?.address || '',
        city: saved.city || '',
        state: saved.state || '',
        pinCode: saved.pinCode || '',
        profilePhotoUri: saved.profilePhotoUri || '',
      });
      setOriginalPhotoUri(saved.profilePhotoUri || '');
      setPhotoAvailable(
        !saved.profilePhotoUri || Boolean(saved.profilePhotoAvailable)
      );
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to load landlord profile.',
      });
    } finally {
      setLoading(false);
    }
  }, [initialParam]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key] || (key === 'phone' && errors.mobile)) {
      setErrors((prev) => ({
        ...prev,
        [key]: '',
        ...(key === 'phone' ? { mobile: '' } : {}),
      }));
    }
    setFeedback(null);
  };

  const handlePickPhoto = async (source) => {
    setPickingPhoto(true);
    setPermissionPrompt('');
    setFeedback(null);
    try {
      const result = await pickMaintenancePhoto({
        source,
        hint: 'landlord_profile_photo',
      });
      if (result.permissionDenied) {
        setPermissionPrompt(
          result.error ||
            'Photo or camera permission was denied. Enable it in Android Settings to pick a profile photo.'
        );
        return;
      }
      if (result.error) {
        setFeedback({
          type: 'error',
          text: result.error,
        });
        return;
      }
      if (result.canceled || !result.asset?.uri) return;
      const prevTemp = form.profilePhotoUri;
      if (prevTemp && prevTemp !== originalPhotoUri) {
        await deleteStoredPhoto(prevTemp).catch(() => {});
      }
      setForm((prev) => ({ ...prev, profilePhotoUri: result.asset.uri }));
      setPhotoAvailable(true);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Failed to attach profile photograph.',
      });
    } finally {
      setPickingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setForm((prev) => ({ ...prev, profilePhotoUri: '' }));
    setPhotoAvailable(true);
    setFeedback(null);
  };

  const handleSave = async () => {
    const validation = validateProfileForm({ ...form, mobile: form.phone });
    if (!validation.isValid) {
      setErrors(validation.errors);
      setFeedback({
        type: 'error',
        text: 'Please correct the highlighted fields.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await saveLandlordProfile(form);
      if (originalPhotoUri && originalPhotoUri !== form.profilePhotoUri) {
        await deleteStoredPhoto(originalPhotoUri).catch(() => {});
      }
      setOriginalPhotoUri(form.profilePhotoUri);
      navigation.goBack();
    } catch (error) {
      if (error?.validationErrors) {
        setErrors(error.validationErrors);
      }
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to save landlord profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="Edit Landlord Profile"
        subtitle="Saved locally on this Android device"
        onBackPress={() => navigation.goBack()}
      />

      {loading ? (
        <LoadingIndicator message="Loading landlord profile..." />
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
            {feedback ? (
              <View
                style={[
                  styles.feedbackBanner,
                  {
                    backgroundColor:
                      feedback.type === 'error'
                        ? colors.errorSoft
                        : colors.successSoft,
                    borderColor:
                      feedback.type === 'error' ? colors.error : colors.success,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    {
                      color:
                        feedback.type === 'error' ? colors.error : colors.success,
                    },
                  ]}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            {/* PROFILE PHOTO PICKER */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.cardBg, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
                Profile Photograph
              </Text>

              <View style={styles.photoRow}>
                {form.profilePhotoUri && photoAvailable ? (
                  <Image
                    source={{ uri: form.profilePhotoUri }}
                    style={styles.avatarPreview}
                  />
                ) : (
                  <View
                    style={[
                      styles.avatarPlaceholder,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name="person-outline"
                      size={30}
                      color={colors.secondaryText}
                    />
                  </View>
                )}

                <View style={styles.photoControls}>
                  <View style={styles.photoButtons}>
                    <CustomButton
                      title={pickingPhoto ? 'Selecting...' : 'Gallery'}
                      variant="outlined"
                      onPress={() => handlePickPhoto('gallery')}
                      disabled={pickingPhoto || saving}
                      style={styles.smallBtn}
                    />
                    <CustomButton
                      title="Camera"
                      variant="outlined"
                      onPress={() => handlePickPhoto('camera')}
                      disabled={pickingPhoto || saving}
                      style={styles.smallBtn}
                    />
                  </View>
                  {form.profilePhotoUri ? (
                    <CustomButton
                      title="Remove Photo"
                      variant="secondary"
                      onPress={handleRemovePhoto}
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

            {/* PERSONAL INFORMATION */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.cardBg, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
                Landlord Personal Details
              </Text>

              <CustomInput
                label="Full Name"
                value={form.fullName}
                onChangeText={(text) => updateField('fullName', text)}
                placeholder="Enter full name"
                error={errors.fullName}
                required
              />
              <CustomInput
                label="Phone Number"
                value={form.phone}
                onChangeText={(text) => updateField('phone', text)}
                placeholder="10-digit Indian mobile number"
                keyboardType="phone-pad"
                error={errors.mobile || errors.phone}
                required
              />
              <CustomInput
                label="Email Address"
                value={form.email}
                onChangeText={(text) => updateField('email', text)}
                placeholder="landlord@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                error={errors.email}
              />
              <CustomInput
                label="Residential Address"
                value={form.address}
                onChangeText={(text) => updateField('address', text)}
                placeholder="House / street / locality"
                multiline
                error={errors.address}
                required
              />
              <CustomInput
                label="City"
                value={form.city}
                onChangeText={(text) => updateField('city', text)}
                placeholder="e.g., Bengaluru"
              />
              <CustomInput
                label="State"
                value={form.state}
                onChangeText={(text) => updateField('state', text)}
                placeholder="e.g., Karnataka"
              />
              <CustomInput
                label="PIN Code"
                value={form.pinCode}
                onChangeText={(text) => updateField('pinCode', text)}
                placeholder="6-digit PIN code (e.g., 560001)"
                keyboardType="number-pad"
                maxLength={6}
                error={errors.pinCode}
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
                title="Save Profile"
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
  sectionTitle: { ...TYPOGRAPHY.cardTitle, marginBottom: SPACING.MD },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
  },
  avatarPreview: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  avatarPlaceholder: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoControls: { flex: 1 },
  photoButtons: { flexDirection: 'row', gap: SPACING.SM },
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
