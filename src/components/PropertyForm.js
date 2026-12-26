import { useState } from 'react';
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
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  PROPERTY_AMENITIES,
  PROPERTY_TYPES,
  validatePropertyForm,
} from '../utils/validators';
import {
  PROPERTY_PHOTOS_DIR,
  pickAndPersistPropertyDocument,
} from '../utils/propertyDocumentStorage';

const DEFAULT_VALUES = {
  name: '',
  propertyType: 'Apartment',
  address: '',
  city: '',
  state: '',
  pinCode: '',
  floors: '',
  totalFlats: '',
  description: '',
  purchaseDate: '',
  notes: '',
};

/**
 * Shared property form reused across AddPropertyScreen and EditPropertyScreen.
 */
export default function PropertyForm({
  initialValues,
  submitLabel = 'Save Property',
  loading = false,
  submitError = '',
  onSubmit,
  onCancel,
}) {
  const [formValues, setFormValues] = useState(() => ({
    ...DEFAULT_VALUES,
    ...(initialValues
      ? {
          name: initialValues.name ?? '',
          propertyType: initialValues.propertyType || 'Apartment',
          address: initialValues.address ?? '',
          city: initialValues.city ?? '',
          state: initialValues.state ?? '',
          pinCode: initialValues.pinCode ?? '',
          floors:
            initialValues.floors !== undefined && initialValues.floors !== null
              ? String(initialValues.floors)
              : '',
          totalFlats:
            initialValues.totalFlats !== undefined && initialValues.totalFlats !== null
              ? String(initialValues.totalFlats)
              : '',
          description: initialValues.description ?? '',
          purchaseDate: initialValues.purchaseDate ?? '',
          notes: initialValues.notes ?? '',
        }
      : {}),
  }));
  const [selectedAmenities, setSelectedAmenities] = useState(() =>
    Array.isArray(initialValues?.amenitiesList)
      ? initialValues.amenitiesList
      : String(initialValues?.amenities || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
  );
  const [galleryUris, setGalleryUris] = useState(() => {
    const existingGallery = Array.isArray(initialValues?.galleryUris)
      ? initialValues.galleryUris.filter(Boolean)
      : [];
    if (existingGallery.length > 0) return existingGallery;
    return initialValues?.imageUri ? [initialValues.imageUri] : [];
  });
  const [coverImageUri, setCoverImageUri] = useState(
    () =>
      initialValues?.imageUri ||
      (Array.isArray(initialValues?.galleryUris) ? initialValues.galleryUris[0] || '' : '')
  );
  const [photoError, setPhotoError] = useState('');
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [errors, setErrors] = useState({});

  const updateField = (field, value) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const toggleAmenity = (amenity) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((item) => item !== amenity) : [...prev, amenity]
    );
  };

  const handleAddPhoto = async (source = 'gallery') => {
    if (pickingPhoto || loading) return;
    setPickingPhoto(true);
    setPhotoError('');
    try {
      const res = await pickAndPersistPropertyDocument({
        source,
        directory: PROPERTY_PHOTOS_DIR,
        hint: formValues.name || 'property',
        imagesOnly: true,
      });
      if (res.canceled) {
        if (res.error) setPhotoError(res.error);
        return;
      }
      const uri = res.asset?.uri;
      if (uri) {
        setGalleryUris((prev) => (prev.includes(uri) ? prev : [...prev, uri]));
        setCoverImageUri((prev) => prev || uri);
      }
    } catch (error) {
      setPhotoError(error?.message || 'Unable to add property photo.');
    } finally {
      setPickingPhoto(false);
    }
  };

  const handleRemovePhoto = (uriToRemove) => {
    setGalleryUris((prev) => {
      const next = prev.filter((item) => item !== uriToRemove);
      if (coverImageUri === uriToRemove) {
        setCoverImageUri(next[0] || '');
      }
      return next;
    });
  };

  const handleSubmit = () => {
    if (loading) return;
    const result = validatePropertyForm(formValues);
    if (!result.isValid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    if (typeof onSubmit === 'function') {
      const normalizedGallery = galleryUris.filter(Boolean);
      const resolvedCover =
        coverImageUri && normalizedGallery.includes(coverImageUri)
          ? coverImageUri
          : normalizedGallery[0] || '';
      onSubmit({
        ...formValues,
        name: formValues.name.trim(),
        address: formValues.address.trim(),
        city: formValues.city.trim(),
        state: formValues.state.trim(),
        pinCode: formValues.pinCode.trim(),
        floors: Number(formValues.floors),
        totalFlats: Number(formValues.totalFlats),
        description: formValues.description.trim(),
        purchaseDate: formValues.purchaseDate.trim(),
        notes: formValues.notes.trim(),
        amenities: selectedAmenities.join(', '),
        imageUri: resolvedCover,
        galleryUris: normalizedGallery,
      });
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
            label="Property Name"
            required
            value={formValues.name}
            onChangeText={(text) => updateField('name', text)}
            placeholder="e.g., Sunrise Apartments"
            error={errors.name}
          />

          <View style={styles.typeSection}>
            <Text style={styles.typeLabel}>
              Property Type <Text style={styles.requiredMark}>*</Text>
            </Text>
            <View style={styles.chipsWrap}>
              {PROPERTY_TYPES.map((type) => {
                const isSelected = formValues.propertyType === type;
                return (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.chip,
                      isSelected ? styles.chipSelected : null,
                    ]}
                    onPress={() => updateField('propertyType', type)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Property type ${type}`}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        isSelected ? styles.chipTextSelected : null,
                      ]}
                    >
                      {type}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {errors.propertyType ? (
              <Text style={styles.errorText}>{errors.propertyType}</Text>
            ) : null}
          </View>

          <CustomInput
            label="Address"
            required
            value={formValues.address}
            onChangeText={(text) => updateField('address', text)}
            placeholder="House/Plot No., Street, Locality"
            error={errors.address}
          />

          <View style={styles.rowFields}>
            <CustomInput
              label="City"
              required
              value={formValues.city}
              onChangeText={(text) => updateField('city', text)}
              placeholder="e.g., Bengaluru"
              error={errors.city}
              style={styles.halfField}
            />
            <CustomInput
              label="State"
              required
              value={formValues.state}
              onChangeText={(text) => updateField('state', text)}
              placeholder="e.g., Karnataka"
              error={errors.state}
              style={styles.halfField}
            />
          </View>

          <CustomInput
            label="PIN Code"
            required
            value={formValues.pinCode}
            onChangeText={(text) => updateField('pinCode', text.replace(/[^0-9]/g, ''))}
            placeholder="6-digit Indian PIN (e.g., 560001)"
            keyboardType="number-pad"
            maxLength={6}
            error={errors.pinCode}
          />

          <View style={styles.rowFields}>
            <CustomInput
              label="Number of Floors"
              required
              value={formValues.floors}
              onChangeText={(text) => updateField('floors', text.replace(/[^0-9]/g, ''))}
              placeholder="e.g., 3"
              keyboardType="number-pad"
              error={errors.floors}
              style={styles.halfField}
            />
            <CustomInput
              label="Total Flats"
              required
              value={formValues.totalFlats}
              onChangeText={(text) =>
                updateField('totalFlats', text.replace(/[^0-9]/g, ''))
              }
              placeholder="e.g., 6"
              keyboardType="number-pad"
              error={errors.totalFlats}
              style={styles.halfField}
            />
          </View>

          <CustomInput
            label="Property Description"
            value={formValues.description}
            onChangeText={(text) => updateField('description', text)}
            placeholder="Optional overview (landmarks, architecture, water supply)"
            multiline
            numberOfLines={3}
          />

          <CustomInput
            label="Purchase Date (Optional)"
            value={formValues.purchaseDate}
            onChangeText={(text) => updateField('purchaseDate', text)}
            placeholder="YYYY-MM-DD (e.g., 2021-04-15)"
            error={errors.purchaseDate}
          />

          <View style={styles.typeSection}>
            <Text style={styles.typeLabel}>Available Amenities</Text>
            <View style={styles.chipsWrap}>
              {PROPERTY_AMENITIES.map((amenity) => {
                const selected = selectedAmenities.includes(amenity);
                return (
                  <TouchableOpacity
                    key={amenity}
                    style={[styles.chip, selected ? styles.chipSelected : null]}
                    onPress={() => toggleAmenity(amenity)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected ? styles.chipTextSelected : null,
                      ]}
                    >
                      {amenity}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.typeSection}>
            <Text style={styles.typeLabel}>Property Photos & Gallery</Text>
            <View style={styles.photoButtonRow}>
              <CustomButton
                title={pickingPhoto ? 'Adding...' : 'Choose Photo'}
                variant="outlined"
                size="sm"
                leftIcon={
                  <Ionicons name="images-outline" size={16} color={COLORS.primaryNavy} />
                }
                onPress={() => handleAddPhoto('gallery')}
                disabled={pickingPhoto || loading}
                style={styles.halfField}
              />
              <CustomButton
                title="Take Photo"
                variant="outlined"
                size="sm"
                leftIcon={
                  <Ionicons name="camera-outline" size={16} color={COLORS.primaryNavy} />
                }
                onPress={() => handleAddPhoto('camera')}
                disabled={pickingPhoto || loading}
                style={styles.halfField}
              />
            </View>
            {photoError ? <Text style={styles.errorText}>{photoError}</Text> : null}
            {galleryUris.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.galleryScroll}
              >
                {galleryUris.map((uri, idx) => {
                  const isCover = uri === coverImageUri || (!coverImageUri && idx === 0);
                  return (
                    <View key={uri} style={styles.galleryItem}>
                      <Image source={{ uri }} style={styles.galleryImage} resizeMode="cover" />
                      <View style={styles.galleryActions}>
                        <TouchableOpacity
                          onPress={() => setCoverImageUri(uri)}
                          style={[styles.coverTag, isCover ? styles.coverTagActive : null]}
                          accessibilityRole="button"
                        >
                          <Text
                            style={[
                              styles.coverTagText,
                              isCover ? styles.coverTagTextActive : null,
                            ]}
                          >
                            {isCover ? 'Cover' : 'Set Cover'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleRemovePhoto(uri)}
                          style={styles.removePhotoBtn}
                          accessibilityRole="button"
                          accessibilityLabel="Remove property photo"
                        >
                          <Ionicons name="close-circle" size={18} color={COLORS.error} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            ) : (
              <Text style={styles.helperNote}>
                Photos are stored privately on this device. Optional cover photo appears on portfolio cards.
              </Text>
            )}
          </View>

          <CustomInput
            label="Additional Notes"
            value={formValues.notes}
            onChangeText={(text) => updateField('notes', text)}
            placeholder="Tax assessment ID, caretaker details, or society notes"
            multiline
            numberOfLines={2}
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
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  typeSection: {
    marginBottom: SPACING.LG,
  },
  typeLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  requiredMark: {
    color: COLORS.error,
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
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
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
  photoButtonRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.SM,
  },
  helperNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  galleryScroll: {
    marginTop: SPACING.XS,
  },
  galleryItem: {
    marginRight: SPACING.SM,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceAlt,
    width: 112,
  },
  galleryImage: {
    width: 112,
    height: 76,
  },
  galleryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.XS,
    paddingVertical: 4,
  },
  coverTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  coverTagActive: {
    backgroundColor: COLORS.secondaryEmerald,
    borderColor: COLORS.secondaryEmerald,
  },
  coverTagText: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  coverTagTextActive: {
    color: COLORS.white,
  },
  removePhotoBtn: {
    padding: 2,
  },
});
