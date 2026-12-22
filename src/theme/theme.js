/**
 * Design tokens and theme palette for RentRoost.
 */
export const colors = {
  primary: '#1B4332',
  primaryMid: '#2D6A4F',
  primarySoft: '#E8F3ED',
  accent: '#D97706',
  accentSoft: '#FEF3C7',
  background: '#F6F8F7',
  surface: '#FFFFFF',
  surfaceAlt: '#F0F4F2',
  border: '#DDE5E0',
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textOnPrimary: '#FFFFFF',
  statusSuccess: '#15803D',
  statusError: '#B91C1C',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
};

export const typography = {
  heroTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 34,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
    lineHeight: 26,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  body: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 21,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
};

export const theme = {
  colors,
  spacing,
  radii,
  typography,
};

export default theme;
