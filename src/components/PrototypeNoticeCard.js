import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CustomButton from './CustomButton';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Reusable pre-database confirmation view clearly communicating UI validation
 * without pretending SQLite persistence has occurred.
 */
export default function PrototypeNoticeCard({
  title = 'Form Validated (UI Prototype)',
  message = '',
  actions = [],
}) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.card}>
        <View style={styles.iconBox}>
          <Ionicons
            name="information-circle-outline"
            size={24}
            color={COLORS.primaryNavy}
          />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>

        {actions.map((action, idx) => (
          <CustomButton
            key={`${action.title}-${idx}`}
            title={action.title}
            variant={action.variant || 'primary'}
            onPress={action.onPress}
            fullWidth
            style={idx < actions.length - 1 ? styles.buttonGap : null}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    padding: SPACING.XL,
    alignItems: 'center',
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.MD,
  },
  title: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.SM,
    textAlign: 'center',
  },
  message: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    marginBottom: SPACING.XL,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
});
