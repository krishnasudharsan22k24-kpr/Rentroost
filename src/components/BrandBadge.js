import { StyleSheet, Text, View } from 'react-native';
import {
  APP_DISPLAY_NAME,
  APP_TAGLINE,
  CURRENCY,
} from '../constants/appConfig';
import { COLORS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';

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
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XXL,
    marginBottom: SPACING.LG,
    ...SHADOWS.propertyCard,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.LG,
  },
  logoMark: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.primaryNavyLight,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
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
    backgroundColor: COLORS.secondaryEmerald,
  },
  monogram: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  editionPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  editionText: {
    ...TYPOGRAPHY.label,
    color: COLORS.secondaryEmeraldSoft,
    fontSize: 10,
  },
  brandTitle: {
    ...TYPOGRAPHY.mainHeading,
    color: COLORS.white,
    marginBottom: SPACING.XS,
  },
  tagline: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
  },
});
