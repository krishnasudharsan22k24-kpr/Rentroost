import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, TenantForm } from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Tenant edit screen reusing TenantForm with prefilled route/prop values.
 */
export default function EditTenantScreen({ navigation, route, tenant: propTenant }) {
  const initialTenant = propTenant || route?.params?.tenant || {};
  const availableProperties = route?.params?.properties || [];
  const availableFlats = route?.params?.flats || [];
  const selectedPropertyParam = route?.params?.selectedProperty || null;
  const selectedFlatParam = route?.params?.selectedFlat || null;

  const [validatedChanges, setValidatedChanges] = useState(null);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Edit Tenant"
        subtitle={initialTenant.fullName || 'Update Tenant Profile'}
        showBack
        onBackPress={handleBack}
      />

      {validatedChanges ? (
        <View style={styles.noticeWrapper}>
          <View style={styles.noticeCard}>
            <View style={styles.noticeIconBox}>
              <Ionicons
                name="information-circle-outline"
                size={22}
                color={COLORS.primaryNavy}
              />
            </View>
            <Text style={styles.noticeTitle}>Changes Validated (UI Prototype)</Text>
            <Text style={styles.noticeBody}>
              Updates for &quot;{validatedChanges.fullName}&quot; passed validation.
              Database updates will be connected in Module 12.
            </Text>
            <CustomButton
              title="Continue Editing"
              variant="outlined"
              onPress={() => setValidatedChanges(null)}
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Back to Tenant Details"
              variant="primary"
              onPress={handleBack}
              fullWidth
            />
          </View>
        </View>
      ) : (
        <TenantForm
          initialValues={initialTenant}
          selectedPropertyParam={selectedPropertyParam}
          selectedFlatParam={selectedFlatParam}
          submitLabel="Save Changes"
          onSelectProperty={(selectedPropertyId) =>
            navigation?.navigate(STACK_ROUTES.PROPERTY_SELECTION, {
              returnRoute: STACK_ROUTES.EDIT_TENANT,
              selectedPropertyId,
              properties: availableProperties,
            })
          }
          onSelectFlat={(property) =>
            navigation?.navigate(STACK_ROUTES.FLAT_SELECTION, {
              returnRoute: STACK_ROUTES.EDIT_TENANT,
              property,
              flats: availableFlats,
              selectedFlatId: initialTenant.flatId || initialTenant.flatNumber,
              allowOccupiedFlatId: initialTenant.flatId || initialTenant.flatNumber,
            })
          }
          onSubmit={(values) => setValidatedChanges(values)}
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
  noticeWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  noticeCard: {
    ...COMPONENT_STYLES.whiteCard,
    padding: SPACING.XL,
    alignItems: 'center',
  },
  noticeIconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.MD,
  },
  noticeTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.SM,
    textAlign: 'center',
  },
  noticeBody: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    marginBottom: SPACING.XL,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
});
