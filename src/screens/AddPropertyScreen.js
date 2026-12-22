import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Header, PropertyForm } from '../components';
import { createProperty } from '../database';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES } from '../styles/theme';

/**
 * Property registration screen persisting validated property records to SQLite.
 */
export default function AddPropertyScreen({ navigation }) {
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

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
      const savedProperty = await createProperty(values);
      if (!savedProperty?.id) {
        throw new Error('Property record could not be confirmed after save.');
      }

      const successMessage = `Property "${savedProperty.name}" saved successfully.`;
      if (navigation && typeof navigation.navigate === 'function') {
        navigation.navigate(STACK_ROUTES.MAIN_TABS, {
          screen: TAB_ROUTES.PROPERTIES,
          params: { successMessage },
        });
      } else {
        navigation?.goBack?.();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to save property in SQLite database. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Add Property"
        subtitle="Register Rental Building"
        showBack
        onBackPress={handleBack}
      />

      <PropertyForm
        submitLabel="Save Property"
        loading={saving}
        submitError={submitError}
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
