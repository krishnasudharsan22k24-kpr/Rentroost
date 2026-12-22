import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const VARIANT_MAP = {
  primary: {
    container: {
      ...COMPONENT_STYLES.primaryButton,
    },
    text: {
      ...COMPONENT_STYLES.primaryButtonText,
    },
    indicatorColor: COLORS.white,
  },
  secondary: {
    container: {
      ...COMPONENT_STYLES.primaryButton,
      backgroundColor: COLORS.secondaryEmerald,
    },
    text: {
      ...COMPONENT_STYLES.primaryButtonText,
      color: COLORS.white,
    },
    indicatorColor: COLORS.white,
  },
  outlined: {
    container: {
      ...COMPONENT_STYLES.secondaryButton,
    },
    text: {
      ...COMPONENT_STYLES.secondaryButtonText,
    },
    indicatorColor: COLORS.primaryNavy,
  },
  danger: {
    container: {
      ...COMPONENT_STYLES.primaryButton,
      backgroundColor: COLORS.error,
    },
    text: {
      ...COMPONENT_STYLES.primaryButtonText,
      color: COLORS.white,
    },
    indicatorColor: COLORS.white,
  },
};

/**
 * Reusable themed button supporting primary, secondary, outlined, and danger variants.
 */
export default function CustomButton({
  title = 'Continue',
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  width,
  fullWidth = false,
  leftIcon = null,
  style,
  textStyle,
  accessibilityLabel,
}) {
  const palette = VARIANT_MAP[variant] || VARIANT_MAP.primary;
  const isDisabled = disabled || loading;
  const resolvedWidth = width !== undefined ? width : fullWidth ? '100%' : undefined;

  return (
    <TouchableOpacity
      style={[
        palette.container,
        resolvedWidth !== undefined ? { width: resolvedWidth } : null,
        isDisabled ? styles.disabled : null,
        style,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
    >
      {loading ? (
        <View style={styles.contentRow}>
          <ActivityIndicator
            size="small"
            color={palette.indicatorColor}
            style={styles.spinner}
          />
          <Text style={[palette.text, textStyle]}>{title}</Text>
        </View>
      ) : (
        <View style={styles.contentRow}>
          {leftIcon ? <View style={styles.iconSlot}>{leftIcon}</View> : null}
          <Text style={[palette.text, textStyle]}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSlot: {
    marginRight: SPACING.SM,
  },
  spinner: {
    marginRight: SPACING.SM,
  },
  disabled: {
    opacity: 0.55,
    borderRadius: RADIUS.button,
  },
});
