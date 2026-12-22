import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Centered loading spinner with optional message and configurable size/color.
 */
export default function LoadingIndicator({
  message = '',
  size = 'large',
  color = COLORS.primaryNavy,
  fullScreen = false,
  style,
}) {
  return (
    <View
      style={[
        styles.container,
        fullScreen ? styles.fullScreen : null,
        style,
      ]}
      accessibilityRole="progressbar"
      accessibilityLabel={message || 'Loading'}
    >
      <ActivityIndicator size={size} color={color} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.XL,
    paddingHorizontal: SPACING.LG,
  },
  fullScreen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  message: {
    ...TYPOGRAPHY.bodySecondary,
    marginTop: SPACING.MD,
    textAlign: 'center',
  },
});
