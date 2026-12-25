import { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ConfirmationDialog,
  CustomButton,
  CustomInput,
  EmptyState,
  Header,
  LoadingIndicator,
  MaintenanceCategoryPicker,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  createServiceProvider,
  deleteServiceProviderSafely,
  getAllServiceProviders,
  updateServiceProvider,
} from '../database';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatLocalDateISO } from '../utils/rentStatus';

/**
 * Manages technicians and service providers stored locally in SQLite
 * (record management only — no external vendor integrations).
 */
export default function ServiceProvidersScreen({ navigation }) {
  const [providers, setProviders] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const [formVisible, setFormVisible] = useState(false);
  const [editingProvider, setEditingProvider] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceCategory, setServiceCategory] = useState('Plumbing');
  const [assignedDate, setAssignedDate] = useState(formatLocalDateISO(new Date()));
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [providerToRemove, setProviderToRemove] = useState(null);

  const loadProviders = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage('');
      try {
        const list = await getAllServiceProviders({
          category: categoryFilter,
          query: searchQuery,
        });
        setProviders(Array.isArray(list) ? list : []);
      } catch (error) {
        setErrorMessage(
          error?.message || 'Unable to load service providers from SQLite.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [categoryFilter, searchQuery]
  );

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const openAddModal = () => {
    setEditingProvider(null);
    setName('');
    setPhone('');
    setServiceCategory(categoryFilter !== 'All' ? categoryFilter : 'Plumbing');
    setAssignedDate(formatLocalDateISO(new Date()));
    setNotes('');
    setFormError('');
    setFormVisible(true);
  };

  const openEditModal = (sp) => {
    setEditingProvider(sp);
    setName(sp.name || '');
    setPhone(sp.phone || '');
    setServiceCategory(sp.serviceCategory || 'Plumbing');
    setAssignedDate(sp.assignedDate || formatLocalDateISO(new Date()));
    setNotes(sp.notes || '');
    setFormError('');
    setFormVisible(true);
  };

  const handleSave = async () => {
    if (saving) return;
    setFormError('');
    setSaving(true);
    try {
      if (editingProvider?.id) {
        await updateServiceProvider(editingProvider.id, {
          name,
          phone,
          serviceCategory,
          assignedDate,
          notes,
        });
        setFeedbackMessage(`Updated "${name.trim()}".`);
      } else {
        await createServiceProvider({
          name,
          phone,
          serviceCategory,
          assignedDate,
          notes,
        });
        setFeedbackMessage(`Added service provider "${name.trim()}".`);
      }
      setFormVisible(false);
      await loadProviders({ isRefresh: true });
    } catch (error) {
      setFormError(error?.message || 'Unable to save technician record.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!providerToRemove?.id || saving) return;
    setSaving(true);
    try {
      const res = await deleteServiceProviderSafely(providerToRemove.id);
      setProviderToRemove(null);
      setFeedbackMessage(
        res.deactivated
          ? `"${providerToRemove.name}" was marked Inactive to preserve linked maintenance records.`
          : `Removed "${providerToRemove.name}".`
      );
      await loadProviders({ isRefresh: true });
    } catch (error) {
      setProviderToRemove(null);
      setErrorMessage(error?.message || 'Unable to update technician record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Service Providers"
        subtitle="Technicians & Repair Contacts"
        showBack
        onBackPress={handleBack}
        rightAction={
          <CustomButton
            title="+ Add"
            variant="primary"
            size="sm"
            onPress={openAddModal}
          />
        }
      />

      {loading ? (
        <LoadingIndicator message="Loading technicians..." fullScreen />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadProviders({ isRefresh: true })}
              colors={[COLORS.primaryNavy]}
              tintColor={COLORS.primaryNavy}
            />
          }
        >
          {feedbackMessage ? (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>{feedbackMessage}</Text>
            </View>
          ) : null}

          {errorMessage ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search technician name, phone, or specialty..."
            style={styles.searchSpacing}
          />

          <MaintenanceCategoryPicker
            label="Filter by Service Category"
            includeAllOption
            selectedCategory={categoryFilter}
            onSelect={setCategoryFilter}
          />

          <SectionHeader
            title="Saved Technicians"
            subtitle={`${providers.length} registered`}
          />

          {providers.length > 0 ? (
            providers.map((sp) => (
              <View key={sp.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.cardCopy}>
                    <Text style={styles.categoryText}>{sp.serviceCategory}</Text>
                    <Text style={styles.nameText}>{sp.name}</Text>
                    <Text style={styles.phoneText}>{sp.phone}</Text>
                  </View>
                  <StatusBadge status={sp.status || 'Active'} size="sm" />
                </View>

                {sp.notes ? <Text style={styles.notesText}>{sp.notes}</Text> : null}

                <View style={styles.cardFooter}>
                  <Text style={styles.jobsText}>
                    {sp.assignedRequestsCount} assigned job
                    {sp.assignedRequestsCount === 1 ? '' : 's'}
                  </Text>
                  <View style={styles.rowActions}>
                    <TouchableOpacity
                      onPress={() => openEditModal(sp)}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${sp.name}`}
                    >
                      <Ionicons name="create-outline" size={18} color={COLORS.primaryNavy} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setProviderToRemove(sp)}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${sp.name}`}
                    >
                      <Ionicons name="trash-outline" size={18} color={COLORS.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))
          ) : (
            <EmptyState
              iconName="people-outline"
              title="No Technicians Stored"
              description="Save trusted plumbers, electricians, and repair vendors locally to assign them quickly to maintenance requests."
              actionLabel="Add Service Provider"
              onActionPress={openAddModal}
            />
          )}
        </ScrollView>
      )}

      {/* Add / Edit Technician Modal */}
      <Modal
        visible={formVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => !saving && setFormVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {editingProvider ? 'Edit Service Provider' : 'Add Service Provider'}
            </Text>
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}

            <ScrollView showsVerticalScrollIndicator={false}>
              <CustomInput
                label="Technician Name"
                required
                value={name}
                onChangeText={setName}
                placeholder="e.g., Ramesh Plumber"
              />
              <CustomInput
                label="Phone Number"
                required
                value={phone}
                onChangeText={setPhone}
                placeholder="10-digit Indian mobile"
                keyboardType="phone-pad"
              />
              <MaintenanceCategoryPicker
                label="Service Category"
                required
                selectedCategory={serviceCategory}
                onSelect={setServiceCategory}
              />
              <CustomInput
                label="Assigned / Registered Date"
                value={assignedDate}
                onChangeText={setAssignedDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
              />
              <CustomInput
                label="Notes"
                value={notes}
                onChangeText={setNotes}
                placeholder="Rates, working hours, or specialties"
                multiline
                numberOfLines={2}
              />
            </ScrollView>

            <View style={styles.modalActions}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                disabled={saving}
                onPress={() => setFormVisible(false)}
                style={styles.halfBtn}
              />
              <CustomButton
                title={editingProvider ? 'Save Changes' : 'Save Provider'}
                variant="primary"
                loading={saving}
                onPress={handleSave}
                style={styles.halfBtn}
              />
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
        visible={Boolean(providerToRemove)}
        title="Remove Service Provider?"
        description={
          providerToRemove?.assignedRequestsCount > 0
            ? `"${providerToRemove.name}" is linked to existing maintenance requests, so they will be marked Inactive to preserve history.`
            : `Delete "${providerToRemove?.name}" permanently?`
        }
        cancelText="Keep"
        confirmText="Proceed"
        confirmVariant="danger"
        loading={saving}
        onCancel={() => setProviderToRemove(null)}
        onConfirm={handleConfirmRemove}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  searchSpacing: {
    marginBottom: SPACING.MD,
  },
  successBanner: {
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: COLORS.success,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.SM,
  },
  cardCopy: {
    flex: 1,
  },
  categoryText: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  nameText: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  phoneText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  notesText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    marginTop: SPACING.SM,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    marginTop: SPACING.MD,
    paddingTop: SPACING.SM,
  },
  jobsText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  rowActions: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.small,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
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
    maxHeight: '85%',
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    marginBottom: SPACING.MD,
  },
  formError: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginBottom: SPACING.SM,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginTop: SPACING.SM,
  },
  halfBtn: {
    flex: 1,
  },
});
