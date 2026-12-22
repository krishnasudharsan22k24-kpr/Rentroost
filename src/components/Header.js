import { Platform, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const DEFAULT_TOP_INSET =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + SPACING.SM : SPACING.XXXL;

/**
 * Reusable screen header with optional back callback and right action slot.
 * Navigation-agnostic: relies strictly on callback props.
 */
export default function Header({
  title = '',
  subtitle = '',
  showBack = false,
  onBackPress,
  rightAction = null,
  includeStatusBarPadding = true,
  style,
}) {
  const canGoBack = Boolean(onBackPress);
  const displayBack = (showBack || canGoBack) && canGoBack;

  return (
    <View
      style={[
        styles.container,
        includeStatusBarPadding ? { paddingTop: DEFAULT_TOP_INSET } : null,
        style,
      ]}
    >
      <View style={styles.row}>
        {displayBack ? (
          <TouchableOpacity
            style={styles.backButton}
            onPress={onBackPress}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.primaryNavy} />
          </TouchableOpacity>
        ) : null}

        <View style={styles.titleBlock}>
          <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1} ellipsizeMode="tail">
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightAction ? <View style={styles.rightSlot}>{rightAction}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: SPACING.LG,
    paddingVertical: SPACING.MD,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.MD,
  },
  titleBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  rightSlot: {
    marginLeft: SPACING.MD,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
