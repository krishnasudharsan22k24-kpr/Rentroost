import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, PropertyForm } from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Property registration screen (UI validation prototype pending SQLite integration).
 */
export default function AddPropertyScreen({ navigation }) {
  const [validatedProperty, setValidatedProperty] = useState(null);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSubmit = (values) => {
    setValidatedProperty({
      ...values,
      occupiedFlats: 0,
      vacantFlats: values.totalFlats,
      monthlyRentalValue: 0,
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Add Property"
        subtitle="Register Rental Building"
        showBack
        onBackPress={handleBack}
      />

      {validatedProperty ? (
        <View style={styles.noticeWrapper}>
          <View style={styles.noticeCard}>
            <View style={styles.noticeIconBox}>
              <Ionicons
                name="information-circle-outline"
                size={22}
                color={COLORS.primaryNavy}
              />
            </View>
            <Text style={styles.noticeTitle}>Form Validated (UI Prototype)</Text>
            <Text style={styles.noticeBody}>
              &quot;{validatedProperty.name}&quot; passed all field validations.
              SQLite persistence will be connected in Modules 10–11, so no database
              record has been saved yet.
            </Text>

            <CustomButton
              title="Preview Property Details"
              variant="primary"
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.PROPERTY_DETAILS, {
                  property: validatedProperty,
                  isPrototypePreview: true,
                })
              }
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Edit Form Values"
              variant="outlined"
              onPress={() => setValidatedProperty(null)}
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Back to Properties"
              variant="secondary"
              onPress={handleBack}
              fullWidth
            />
          </View>
        </View>
      ) : (
        <PropertyForm
          submitLabel="Save Property"
          onSubmit={handleSubmit}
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
