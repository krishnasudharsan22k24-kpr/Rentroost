import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Header, TenantForm } from '../components';
import { registerTenantWithAssignment } from '../database';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES } from '../styles/theme';

/**
 * SQLite-backed tenant registration screen that transactionally saves personal details,
 * creates an active flat assignment, and marks the assigned flat occupied.
 */
export default function AddTenantScreen({ navigation, route }) {
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const availableProperties = route?.params?.properties;
  const availableFlats = route?.params?.flats;
  const selectedPropertyParam = route?.params?.selectedProperty || null;
  const selectedFlatParam = route?.params?.selectedFlat || null;

  const handleBack = () => {
    if (saving) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSubmit = async (values) => {
    if (saving) return;
    setSaving(true);
    setSubmitError('');

    try {
      const savedTenant = await registerTenantWithAssignment(values);
      if (!savedTenant?.id) {
        throw new Error('Tenant registration could not be confirmed after save.');
      }

      const successMessage = `Tenant "${savedTenant.fullName}" registered and assigned to Flat ${savedTenant.flatNumber}.`;
      if (navigation && typeof navigation.navigate === 'function') {
        navigation.navigate(STACK_ROUTES.MAIN_TABS, {
          screen: TAB_ROUTES.TENANTS,
          params: { successMessage },
        });
      } else {
        navigation?.goBack?.();
      }
    } catch (error) {
      setSubmitError(
        error?.message ||
          'Unable to register tenant and assign flat in SQLite database.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Add Tenant"
        subtitle="New Tenant Registration"
        showBack
        onBackPress={handleBack}
      />

      <TenantForm
        selectedPropertyParam={selectedPropertyParam}
        selectedFlatParam={selectedFlatParam}
        submitLabel="Save Tenant"
        loading={saving}
        submitError={submitError}
        onSelectProperty={(selectedPropertyId) =>
          navigation?.navigate(STACK_ROUTES.PROPERTY_SELECTION, {
            returnRoute: STACK_ROUTES.ADD_TENANT,
            selectedPropertyId,
            ...(Array.isArray(availableProperties)
              ? { properties: availableProperties }
              : {}),
          })
        }
        onSelectFlat={(property) =>
          navigation?.navigate(STACK_ROUTES.FLAT_SELECTION, {
            returnRoute: STACK_ROUTES.ADD_TENANT,
            propertyId: property?.id || '',
            property,
            ...(Array.isArray(availableFlats) ? { flats: availableFlats } : {}),
          })
        }
        onSubmit={handleSubmit}
        onCancel={handleBack}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
});
