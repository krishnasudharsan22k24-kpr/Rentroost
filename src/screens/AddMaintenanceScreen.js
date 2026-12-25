import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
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
  MaintenanceCategoryPicker,
  StatusBadge,
} from '../components';
import {
  createMaintenanceRequest,
  createServiceProvider,
  getAllProperties,
  getAllServiceProviders,
  getAllTenants,
  getFlatsByPropertyId,
  getMaintenanceRequestById,
  updateMaintenanceRequest,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatLocalDateISO } from '../utils/rentStatus';
import {
  openPhotoPermissionsSettings,
  pickMaintenancePhoto,
} from '../utils/maintenancePhotoStorage';
import {
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PRIORITIES,
  validateMaintenanceForm,
} from '../utils/validators';

/**
 * SQLite-backed form screen to log new maintenance requests or edit existing ones,
 * linking existing properties, flats, optional tenants, technicians, and photos.
 */
export default function AddMaintenanceScreen({ navigation, route }) {
  const editingId =
    route?.params?.maintenanceId || route?.params?.maintenance?.id || '';
  const isEditing = Boolean(editingId);

  const initialPropertyId = route?.params?.propertyId || '';
  const initialFlatId = route?.params?.flatId || '';
  const initialTenantId = route?.params?.tenantId || '';

  const [properties, setProperties] = useState([]);
  const [flats, setFlats] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [providers, setProviders] = useState([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [propertyId, setPropertyId] = useState(initialPropertyId);
  const [flatId, setFlatId] = useState(initialFlatId);
  const [tenantId, setTenantId] = useState(initialTenantId);
  const [category, setCategory] = useState('Plumbing');
  const [priority, setPriority] = useState('MEDIUM');
  const [requestDate, setRequestDate] = useState(formatLocalDateISO(new Date()));
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('');
  const [assignedTechnicianId, setAssignedTechnicianId] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [notes, setNotes] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [photoPermissionNotice, setPhotoPermissionNotice] = useState('');

  const [pickerModal, setPickerModal] = useState(null); // 'property' | 'flat' | 'tenant' | 'technician' | null
  const [quickTechModal, setQuickTechModal] = useState(false);
  const [techName, setTechName] = useState('');
  const [techPhone, setTechPhone] = useState('');
  const [techCategory, setTechCategory] = useState('Plumbing');
  const [techError, setTechError] = useState('');
  const [savingTech, setSavingTech] = useState(false);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setSubmitError('');

    try {
      const [propsList, tenantsList, providersList, existingReq] =
        await Promise.all([
          getAllProperties(),
          getAllTenants(),
          getAllServiceProviders({ activeOnly: true }),
          editingId ? getMaintenanceRequestById(editingId) : Promise.resolve(null),
        ]);

      setProperties(Array.isArray(propsList) ? propsList : []);
      setTenants(Array.isArray(tenantsList) ? tenantsList : []);
      setProviders(Array.isArray(providersList) ? providersList : []);

      let resolvedPropertyId = initialPropertyId;
      let resolvedFlatId = initialFlatId;

      if (existingReq) {
        resolvedPropertyId = existingReq.propertyId || '';
        resolvedFlatId = existingReq.flatId || '';
        setTitle(existingReq.title || '');
        setDescription(existingReq.description || '');
        setPropertyId(resolvedPropertyId);
        setFlatId(resolvedFlatId);
        setTenantId(existingReq.tenantId || '');
        setCategory(
          MAINTENANCE_CATEGORIES.includes(existingReq.category)
            ? existingReq.category
            : 'Other'
        );
        setPriority(existingReq.priority || 'MEDIUM');
        setRequestDate(existingReq.requestDate || formatLocalDateISO(new Date()));
        setExpectedCompletionDate(existingReq.expectedCompletionDate || '');
        setAssignedTechnicianId(existingReq.assignedTechnicianId || '');
        setEstimatedCost(
          existingReq.estimatedCost !== undefined && existingReq.estimatedCost !== null
            ? String(existingReq.estimatedCost)
            : ''
        );
        setNotes(existingReq.notes || '');
      }

      if (resolvedPropertyId) {
        const propFlats = await getFlatsByPropertyId(resolvedPropertyId);
        setFlats(Array.isArray(propFlats) ? propFlats : []);
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to load properties, flats, or request info.'
      );
    } finally {
      setLoading(false);
    }
  }, [editingId, initialPropertyId, initialFlatId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const selectedProperty = useMemo(
    () => properties.find((p) => p.id === propertyId) || null,
    [properties, propertyId]
  );
  const selectedFlat = useMemo(
    () => flats.find((f) => f.id === flatId) || null,
    [flats, flatId]
  );
  const selectedTenant = useMemo(
    () => tenants.find((t) => t.id === tenantId) || null,
    [tenants, tenantId]
  );
  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === assignedTechnicianId) || null,
    [providers, assignedTechnicianId]
  );

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSelectProperty = async (prop) => {
    setPickerModal(null);
    setPropertyId(prop.id);
    setFlatId('');
    setErrors((prev) => ({ ...prev, property: undefined, flat: undefined }));
    try {
      const propFlats = await getFlatsByPropertyId(prop.id);
      setFlats(Array.isArray(propFlats) ? propFlats : []);
    } catch {
      setFlats([]);
    }
  };

  const handleSelectFlat = (flatObj) => {
    setPickerModal(null);
    if (!flatObj) {
      setFlatId('');
      setErrors((prev) => ({ ...prev, flat: undefined }));
      return;
    }
    setFlatId(flatObj.id);
    setErrors((prev) => ({ ...prev, flat: undefined }));
    // Suggest active tenant residing in that flat when no tenant explicitly selected
    if (flatObj.activeTenantId && !tenantId) {
      setTenantId(flatObj.activeTenantId);
    }
  };

  const handleAttachPhoto = async (source, photoType = 'before') => {
    setPhotoPermissionNotice('');
    setSubmitError('');
    const result = await pickMaintenancePhoto({
      source,
      hint: `maint_${photoType}`,
    });

    if (result.permissionDenied) {
      setPhotoPermissionNotice(result.error || 'Photo access permission denied.');
      return;
    }
    if (result.error) {
      setSubmitError(result.error);
      return;
    }
    if (!result.canceled && result.asset) {
      setPendingAttachments((prev) => [
        ...prev,
        {
          tempId: `tmp_${Date.now()}_${prev.length}`,
          photoType,
          fileUri: result.asset.uri,
          fileName: result.asset.fileName,
          mimeType: result.asset.mimeType,
          fileSize: result.asset.fileSize,
        },
      ]);
    }
  };

  const handleCreateQuickTechnician = async () => {
    if (savingTech) return;
    setTechError('');
    setSavingTech(true);
    try {
      const created = await createServiceProvider({
        name: techName,
        phone: techPhone,
        serviceCategory: techCategory,
      });
      setProviders((prev) => [created, ...prev]);
      setAssignedTechnicianId(created.id);
      setQuickTechModal(false);
      setTechName('');
      setTechPhone('');
    } catch (error) {
      setTechError(error?.message || 'Unable to save technician.');
    } finally {
      setSavingTech(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSubmitError('');

    const allowBuildingLevel = flats.length === 0;
    const validation = validateMaintenanceForm({
      title,
      propertyId,
      flatId,
      allowBuildingLevel: true,
      category,
      priority,
      description,
      requestDate,
      expectedCompletionDate,
      estimatedCost,
    });

    const nextErrors = { ...validation.errors };
    if (flats.length > 0 && !flatId && allowBuildingLevel === false) {
      nextErrors.flat = 'Select a flat for this property.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      let saved;
      if (isEditing) {
        saved = await updateMaintenanceRequest(editingId, {
          title,
          description,
          propertyId,
          flatId: flatId || '',
          tenantId: tenantId || '',
          category,
          priority,
          requestDate,
          expectedCompletionDate,
          assignedTechnicianId: assignedTechnicianId || '',
          estimatedCost: estimatedCost !== '' ? Number(estimatedCost) : 0,
          notes,
        });
        navigation?.goBack();
        return;
      }

      saved = await createMaintenanceRequest({
        title,
        description,
        propertyId,
        flatId: flatId || '',
        tenantId: tenantId || '',
        category,
        priority,
        requestDate,
        expectedCompletionDate,
        assignedTechnicianId: assignedTechnicianId || '',
        estimatedCost: estimatedCost !== '' ? Number(estimatedCost) : 0,
        notes,
        attachments: pendingAttachments,
      });

      if (navigation && typeof navigation.replace === 'function') {
        navigation.replace(STACK_ROUTES.MAINTENANCE_DETAILS, {
          maintenanceId: saved.id,
          maintenance: saved,
          successMessage: `Maintenance request "${saved.title}" saved.`,
        });
      } else {
        navigation?.goBack();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to save maintenance request in SQLite.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title={isEditing ? 'Edit Maintenance' : 'Add Maintenance'}
          subtitle="Repair & Service Request"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator message="Loading properties & service records..." fullScreen />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Header
        title={isEditing ? 'Edit Maintenance' : 'Add Maintenance'}
        subtitle="Repair & Service Request"
        showBack
        onBackPress={handleBack}
      />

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
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={COLORS.error}
                style={styles.bannerIcon}
              />
              <Text style={styles.errorBannerText}>{submitError}</Text>
            </View>
          ) : null}

          {photoPermissionNotice ? (
            <View style={styles.warnBanner}>
              <Text style={styles.warnText}>{photoPermissionNotice}</Text>
              <CustomButton
                title="Settings"
                variant="outlined"
                size="sm"
                onPress={openPhotoPermissionsSettings}
              />
            </View>
          ) : null}

          {properties.length === 0 ? (
            <EmptyState
              iconName="business-outline"
              title="Add a Property First"
              description="Maintenance requests must link to an existing RentRoost property. Create a property first, then log repair requests."
              actionLabel="Add Property"
              onActionPress={() => navigation?.navigate(STACK_ROUTES.ADD_PROPERTY)}
            />
          ) : (
            <View style={styles.card}>
              <CustomInput
                label="Request Title"
                required
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
                }}
                placeholder="e.g., Kitchen sink pipe leak"
                error={errors.title}
              />

              {/* Property Picker */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Property <Text style={styles.requiredMark}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[styles.selector, errors.property ? styles.selectorError : null]}
                  onPress={() => setPickerModal('property')}
                  accessibilityRole="button"
                  accessibilityLabel="Select Property"
                >
                  <Text
                    style={[
                      styles.selectorText,
                      !selectedProperty ? styles.placeholderText : null,
                    ]}
                  >
                    {selectedProperty
                      ? `${selectedProperty.name} (${selectedProperty.city || selectedProperty.address})`
                      : 'Select property from database'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={COLORS.secondaryText} />
                </TouchableOpacity>
                {errors.property ? (
                  <Text style={styles.fieldError}>{errors.property}</Text>
                ) : null}
              </View>

              {/* Flat Picker */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Flat Number</Text>
                <TouchableOpacity
                  style={[
                    styles.selector,
                    !propertyId ? styles.selectorDisabled : null,
                    errors.flat ? styles.selectorError : null,
                  ]}
                  disabled={!propertyId}
                  onPress={() => setPickerModal('flat')}
                  accessibilityRole="button"
                  accessibilityLabel="Select Flat Number"
                >
                  <Text
                    style={[
                      styles.selectorText,
                      !selectedFlat ? styles.placeholderText : null,
                    ]}
                  >
                    {!propertyId
                      ? 'Choose a property first'
                      : selectedFlat
                      ? `Flat ${selectedFlat.flatNumber}${
                          selectedFlat.tenantName ? ` (${selectedFlat.tenantName})` : ''
                        }`
                      : 'Optional / Property Common Area'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={COLORS.secondaryText} />
                </TouchableOpacity>
                {errors.flat ? (
                  <Text style={styles.fieldError}>{errors.flat}</Text>
                ) : null}
              </View>

              {/* Optional Tenant Picker */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Tenant (Optional)</Text>
                <TouchableOpacity
                  style={styles.selector}
                  onPress={() => setPickerModal('tenant')}
                  accessibilityRole="button"
                  accessibilityLabel="Select Optional Tenant"
                >
                  <Text
                    style={[
                      styles.selectorText,
                      !selectedTenant ? styles.placeholderText : null,
                    ]}
                  >
                    {selectedTenant
                      ? `${selectedTenant.fullName} (${selectedTenant.mobile})`
                      : 'Optional: link to tenant'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={COLORS.secondaryText} />
                </TouchableOpacity>
              </View>

              <MaintenanceCategoryPicker
                label="Maintenance Category"
                required
                selectedCategory={category}
                onSelect={(c) => {
                  setCategory(c);
                  if (errors.category) setErrors((p) => ({ ...p, category: undefined }));
                }}
                error={errors.category}
              />

              <FilterChipRow
                label="Priority"
                required
                options={MAINTENANCE_PRIORITIES}
                selectedValue={priority}
                onSelect={setPriority}
                error={errors.priority}
              />

              <CustomInput
                label="Description"
                required
                value={description}
                onChangeText={(t) => {
                  setDescription(t);
                  if (errors.description)
                    setErrors((p) => ({ ...p, description: undefined }));
                }}
                placeholder="Describe the repair issue clearly"
                multiline
                numberOfLines={3}
                error={errors.description}
              />

              <View style={styles.rowFields}>
                <CustomInput
                  label="Request Date"
                  required
                  value={requestDate}
                  onChangeText={(t) => {
                    setRequestDate(t);
                    if (errors.requestDate)
                      setErrors((p) => ({ ...p, requestDate: undefined }));
                  }}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  error={errors.requestDate}
                  style={styles.halfField}
                />
                <CustomInput
                  label="Expected Completion"
                  value={expectedCompletionDate}
                  onChangeText={(t) => {
                    setExpectedCompletionDate(t);
                    if (errors.expectedCompletionDate)
                      setErrors((p) => ({ ...p, expectedCompletionDate: undefined }));
                  }}
                  placeholder="YYYY-MM-DD"
                  maxLength={10}
                  error={errors.expectedCompletionDate}
                  style={styles.halfField}
                />
              </View>

              {/* Technician / Service Provider */}
              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.fieldLabel}>Assigned Technician (Optional)</Text>
                  <TouchableOpacity
                    onPress={() => {
                      setTechCategory(category);
                      setTechError('');
                      setQuickTechModal(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Quick Add Service Provider"
                  >
                    <Text style={styles.inlineLink}>+ Add New Provider</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={styles.selector}
                  onPress={() => setPickerModal('technician')}
                  accessibilityRole="button"
                  accessibilityLabel="Select Technician"
                >
                  <Text
                    style={[
                      styles.selectorText,
                      !selectedProvider ? styles.placeholderText : null,
                    ]}
                  >
                    {selectedProvider
                      ? `${selectedProvider.name} • ${selectedProvider.serviceCategory}`
                      : 'Optional: assign technician'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={COLORS.secondaryText} />
                </TouchableOpacity>
              </View>

              <CustomInput
                label="Estimated Cost (INR)"
                value={estimatedCost}
                onChangeText={(t) => {
                  setEstimatedCost(t);
                  if (errors.estimatedCost)
                    setErrors((p) => ({ ...p, estimatedCost: undefined }));
                }}
                placeholder="e.g., 1200"
                keyboardType="numeric"
                error={errors.estimatedCost}
              />

              <CustomInput
                label="Notes"
                value={notes}
                onChangeText={setNotes}
                placeholder="Access timing, landlord instructions, or remarks"
                multiline
                numberOfLines={2}
              />

              {!isEditing ? (
                <View style={styles.photoAttachBox}>
                  <Text style={styles.fieldLabel}>Attach Repair Photos (Optional)</Text>
                  <View style={styles.photoBtnRow}>
                    <CustomButton
                      title="Before Photo"
                      variant="outlined"
                      size="sm"
                      leftIcon={
                        <Ionicons name="images-outline" size={16} color={COLORS.primaryNavy} />
                      }
                      onPress={() => handleAttachPhoto('library', 'before')}
                      style={styles.photoActionBtn}
                    />
                    <CustomButton
                      title="Take Photo"
                      variant="outlined"
                      size="sm"
                      leftIcon={
                        <Ionicons name="camera-outline" size={16} color={COLORS.primaryNavy} />
                      }
                      onPress={() => handleAttachPhoto('camera', 'before')}
                      style={styles.photoActionBtn}
                    />
                  </View>

                  {pendingAttachments.length > 0 ? (
                    <View style={styles.thumbRow}>
                      {pendingAttachments.map((att) => (
                        <View key={att.tempId} style={styles.thumbCard}>
                          <Image
                            source={{ uri: att.fileUri }}
                            style={styles.thumbImage}
                          />
                          <StatusBadge status="Pending" label={att.photoType} size="sm" />
                          <TouchableOpacity
                            style={styles.removeThumbBtn}
                            onPress={() =>
                              setPendingAttachments((prev) =>
                                prev.filter((item) => item.tempId !== att.tempId)
                              )
                            }
                            accessibilityRole="button"
                            accessibilityLabel="Remove attached photo"
                          >
                            <Ionicons name="trash-outline" size={15} color={COLORS.error} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                <CustomButton
                  title="Cancel"
                  variant="outlined"
                  disabled={saving}
                  onPress={handleBack}
                  style={styles.actionButton}
                />
                <CustomButton
                  title={isEditing ? 'Save Changes' : 'Create Request'}
                  variant="primary"
                  loading={saving}
                  disabled={saving}
                  onPress={handleSave}
                  style={styles.actionButton}
                />
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Shared Picker Modal */}
      <Modal
        visible={Boolean(pickerModal)}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPickerModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {pickerModal === 'property'
                  ? 'Select Property'
                  : pickerModal === 'flat'
                  ? 'Select Flat'
                  : pickerModal === 'tenant'
                  ? 'Select Tenant'
                  : 'Select Technician'}
              </Text>
              <TouchableOpacity onPress={() => setPickerModal(null)}>
                <Ionicons name="close" size={22} color={COLORS.primaryText} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {pickerModal === 'property'
                ? properties.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={styles.modalItem}
                      onPress={() => handleSelectProperty(p)}
                    >
                      <Text style={styles.modalItemTitle}>{p.name}</Text>
                      <Text style={styles.modalItemSub}>{p.address}</Text>
                    </TouchableOpacity>
                  ))
                : null}

              {pickerModal === 'flat' ? (
                <>
                  <TouchableOpacity
                    style={styles.modalItem}
                    onPress={() => handleSelectFlat(null)}
                  >
                    <Text style={styles.modalItemTitle}>
                      Common Area / Building Level
                    </Text>
                    <Text style={styles.modalItemSub}>Not specific to a single flat</Text>
                  </TouchableOpacity>
                  {flats.map((f) => (
                    <TouchableOpacity
                      key={f.id}
                      style={styles.modalItem}
                      onPress={() => handleSelectFlat(f)}
                    >
                      <Text style={styles.modalItemTitle}>Flat {f.flatNumber}</Text>
                      <Text style={styles.modalItemSub}>
                        {f.tenantName ? `Tenant: ${f.tenantName}` : 'Vacant unit'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>
              ) : null}

              {pickerModal === 'tenant' ? (
                <>
                  <TouchableOpacity
                    style={styles.modalItem}
                    onPress={() => {
                      setTenantId('');
                      setPickerModal(null);
                    }}
                  >
                    <Text style={styles.modalItemTitle}>No Specific Tenant</Text>
                    <Text style={styles.modalItemSub}>Clear tenant link</Text>
                  </TouchableOpacity>
                  {tenants.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      style={styles.modalItem}
                      onPress={() => {
                        setTenantId(t.id);
                        setPickerModal(null);
                      }}
                    >
                      <Text style={styles.modalItemTitle}>{t.fullName}</Text>
                      <Text style={styles.modalItemSub}>
                        {t.mobile}
                        {t.propertyName ? ` • ${t.propertyName}` : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>
              ) : null}

              {pickerModal === 'technician' ? (
                <>
                  <TouchableOpacity
                    style={styles.modalItem}
                    onPress={() => {
                      setAssignedTechnicianId('');
                      setPickerModal(null);
                    }}
                  >
                    <Text style={styles.modalItemTitle}>Unassigned</Text>
                    <Text style={styles.modalItemSub}>Clear technician assignment</Text>
                  </TouchableOpacity>
                  {providers.map((sp) => (
                    <TouchableOpacity
                      key={sp.id}
                      style={styles.modalItem}
                      onPress={() => {
                        setAssignedTechnicianId(sp.id);
                        setPickerModal(null);
                      }}
                    >
                      <Text style={styles.modalItemTitle}>{sp.name}</Text>
                      <Text style={styles.modalItemSub}>
                        {sp.serviceCategory} • {sp.phone}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>
              ) : null}
            </ScrollView>

            <CustomButton
              title="Close"
              variant="outlined"
              onPress={() => setPickerModal(null)}
              fullWidth
            />
          </View>
        </View>
      </Modal>

      {/* Quick Add Technician Modal */}
      <Modal
        visible={quickTechModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => !savingTech && setQuickTechModal(false)}
      >
        <View style={styles.centerModalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.modalTitle}>New Service Provider</Text>
            {techError ? <Text style={styles.fieldError}>{techError}</Text> : null}
            <CustomInput
              label="Technician Name"
              required
              value={techName}
              onChangeText={setTechName}
              placeholder="e.g., Ramesh Kumar"
            />
            <CustomInput
              label="Phone Number"
              required
              value={techPhone}
              onChangeText={setTechPhone}
              placeholder="10-digit mobile"
              keyboardType="phone-pad"
            />
            <MaintenanceCategoryPicker
              label="Service Category"
              required
              selectedCategory={techCategory}
              onSelect={setTechCategory}
            />
            <View style={styles.actionsRow}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                disabled={savingTech}
                onPress={() => setQuickTechModal(false)}
                style={styles.actionButton}
              />
              <CustomButton
                title="Save"
                variant="primary"
                loading={savingTech}
                disabled={savingTech}
                onPress={handleCreateQuickTechnician}
                style={styles.actionButton}
              />
            </View>
          </View>
        </View>
      </Modal>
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
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  warnText: {
    ...TYPOGRAPHY.caption,
    color: '#92400E',
    flex: 1,
  },
  fieldGroup: {
    marginBottom: SPACING.LG,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  requiredMark: {
    color: COLORS.error,
  },
  inlineLink: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
    marginBottom: SPACING.XS,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.MD,
  },
  selectorDisabled: {
    backgroundColor: COLORS.surfaceAlt,
  },
  selectorError: {
    borderColor: COLORS.error,
  },
  selectorText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    flex: 1,
    paddingRight: SPACING.SM,
  },
  placeholderText: {
    color: COLORS.mutedText,
  },
  fieldError: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
  },
  rowFields: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfField: {
    flex: 1,
  },
  photoAttachBox: {
    marginBottom: SPACING.LG,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginTop: SPACING.XS,
  },
  photoActionBtn: {
    flex: 1,
  },
  thumbRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginTop: SPACING.MD,
  },
  thumbCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    padding: SPACING.XS,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
  },
  thumbImage: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.small,
  },
  removeThumbBtn: {
    padding: SPACING.XS,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginTop: SPACING.SM,
  },
  actionButton: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.container,
    borderTopRightRadius: RADIUS.container,
    maxHeight: '80%',
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
  },
  modalItem: {
    paddingVertical: SPACING.MD,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  modalItemTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  modalItemSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  centerModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  dialogCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
});
