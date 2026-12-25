import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AgreementForm, Header, LoadingIndicator } from '../components';
import {
  createAgreement,
  generateNextAgreementNumber,
  getAllTenants,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES } from '../styles/theme';

/**
 * SQLite-backed rental agreement registration screen loading active assigned tenants
 * and saving lease contracts + persistent PDF attachments cleanly.
 */
export default function AddAgreementScreen({ navigation, route }) {
  const prefill = route?.params?.agreement || {};
  const requestedTenantId =
    route?.params?.tenantId || route?.params?.tenant?.id || prefill?.tenantId || '';

  const [activeTenants, setActiveTenants] = useState([]);
  const [suggestedNumber, setSuggestedNumber] = useState(
    prefill.agreementNumber || ''
  );
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadKey, setLoadKey] = useState('init');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const loadFormPrerequisites = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [tenants, nextNumber] = await Promise.all([
        getAllTenants({ status: 'Active' }),
        prefill.agreementNumber
          ? Promise.resolve(prefill.agreementNumber)
          : generateNextAgreementNumber(),
      ]);

      const assignedActive = tenants.filter((t) => t.hasActiveAssignment);
      setActiveTenants(assignedActive);
      setSuggestedNumber(nextNumber);
      setLoadKey(`${nextNumber}_${assignedActive.length}`);
    } catch {
      // Allow manual/retry even if prerequisite fetch encounters an issue
      setActiveTenants([]);
    } finally {
      setLoadingInit(false);
    }
  }, [prefill.agreementNumber]);

  useEffect(() => {
    loadFormPrerequisites();
  }, [loadFormPrerequisites]);

  const handleBack = () => {
    if (saving) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSave = async (values) => {
    if (saving) return;
    setSaving(true);
    setSubmitError('');

    try {
      const saved = await createAgreement(values);
      const successMessage = `Agreement "${saved.agreementNumber}" created for ${saved.tenantName}.`;

      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];

      if (
        prevRoute?.name === STACK_ROUTES.AGREEMENTS &&
        typeof navigation?.navigate === 'function'
      ) {
        navigation.navigate({
          name: STACK_ROUTES.AGREEMENTS,
          params: { successMessage },
          merge: true,
        });
      } else {
        navigation?.goBack?.();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to save rental agreement in SQLite database.'
      );
    } finally {
      setSaving(false);
    }
  };

  const preselectedTenant = requestedTenantId
    ? activeTenants.find((t) => t.id === requestedTenantId) || null
    : null;

  const initialFormValues = {
    agreementNumber: suggestedNumber,
    ...(preselectedTenant
      ? {
          tenantId: preselectedTenant.id,
          tenantAssignmentId: preselectedTenant.activeAssignmentId,
          tenantName: preselectedTenant.fullName,
          propertyId: preselectedTenant.propertyId,
          propertyName: preselectedTenant.propertyName,
          flatId: preselectedTenant.flatId,
          flatNumber: preselectedTenant.flatNumber,
          startDate:
            preselectedTenant.joiningDate || new Date().toISOString().slice(0, 10),
          monthlyRent: preselectedTenant.monthlyRent,
          securityDeposit: preselectedTenant.securityDeposit,
        }
      : {}),
    ...prefill,
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Add Agreement"
        subtitle="Lease Contract & PDF Attachment"
        showBack
        onBackPress={handleBack}
      />

      {loadingInit ? (
        <LoadingIndicator fullScreen message="Loading active tenant assignments..." />
      ) : (
        <AgreementForm
          key={loadKey}
          activeTenants={activeTenants}
          initialValues={initialFormValues}
          submitLabel="Save Agreement"
          loading={saving}
          submitError={submitError}
          showDepositToggle
          onNavigateAddTenant={() => navigation?.navigate(STACK_ROUTES.ADD_TENANT)}
          onSubmit={handleSave}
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
});
