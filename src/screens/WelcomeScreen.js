import { Platform, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import BrandBadge from '../components/BrandBadge';
import InfoCard from '../components/InfoCard';
import {
  ANDROID_PACKAGE_ID,
  APP_DISPLAY_NAME,
  APP_VERSION,
  CORE_PILLARS,
  CURRENCY,
} from '../constants/appConfig';
import { colors, radii, spacing, typography } from '../theme/theme';

const TOP_INSET =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + spacing.md : spacing.xxl;

/**
 * Initial Welcome screen presenting RentRoost branding and landlord overview.
 */
export default function WelcomeScreen() {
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

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>What RentRoost Manages</Text>
        <Text style={styles.sectionMeta}>10 Core Workflows</Text>
      </View>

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
          <Text style={styles.statusText}>Project Initialized &amp; Ready</Text>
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
    flex: 1,
    backgroundColor: colors.background,
  },
  contentContainer: {
    paddingTop: TOP_INSET,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  welcomeBanner: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  welcomeEyebrow: {
    ...typography.label,
    color: colors.accent,
    marginBottom: spacing.xs,
  },
  welcomeHeading: {
    ...typography.title,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  welcomeBody: {
    ...typography.body,
    color: colors.textSecondary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
  },
  sectionMeta: {
    ...typography.caption,
    color: colors.primaryMid,
    fontWeight: '700',
  },
  footerCard: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.statusSuccess,
    marginRight: spacing.sm,
  },
  statusText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  footerMeta: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
