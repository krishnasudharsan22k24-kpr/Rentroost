import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmptyState, Header, LoadingIndicator, TenantForm } from '../components';
import {
  getTenantById,
  markTenantVacated,
  updateTenantAndAssignment,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES, SPACING } from '../styles/theme';
import { deleteStoredPhoto } from '../utils/maintenancePhotoStorage';
import { formatLocalDateISO } from '../utils/rentStatus';

/**
 * SQLite-backed tenant edit screen supporting full profile, photo, emergency contact,
 * lifecycle updates, and safe vacating while preserving flat assignment & financial history.
 */
export default function EditTenantScreen({ navigation, route, tenant: propTenant }) {
  const incomingTenant = propTenant || route?.params?.tenant || null;
  const tenantId = route?.params?.tenantId || incomingTenant?.id || '';

  const [tenantRecord, setTenantRecord] = useState(incomingTenant);
  const [loading, setLoading] = useState(Boolean(tenantId) && !incomingTenant);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const loadTenant = useCallback(async () => {
    if (!tenantId) {
      setLoading(false);
      if (!incomingTenant) {
        setLoadError('Tenant ID is missing.');
      }
      return;
    }

    if (!incomingTenant) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const saved = await getTenantById(tenantId);
      if (!saved) {
        if (!incomingTenant) {
          setTenantRecord(null);
          setLoadError('Tenant profile was not found in SQLite storage.');
        }
        return;
      }
      setTenantRecord(saved);
    } catch (error) {
      if (!incomingTenant) {
        setLoadError(
          error?.message || 'Unable to load tenant details from database.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [tenantId, incomingTenant]);

  useEffect(() => {
    loadTenant();
  }, [loadTenant]);

  const handleBack = () => {
    if (saving) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSaveChanges = async (values) => {
    if (saving || !tenantRecord?.id) return;
    setSaving(true);
    setSubmitError('');

    const prevPhotoUri = tenantRecord.profilePhotoUri || '';
    const vacatingFromActive =
      values.status === 'Vacated' && Boolean(tenantRecord.hasActiveAssignment);

    try {
      const updates = {
        fullName: values.fullName,
        mobile: values.mobile,
        email: values.email,
        permanentAddress: values.permanentAddress,
        profilePhotoUri: values.profilePhotoUri,
        notes: values.notes,
        emergencyContact: values.emergencyContact,
        emergencyContactName: values.emergencyContactName,
        emergencyContactRelationship: values.emergencyContactRelationship,
        emergencyContactPhone: values.emergencyContactPhone,
        emergencyContactAltPhone: values.emergencyContactAltPhone,
        noticeDate: values.noticeDate,
        expectedMoveOutDate: values.expectedMoveOutDate,
        moveOutDate: values.moveOutDate,
        status: vacatingFromActive ? tenantRecord.status : values.status,
      };

      if (tenantRecord.hasActiveAssignment) {
        updates.joiningDate = values.joiningDate;
        updates.monthlyRent = values.monthlyRent;
        updates.securityDeposit = values.securityDeposit;
      }

      let updated = await updateTenantAndAssignment(tenantRecord.id, updates);

      if (vacatingFromActive) {
        updated = await markTenantVacated(tenantRecord.id, {
          moveOutDate: values.moveOutDate || formatLocalDateISO(new Date()),
        });
      }

      if (prevPhotoUri && prevPhotoUri !== values.profilePhotoUri) {
        await deleteStoredPhoto(prevPhotoUri).catch(() => {});
      }

      const successMessage = vacatingFromActive
        ? `Tenant "${updated.fullName}" updated and marked as Vacated.`
        : `Tenant "${updated.fullName}" updated successfully.`;

      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];

      if (
        prevRoute?.name === STACK_ROUTES.TENANT_DETAILS &&
        typeof navigation?.navigate === 'function'
      ) {
        navigation.navigate({
          name: STACK_ROUTES.TENANT_DETAILS,
          params: {
            tenantId: updated.id,
            tenant: updated,
            successMessage,
          },
          merge: true,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to save tenant changes in SQLite database.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Edit Tenant"
        subtitle={tenantRecord?.fullName || 'Update Tenant Profile'}
        showBack
        onBackPress={handleBack}
      />

      {loading ? (
        <LoadingIndicator fullScreen message="Loading tenant profile..." />
      ) : loadError || !tenantRecord ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="person-outline"
            title="Unable to Load Tenant"
            description={loadError || 'This tenant profile is unavailable.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      ) : (
        <TenantForm
          key={tenantRecord.updatedAt || tenantRecord.id}
          initialValues={tenantRecord}
          isEditMode
          submitLabel="Save Changes"
          loading={saving}
          submitError={submitError}
          onSubmit={handleSaveChanges}
          onCancel={handleBack}
        />
      )}
    </View>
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
});
