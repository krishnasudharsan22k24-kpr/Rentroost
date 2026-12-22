import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, StatusBadge } from '../components';
import { APP_DISPLAY_NAME, CURRENCY } from '../constants/appConfig';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Reusable placeholder screen layout for upcoming RentRoost modules
 * and temporary Milestone 05 navigation testing.
 */
export default function PlaceholderScreen({
  title = 'RentRoost Screen',
  subtitle = 'Upcoming Milestone',
  description = 'This module will be implemented in an upcoming milestone.',
  iconName = 'layers-outline',
  badgeStatus = 'Active',
  badgeLabel = 'Navigation Ready',
  routeName = '',
  showBack = false,
  onBackPress,
  actions = [],
  metaItems = [],
}) {
  return (
    <View style={styles.screen}>
      <Header
        title={title}
        subtitle={subtitle}
        showBack={showBack}
        onBackPress={onBackPress}
        rightAction={<StatusBadge status={badgeStatus} label={badgeLabel} size="sm" />}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandCard}>
          <View style={styles.brandTop}>
            <View style={styles.iconCircle}>
              <Ionicons name={iconName} size={24} color={COLORS.white} />
            </View>
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandEyebrow}>
                {APP_DISPLAY_NAME.toUpperCase()} • {CURRENCY.symbol} {CURRENCY.code}
              </Text>
              <Text style={styles.cardHeading}>{title}</Text>
            </View>
          </View>

          <Text style={styles.description}>{description}</Text>

          {routeName ? (
            <View style={styles.routeTag}>
              <Text style={styles.routeTagLabel}>Route:</Text>
              <Text style={styles.routeTagValue}>{routeName}</Text>
            </View>
          ) : null}
        </View>

        {metaItems.length > 0 ? (
          <View style={styles.metaCard}>
            {metaItems.map((item) => (
              <View key={item.label} style={styles.metaRow}>
                <Text style={styles.metaLabel}>{item.label}</Text>
                <Text style={styles.metaValue}>{item.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {actions.length > 0 ? (
          <View style={styles.actionsCard}>
            <Text style={styles.actionsTitle}>Navigation Actions</Text>
            <Text style={styles.actionsSubtitle}>
              Verify route transitions and Android back navigation.
            </Text>
            {actions.map((action, index) => (
              <CustomButton
                key={`${action.title}-${index}`}
                title={action.title}
                variant={action.variant || 'primary'}
                onPress={action.onPress}
                fullWidth
                style={index < actions.length - 1 ? styles.actionGap : null}
              />
            ))}
          </View>
        ) : null}

        {showBack && typeof onBackPress === 'function' ? (
          <CustomButton
            title="Go Back"
            variant="outlined"
            onPress={onBackPress}
            fullWidth
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  brandCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.LG,
  },
  brandTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.MD,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.primaryNavyLight,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.MD,
  },
  brandTextWrap: {
    flex: 1,
  },
  brandEyebrow: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
    marginBottom: 2,
  },
  cardHeading: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.white,
  },
  description: {
    ...TYPOGRAPHY.body,
    color: '#E2E8F0',
  },
  routeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS,
    marginTop: SPACING.MD,
  },
  routeTagLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmeraldSoft,
    fontWeight: '700',
    marginRight: SPACING.XS,
  },
  routeTagValue: {
    ...TYPOGRAPHY.caption,
    color: COLORS.white,
    fontWeight: '600',
  },
  metaCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.XS + 2,
  },
  metaLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  metaValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
  actionsCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  actionsTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.XS,
  },
  actionsSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: SPACING.LG,
  },
  actionGap: {
    marginBottom: SPACING.MD,
  },
});
