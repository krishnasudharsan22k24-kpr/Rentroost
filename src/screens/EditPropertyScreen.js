import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, PropertyForm } from '../components';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Property editing screen reusing PropertyForm with prefilled route/prop values.
 */
export default function EditPropertyScreen({ navigation, route, property: propItem }) {
  const initialProperty = propItem || route?.params?.property || {};
  const [validatedChanges, setValidatedChanges] = useState(null);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Edit Property"
        subtitle={initialProperty.name || 'Update Property Details'}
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
              Updates for &quot;{validatedChanges.name}&quot; passed validation.
              Database updates will be connected in Modules 10–11.
            </Text>
            <CustomButton
              title="Continue Editing"
              variant="outlined"
              onPress={() => setValidatedChanges(null)}
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Back to Property Details"
              variant="primary"
              onPress={handleBack}
              fullWidth
            />
          </View>
        </View>
      ) : (
        <PropertyForm
          initialValues={initialProperty}
          submitLabel="Save Changes"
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
