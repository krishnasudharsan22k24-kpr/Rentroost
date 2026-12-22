import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmptyState, Header, LoadingIndicator, PropertyForm } from '../components';
import { getPropertyById, updateProperty } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES, SPACING } from '../styles/theme';

/**
 * Property editing screen fetching live property data from SQLite and persisting updates.
 */
export default function EditPropertyScreen({ navigation, route, property: propItem }) {
  const incomingProperty = propItem || route?.params?.property || null;
  const propertyId = route?.params?.propertyId || incomingProperty?.id || '';

  const [propertyRecord, setPropertyRecord] = useState(incomingProperty);
  const [loading, setLoading] = useState(Boolean(propertyId));
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const loadProperty = useCallback(async () => {
    if (!propertyId) {
      setLoading(false);
      if (!incomingProperty) {
        setLoadError('Property ID is missing.');
      }
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      const saved = await getPropertyById(propertyId);
      if (!saved) {
        setPropertyRecord(null);
        setLoadError('Property record was not found in SQLite storage.');
        return;
      }
      setPropertyRecord(saved);
    } catch (error) {
      setLoadError(
        error?.message || 'Unable to load property details from database.'
      );
    } finally {
      setLoading(false);
    }
  }, [propertyId, incomingProperty]);

  useEffect(() => {
    loadProperty();
  }, [loadProperty]);

  const handleBack = () => {
    if (saving) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSaveChanges = async (values) => {
    if (saving || !propertyRecord?.id) return;
    setSaving(true);
    setSubmitError('');

    try {
      const updated = await updateProperty(propertyRecord.id, values);
      const successMessage = `Property "${updated.name}" updated successfully.`;

      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];

      if (
        prevRoute?.name === STACK_ROUTES.PROPERTY_DETAILS &&
        typeof navigation?.navigate === 'function'
      ) {
        navigation.navigate({
          name: STACK_ROUTES.PROPERTY_DETAILS,
          params: {
            propertyId: updated.id,
            property: updated,
            successMessage,
          },
          merge: true,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to save property updates in SQLite database.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Edit Property"
        subtitle={propertyRecord?.name || 'Update Property Details'}
        showBack
        onBackPress={handleBack}
      />

      {loading ? (
        <LoadingIndicator
          fullScreen
          message="Loading property record..."
        />
      ) : loadError || !propertyRecord ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="alert-circle-outline"
            title="Unable to Load Property"
            description={loadError || 'This property is no longer available.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      ) : (
        <PropertyForm
          key={propertyRecord.updatedAt || propertyRecord.id}
          initialValues={propertyRecord}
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
