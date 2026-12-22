import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CustomButton from './CustomButton';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Centered empty-state placeholder with optional icon and call-to-action button.
 */
export default function EmptyState({
  iconName = 'folder-open-outline',
  icon = null,
  title = 'Nothing here yet',
  description = '',
  actionLabel = '',
  onActionPress,
  style,
}) {
  const hasAction = Boolean(actionLabel) && typeof onActionPress === 'function';

  return (
    <View
      style={[styles.container, style]}
      accessibilityLabel={`${title}${description ? `. ${description}` : ''}`}
    >
      {icon ? (
        <View style={styles.iconWrapper}>{icon}</View>
      ) : iconName ? (
        <View style={styles.iconWrapper}>
          <Ionicons name={iconName} size={28} color={COLORS.primaryNavy} />
        </View>
      ) : null}

      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}

      {hasAction ? (
        <CustomButton
          title={actionLabel}
          onPress={onActionPress}
          variant="primary"
          style={styles.actionButton}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...COMPONENT_STYLES.whiteCard,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.XXL,
    paddingHorizontal: SPACING.XL,
  },
  iconWrapper: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.MD,
  },
  title: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryText,
    textAlign: 'center',
    marginBottom: SPACING.XS,
  },
  description: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    maxWidth: 280,
  },
  actionButton: {
    marginTop: SPACING.LG,
    minHeight: 42,
    paddingHorizontal: SPACING.XL,
  },
});
