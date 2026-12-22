import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';

const TREND_CONFIG = {
  up: {
    icon: 'trending-up',
    color: COLORS.success,
    bg: COLORS.successSoft,
  },
  down: {
    icon: 'trending-down',
    color: COLORS.error,
    bg: COLORS.errorSoft,
  },
  neutral: {
    icon: 'remove-outline',
    color: COLORS.secondaryText,
    bg: COLORS.surfaceAlt,
  },
};

/**
 * Financial & portfolio metric card for dashboard summaries (properties,
 * tenants, expected/collected/pending rent in INR).
 */
export default function DashboardCard({
  title = '',
  value = '',
  subtitle = '',
  iconName,
  icon = null,
  iconColor = COLORS.primaryNavy,
  iconBackgroundColor = COLORS.primaryNavySoft,
  trend = '',
  trendDirection = 'neutral',
  accentColor,
  onPress,
  style,
  valueStyle,
  accessibilityLabel,
}) {
  const trendInfo = TREND_CONFIG[trendDirection] || TREND_CONFIG.neutral;
  const Wrapper = onPress ? TouchableOpacity : View;
  const wrapperProps = onPress
    ? {
        onPress,
        activeOpacity: 0.85,
        accessibilityRole: 'button',
      }
    : {};

  return (
    <Wrapper
      {...wrapperProps}
      accessibilityLabel={
        accessibilityLabel || `${title}: ${value}${subtitle ? `, ${subtitle}` : ''}`
      }
      style={[
        styles.card,
        accentColor ? { borderLeftWidth: 3, borderLeftColor: accentColor } : null,
        style,
      ]}
    >
      <View style={styles.topRow}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>

        {icon ? (
          <View style={[styles.iconBox, { backgroundColor: iconBackgroundColor }]}>
            {icon}
          </View>
        ) : iconName ? (
          <View style={[styles.iconBox, { backgroundColor: iconBackgroundColor }]}>
            <Ionicons name={iconName} size={18} color={iconColor} />
          </View>
        ) : null}
      </View>

      <Text style={[styles.value, valueStyle]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>

      {subtitle || trend ? (
        <View style={styles.bottomRow}>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : (
            <View />
          )}

          {trend ? (
            <View style={[styles.trendPill, { backgroundColor: trendInfo.bg }]}>
              <Ionicons
                name={trendInfo.icon}
                size={12}
                color={trendInfo.color}
                style={styles.trendIcon}
              />
              <Text style={[styles.trendText, { color: trendInfo.color }]}>
                {trend}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
    gap: SPACING.SM,
  },
  title: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
    flex: 1,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.XS,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.XS,
    gap: SPACING.SM,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
  },
  trendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.SM,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  trendIcon: {
    marginRight: 3,
  },
  trendText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    fontWeight: '700',
  },
});
