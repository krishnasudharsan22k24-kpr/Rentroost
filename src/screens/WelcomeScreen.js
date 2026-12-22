import { Platform, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import BrandBadge from '../components/BrandBadge';
import CustomButton from '../components/CustomButton';
import InfoCard from '../components/InfoCard';
import SectionHeader from '../components/SectionHeader';
import StatusBadge from '../components/StatusBadge';
import {
  ANDROID_PACKAGE_ID,
  APP_DISPLAY_NAME,
  APP_VERSION,
  CORE_PILLARS,
  CURRENCY,
} from '../constants/appConfig';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const TOP_INSET =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + SPACING.LG : SPACING.XXXL;

/**
 * Initial Welcome screen presenting RentRoost branding, overview,
 * and entry to the temporary Milestone 04 Component Showcase.
 */
export default function WelcomeScreen({ onOpenShowcase }) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      <BrandBadge />

      <View style={styles.welcomeBanner}>
        <Text style={styles.welcomeEyebrow}>WELCOME TO {APP_DISPLAY_NAME.toUpperCase()}</Text>
        <Text style={styles.welcomeHeading}>
          Manage every flat, tenant, and rent cycle in one place.
        </Text>
        <Text style={styles.welcomeBody}>
          Built for independent landlords to track properties, rental agreements,
          security deposits, monthly {CURRENCY.code} ({CURRENCY.symbol}) collections,
          digital receipts, and maintenance effortlessly.
        </Text>
      </View>

      {typeof onOpenShowcase === 'function' ? (
        <View style={styles.showcaseCard}>
          <View style={styles.showcaseTop}>
            <Text style={styles.showcaseTitle}>UI Component Library</Text>
            <StatusBadge status="Active" size="sm" />
          </View>
          <Text style={styles.showcaseDescription}>
            Verify all 10 reusable RentRoost components (buttons, inputs, dashboard
            cards, headers, badges, empty states, loaders, dialogs, and search).
          </Text>
          <CustomButton
            title="Open Component Showcase"
            variant="primary"
            onPress={onOpenShowcase}
            fullWidth
          />
        </View>
      ) : null}

      <SectionHeader
        title="What RentRoost Manages"
        subtitle="10 Core Workflows"
        style={styles.sectionHeaderSpacing}
      />

      {CORE_PILLARS.map((pillar) => (
        <InfoCard
          key={pillar.id}
          badge={pillar.badge}
          title={pillar.title}
          description={pillar.description}
        />
      ))}

      <View style={styles.footerCard}>
        <View style={styles.statusRow}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>Reusable Components &amp; App Ready</Text>
        </View>
        <Text style={styles.footerMeta}>
          {APP_DISPLAY_NAME} v{APP_VERSION} • {ANDROID_PACKAGE_ID} • {CURRENCY.symbol}{' '}
          {CURRENCY.code}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  contentContainer: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: TOP_INSET,
  },
  welcomeBanner: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XL,
  },
  welcomeEyebrow: {
    ...TYPOGRAPHY.label,
    color: COLORS.secondaryEmerald,
    marginBottom: SPACING.XS,
  },
  welcomeHeading: {
    ...TYPOGRAPHY.sectionHeading,
    marginBottom: SPACING.SM,
  },
  welcomeBody: {
    ...TYPOGRAPHY.bodySecondary,
  },
  showcaseCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
    borderColor: COLORS.primaryNavySoft,
  },
  showcaseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  showcaseTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  showcaseDescription: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
  sectionHeaderSpacing: {
    paddingHorizontal: SPACING.XS,
  },
  footerCard: {
    marginTop: SPACING.SM,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.XS,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.success,
    marginRight: SPACING.SM,
  },
  statusText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  footerMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    textAlign: 'center',
  },
});
