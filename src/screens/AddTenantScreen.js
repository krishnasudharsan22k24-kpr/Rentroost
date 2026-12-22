import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, TenantForm } from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Tenant registration screen (UI validation prototype pending Module 12 SQLite integration).
 */
export default function AddTenantScreen({ navigation, route }) {
  const [validatedTenant, setValidatedTenant] = useState(null);

  const availableProperties = route?.params?.properties || [];
  const availableFlats = route?.params?.flats || [];
  const selectedPropertyParam = route?.params?.selectedProperty || null;
  const selectedFlatParam = route?.params?.selectedFlat || null;

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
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

      {validatedTenant ? (
        <View style={styles.noticeWrapper}>
          <View style={styles.noticeCard}>
            <View style={styles.noticeIconBox}>
              <Ionicons
                name="information-circle-outline"
                size={22}
                color={COLORS.primaryNavy}
              />
            </View>
            <Text style={styles.noticeTitle}>Tenant Validated (UI Prototype)</Text>
            <Text style={styles.noticeBody}>
              &quot;{validatedTenant.fullName}&quot; passed all personal and rental
              validations. Saving tenants to SQLite will be enabled in Module 12.
            </Text>

            <CustomButton
              title="Preview Tenant Details"
              variant="primary"
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.TENANT_DETAILS, {
                  tenant: validatedTenant,
                  isPrototypePreview: true,
                })
              }
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Edit Form Values"
              variant="outlined"
              onPress={() => setValidatedTenant(null)}
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Back to Tenants"
              variant="secondary"
              onPress={handleBack}
              fullWidth
            />
          </View>
        </View>
      ) : (
        <TenantForm
          selectedPropertyParam={selectedPropertyParam}
          selectedFlatParam={selectedFlatParam}
          submitLabel="Save Tenant"
          onSelectProperty={(selectedPropertyId) =>
            navigation?.navigate(STACK_ROUTES.PROPERTY_SELECTION, {
              returnRoute: STACK_ROUTES.ADD_TENANT,
              selectedPropertyId,
              properties: availableProperties,
            })
          }
          onSelectFlat={(property) =>
            navigation?.navigate(STACK_ROUTES.FLAT_SELECTION, {
              returnRoute: STACK_ROUTES.ADD_TENANT,
              property,
              flats: availableFlats,
            })
          }
          onSubmit={(values) => setValidatedTenant(values)}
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
