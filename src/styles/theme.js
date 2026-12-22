import { Platform } from 'react-native';

/**
 * RentRoost Design System
 * Clean, minimal, financial-grade tokens for the RentRoost Android app.
 */

export const COLORS = {
  // Core Brand & Surface Colors
  primaryNavy: '#142B4A',
  primaryNavyLight: '#1E3A63',
  primaryNavySoft: '#E8EEF5',
  secondaryEmerald: '#10B981',
  secondaryEmeraldSoft: '#E6F8F1',
  background: '#F5F7FA',
  white: '#FFFFFF',
  surfaceAlt: '#F8FAFC',

  // Text Hierarchy
  primaryText: '#1F2937',
  secondaryText: '#64748B',
  mutedText: '#94A3B8',
  textOnPrimary: '#FFFFFF',

  // Semantic Status Colors
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#F59E0B',
  warningSoft: '#FEF3C7',
  error: '#DC2626',
  errorSoft: '#FEE2E2',

  // Borders & Dividers
  border: '#E2E8F0',
  borderFocus: '#142B4A',
  divider: '#EEF2F6',

  // Semantic Aliases for shared components
  primary: '#142B4A',
  secondary: '#10B981',
  surface: '#FFFFFF',
  textPrimary: '#1F2937',
  textSecondary: '#64748B',
};

export const FONT_FAMILY = Platform.select({
  android: 'sans-serif',
  ios: 'System',
  default: 'System',
});

export const FONT_FAMILY_MEDIUM = Platform.select({
  android: 'sans-serif-medium',
  ios: 'System',
  default: 'System',
});

export const TYPOGRAPHY = {
  mainHeading: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 32,
    letterSpacing: -0.4,
    color: COLORS.primaryText,
  },
  sectionHeading: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
    letterSpacing: -0.2,
    color: COLORS.primaryText,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    color: COLORS.primaryText,
  },
  body: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 21,
    color: COLORS.primaryText,
  },
  bodySecondary: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 21,
    color: COLORS.secondaryText,
  },
  caption: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    color: COLORS.secondaryText,
  },
  label: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: COLORS.secondaryText,
  },
  buttonText: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  financialHero: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryNavy,
  },
  financialAmount: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryText,
  },
  financialCompact: {
    fontFamily: FONT_FAMILY_MEDIUM,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryText,
  },
};

export const SPACING = {
  XS: 4,
  SM: 8,
  MD: 12,
  LG: 16,
  XL: 20,
  XXL: 24,
  XXXL: 32,
  // Lowercase aliases
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const RADIUS = {
  small: 6,
  input: 10,
  button: 10,
  card: 14,
  container: 20,
  pill: 999,
  // Short aliases
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
};

export const SHADOWS = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  dashboardCard: {
    shadowColor: COLORS.primaryNavy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  propertyCard: {
    shadowColor: COLORS.primaryNavy,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  floating: {
    shadowColor: COLORS.primaryNavy,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 5,
  },
};

export const STATUS_BADGE_VARIANTS = {
  success: {
    backgroundColor: COLORS.successSoft,
    textColor: COLORS.success,
    borderColor: '#BBF7D0',
  },
  emerald: {
    backgroundColor: COLORS.secondaryEmeraldSoft,
    textColor: '#047857',
    borderColor: '#A7F3D0',
  },
  warning: {
    backgroundColor: COLORS.warningSoft,
    textColor: '#B45309',
    borderColor: '#FDE68A',
  },
  error: {
    backgroundColor: COLORS.errorSoft,
    textColor: COLORS.error,
    borderColor: '#FECACA',
  },
  primary: {
    backgroundColor: COLORS.primaryNavySoft,
    textColor: COLORS.primaryNavy,
    borderColor: '#CBD5E1',
  },
  neutral: {
    backgroundColor: COLORS.surfaceAlt,
    textColor: COLORS.secondaryText,
    borderColor: COLORS.border,
  },
};

/**
 * Returns consistent container and text styles for a status badge tone.
 */
export function getStatusBadgeTokens(variant = 'neutral') {
  const tone = STATUS_BADGE_VARIANTS[variant] || STATUS_BADGE_VARIANTS.neutral;
  return {
    container: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: SPACING.SM + 2,
      paddingVertical: SPACING.XS,
      borderRadius: RADIUS.pill,
      borderWidth: 1,
      backgroundColor: tone.backgroundColor,
      borderColor: tone.borderColor,
    },
    text: {
      ...TYPOGRAPHY.label,
      fontSize: 10,
      lineHeight: 14,
      color: tone.textColor,
    },
  };
}

export const COMPONENT_STYLES = {
  screenContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  screenContentContainer: {
    paddingHorizontal: SPACING.LG,
    paddingBottom: SPACING.XXXL,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  sectionHeaderTitle: {
    ...TYPOGRAPHY.sectionHeading,
  },
  sectionHeaderSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  whiteCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.LG,
    ...SHADOWS.dashboardCard,
  },
  propertyCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.LG,
    ...SHADOWS.propertyCard,
  },
  primaryButton: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.button,
    minHeight: 48,
    paddingHorizontal: SPACING.XL,
    paddingVertical: SPACING.MD,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  primaryButtonText: {
    ...TYPOGRAPHY.buttonText,
    color: COLORS.white,
  },
  secondaryButton: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.button,
    borderWidth: 1.5,
    borderColor: COLORS.primaryNavy,
    minHeight: 48,
    paddingHorizontal: SPACING.XL,
    paddingVertical: SPACING.MD,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  secondaryButtonText: {
    ...TYPOGRAPHY.buttonText,
    color: COLORS.primaryNavy,
  },
  inputLabel: {
    ...TYPOGRAPHY.label,
    color: COLORS.primaryText,
    marginBottom: SPACING.XS + 2,
  },
  textInput: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    minHeight: 48,
    paddingHorizontal: SPACING.LG,
    paddingVertical: SPACING.MD,
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
  },
  textInputFocused: {
    borderColor: COLORS.borderFocus,
    borderWidth: 1.5,
  },
  textInputError: {
    borderColor: COLORS.error,
    borderWidth: 1.5,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    minHeight: 44,
    paddingHorizontal: SPACING.LG,
  },
  searchInputText: {
    flex: 1,
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    paddingVertical: SPACING.SM,
  },
  statusBadge: getStatusBadgeTokens('neutral').container,
  statusBadgeText: getStatusBadgeTokens('neutral').text,
};

// Backwards-compatible lowercase aliases
export const colors = COLORS;
export const typography = TYPOGRAPHY;
export const spacing = SPACING;
export const radii = RADIUS;
export const shadows = SHADOWS;
export const components = COMPONENT_STYLES;

export const theme = {
  COLORS,
  TYPOGRAPHY,
  SPACING,
  RADIUS,
  SHADOWS,
  STATUS_BADGE_VARIANTS,
  COMPONENT_STYLES,
  getStatusBadgeTokens,
  // Lowercase aliases
  colors: COLORS,
  typography: TYPOGRAPHY,
  spacing: SPACING,
  radii: RADIUS,
  shadows: SHADOWS,
  components: COMPONENT_STYLES,
};

export default theme;
