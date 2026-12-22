import { StyleSheet, Text, View } from 'react-native';
import {
  COLORS,
  COMPONENT_STYLES,
  SPACING,
  TYPOGRAPHY,
  getStatusBadgeTokens,
} from '../styles/theme';

const badgeTokens = getStatusBadgeTokens('primary');

/**
 * Reusable surface card for structured overview items and notices.
 */
export default function InfoCard({ badge, title, description }) {
  return (
    <View style={styles.card}>
      {badge ? (
        <View style={styles.badgeContainer}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <Text style={styles.title}>{title}</Text>
      {description ? (
        <Text style={styles.description}>{description}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  badgeContainer: {
    ...badgeTokens.container,
    marginBottom: SPACING.SM,
  },
  badgeText: {
    ...badgeTokens.text,
  },
  title: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryText,
    marginBottom: SPACING.XS,
  },
  description: {
    ...TYPOGRAPHY.bodySecondary,
  },
});
