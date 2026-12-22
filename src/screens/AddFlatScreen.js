import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmptyState, FlatForm, Header, LoadingIndicator } from '../components';
import { createFlat, getPropertyById } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES, SPACING } from '../styles/theme';

/**
 * Form screen saving a new vacant flat linked to a SQLite property record
 * while enforcing duplicate flat checks and configured building capacity.
 */
export default function AddFlatScreen({ navigation, route, property: propItem }) {
  const initialProperty = propItem || route?.params?.property || null;
  const propertyId = route?.params?.propertyId || initialProperty?.id || '';

  const [propertyRecord, setPropertyRecord] = useState(initialProperty);
  const [loadingProperty, setLoadingProperty] = useState(Boolean(propertyId));
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const loadProperty = useCallback(async () => {
    if (!propertyId) {
      setLoadingProperty(false);
      if (!initialProperty) {
        setLoadError('Select a property before adding a flat.');
      }
      return;
    }

    setLoadingProperty(true);
    setLoadError('');
    try {
      const saved = await getPropertyById(propertyId);
      if (!saved) {
        setPropertyRecord(null);
        setLoadError('Associated property was not found in SQLite storage.');
        return;
      }
      setPropertyRecord(saved);
    } catch (error) {
      setLoadError(
        error?.message || 'Unable to verify property capacity in database.'
      );
    } finally {
      setLoadingProperty(false);
    }
  }, [propertyId, initialProperty]);

  useEffect(() => {
    loadProperty();
  }, [loadProperty]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadProperty();
    });
    return unsubscribe;
  }, [navigation, loadProperty]);

  const handleBack = () => {
    if (saving) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSaveFlat = async (values) => {
    if (saving || !propertyRecord?.id) return;
    setSaving(true);
    setSubmitError('');

    try {
      const savedFlat = await createFlat({
        ...values,
        propertyId: propertyRecord.id,
      });

      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];
      const successMessage = `Flat "${savedFlat.flatNumber}" saved successfully.`;

      if (
        prevRoute?.name === STACK_ROUTES.FLAT_MANAGEMENT &&
        typeof navigation?.navigate === 'function'
      ) {
        navigation.navigate({
          name: STACK_ROUTES.FLAT_MANAGEMENT,
          params: {
            propertyId: propertyRecord.id,
            property: propertyRecord,
            successMessage,
          },
          merge: true,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(error?.message || 'Unable to save flat in SQLite database.');
    } finally {
      setSaving(false);
    }
  };

  const registeredCount = Number(propertyRecord?.addedFlatsCount || 0);
  const maxCapacity = Number(propertyRecord?.totalFlats ?? 0);
  const isCapacityFull =
    Boolean(propertyRecord?.id) &&
    propertyRecord?.totalFlats !== undefined &&
    registeredCount >= maxCapacity;

  return (
    <View style={styles.screen}>
      <Header
        title="Add Flat"
        subtitle={
          propertyRecord?.name ? `For ${propertyRecord.name}` : 'New Flat Unit'
        }
        showBack
        onBackPress={handleBack}
      />

      {loadingProperty ? (
        <LoadingIndicator fullScreen message="Checking property flat capacity..." />
      ) : loadError || !propertyRecord ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="business-outline"
            title="Property Required"
            description={loadError || 'Unable to load the selected property.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      ) : isCapacityFull ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="layers-outline"
            title="Flat Capacity Reached"
            description={`"${propertyRecord.name}" currently has ${registeredCount} of ${maxCapacity} flats registered. Increase Total Flats on the property to add another unit.`}
            actionLabel="Edit Property Capacity"
            onActionPress={() =>
              navigation?.navigate(STACK_ROUTES.EDIT_PROPERTY, {
                propertyId: propertyRecord.id,
                property: propertyRecord,
              })
            }
          />
        </View>
      ) : (
        <FlatForm
          property={propertyRecord}
          submitLabel="Save Flat"
          loading={saving}
          submitError={submitError}
          capacitySummary={
            maxCapacity > 0
              ? `${registeredCount} of ${maxCapacity} flats added`
              : ''
          }
          onSubmit={handleSaveFlat}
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
