import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmptyState, FlatForm, Header, LoadingIndicator } from '../components';
import { getFlatById, getPropertyById, updateFlat } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES, SPACING } from '../styles/theme';

/**
 * Edit flat screen fetching live unit details from SQLite and persisting changes.
 */
export default function EditFlatScreen({
  navigation,
  route,
  flat: propFlat,
  property: propProperty,
}) {
  const incomingFlat = propFlat || route?.params?.flat || null;
  const flatId = route?.params?.flatId || incomingFlat?.id || '';
  const initialProperty = propProperty || route?.params?.property || null;

  const [flatRecord, setFlatRecord] = useState(incomingFlat);
  const [propertyRecord, setPropertyRecord] = useState(initialProperty);
  const [loading, setLoading] = useState(Boolean(flatId));
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const loadFlatDetails = useCallback(async () => {
    if (!flatId) {
      setLoading(false);
      if (!incomingFlat) {
        setLoadError('Flat ID is missing.');
      }
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      const savedFlat = await getFlatById(flatId);
      if (!savedFlat) {
        setFlatRecord(null);
        setLoadError('Flat record could not be found in local database.');
        return;
      }
      setFlatRecord(savedFlat);

      const propId = savedFlat.propertyId || initialProperty?.id;
      if (propId) {
        const savedProp = await getPropertyById(propId);
        if (savedProp) {
          setPropertyRecord(savedProp);
        }
      }
    } catch (error) {
      setLoadError(error?.message || 'Failed to load flat details from database.');
    } finally {
      setLoading(false);
    }
  }, [flatId, incomingFlat, initialProperty?.id]);

  useEffect(() => {
    loadFlatDetails();
  }, [loadFlatDetails]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSaveChanges = async (values) => {
    if (saving || !flatRecord?.id) return;
    setSaving(true);
    setSubmitError('');

    try {
      const updated = await updateFlat(flatRecord.id, {
        ...values,
        propertyId: flatRecord.propertyId || propertyRecord?.id,
      });

      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];
      const successMessage = `Flat "${updated.flatNumber}" updated successfully.`;

      if (
        prevRoute?.name === STACK_ROUTES.FLAT_MANAGEMENT &&
        typeof navigation?.navigate === 'function'
      ) {
        navigation.navigate({
          name: STACK_ROUTES.FLAT_MANAGEMENT,
          params: {
            propertyId: updated.propertyId,
            property: propertyRecord || { id: updated.propertyId, name: updated.propertyName },
            successMessage,
          },
          merge: true,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(error?.message || 'Unable to update flat in SQLite database.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Edit Flat"
        subtitle={
          flatRecord?.flatNumber
            ? `Flat ${flatRecord.flatNumber}`
            : 'Update Flat Unit Details'
        }
        showBack
        onBackPress={handleBack}
      />

      {loading ? (
        <LoadingIndicator
          fullScreen
          message="Loading flat details..."
        />
      ) : loadError || !flatRecord ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="alert-circle-outline"
            title="Unable to Load Flat"
            description={loadError || 'This flat record is unavailable.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      ) : (
        <FlatForm
          key={flatRecord.updatedAt || flatRecord.id}
          property={
            propertyRecord || {
              id: flatRecord.propertyId,
              name: flatRecord.propertyName || 'Selected Property',
            }
          }
          initialValues={flatRecord}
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
