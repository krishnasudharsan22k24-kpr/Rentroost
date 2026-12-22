import { StyleSheet, Text, View } from 'react-native';
import {
  APP_DISPLAY_NAME,
  APP_TAGLINE,
  CURRENCY,
} from '../constants/appConfig';
import { colors, radii, spacing, typography } from '../theme/theme';

/**
 * Reusable RentRoost brand mark, wordmark, and landlord edition badge.
 */
export default function BrandBadge({ tagline = APP_TAGLINE }) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <View style={styles.logoMark} accessibilityLabel="RentRoost Logo">
          <View style={styles.roofAccent} />
          <Text style={styles.monogram}>RR</Text>
        </View>

        <View style={styles.editionPill}>
          <Text style={styles.editionText}>
            LANDLORD SUITE • {CURRENCY.symbol} {CURRENCY.code}
          </Text>
        </View>
      </View>

      <Text style={styles.brandTitle}>{APP_DISPLAY_NAME}</Text>
      <Text style={styles.tagline}>{tagline}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.primary,
    borderRadius: radii.xl,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  logoMark: {
    width: 56,
    height: 56,
    borderRadius: radii.md,
    backgroundColor: colors.primaryMid,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  roofAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: colors.accent,
  },
  monogram: {
    color: colors.textOnPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  editionPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  editionText: {
    ...typography.label,
    color: colors.accentSoft,
    fontSize: 10,
  },
  brandTitle: {
    ...typography.heroTitle,
    color: colors.textOnPrimary,
    marginBottom: spacing.xs,
  },
  tagline: {
    ...typography.body,
    color: '#D1E7DD',
  },
});
