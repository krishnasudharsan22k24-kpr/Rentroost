import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../context/ThemeContext';
import { COLORS, COMPONENT_STYLES, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Reusable section title bar with optional subtitle and See All action callback.
 */
export default function SectionHeader({
  title = '',
  subtitle = '',
  actionLabel = 'See All',
  onActionPress,
  showAction = true,
  style,
}) {
  const { colors } = useAppTheme();
  const renderAction = showAction && typeof onActionPress === 'function';

  return (
    <View style={[styles.container, style]}>
      <View style={styles.textColumn}>
        <Text
          style={[styles.title, { color: colors.headingText }]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.subtitle, { color: colors.secondaryText }]}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {renderAction ? (
        <TouchableOpacity
          style={styles.actionButton}
          onPress={onActionPress}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} ${title}`}
        >
          <Text style={[styles.actionText, { color: colors.secondaryEmerald }]}>
            {actionLabel}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={15}
            color={colors.secondaryEmerald}
            style={styles.actionIcon}
          />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...COMPONENT_STYLES.sectionHeader,
  },
  textColumn: {
    flex: 1,
    paddingRight: SPACING.SM,
  },
  title: {
    ...COMPONENT_STYLES.sectionHeaderTitle,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.XS,
    paddingLeft: SPACING.SM,
  },
  actionText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  actionIcon: {
    marginLeft: 2,
  },
});
