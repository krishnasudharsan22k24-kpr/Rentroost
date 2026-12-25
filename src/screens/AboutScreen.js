import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../components';
import { useAppTheme } from '../context/ThemeContext';
import {
  ANDROID_PACKAGE_ID,
  APP_DISPLAY_NAME,
  APP_TAGLINE,
  APP_VERSION,
} from '../constants/appConfig';
import { RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * About RentRoost, Local Privacy, and App Usage screen.
 */
export default function AboutScreen({ navigation }) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="About RentRoost"
        subtitle="App details, local privacy & usage"
        onBackPress={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.brandCard,
            { backgroundColor: colors.headerBg },
          ]}
        >
          <View style={styles.logoCircle}>
            <Ionicons
              name="home-outline"
              size={30}
              color={colors.secondaryEmerald}
            />
          </View>
          <Text style={[styles.brandTitle, { color: colors.whiteInk }]}>
            {APP_DISPLAY_NAME}
          </Text>
          <Text style={[styles.brandTagline, { color: '#CBD5E1' }]}>
            {APP_TAGLINE}
          </Text>
          <View style={styles.versionPill}>
            <Text style={styles.versionText}>
              Version {APP_VERSION} • {ANDROID_PACKAGE_ID}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
            Privacy & Local Data Storage
          </Text>
          <Text style={[styles.bodyText, { color: colors.primaryText }]}>
            RentRoost stores all landlord profiles, properties, flats, tenants,
            agreements, rent ledgers, payment records, receipts, and maintenance
            histories locally in SQLite (rentroost.db) on your Android device.
          </Text>
          <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
            • No remote user accounts, cloud sync servers, or analytics uploads
            are run in the background.
          </Text>
          <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
            • Rent reminders use Android local notifications directly on your
            phone.
          </Text>
          <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
            • PDF receipts, financial reports, CSV spreadsheets, and JSON backups
            are created on-device and leave your phone only when you explicitly
            choose to share them.
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
            Record-Keeping & Usage Notes
          </Text>
          <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
            RentRoost is designed for personal and small-landlord rental record
            keeping. Financial summaries calculate Net Rental Income strictly as
            Actual Rent Collected minus Actual Maintenance Expenses, keeping
            security deposits separate. Always retain periodic JSON backups in
            your personal storage before switching or resetting devices.
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
            Application Metadata
          </Text>
          <View style={[styles.metaRow, { borderBottomColor: colors.divider }]}>
            <Text style={[styles.metaLabel, { color: colors.secondaryText }]}>
              Application
            </Text>
            <Text style={[styles.metaVal, { color: colors.primaryText }]}>
              {APP_DISPLAY_NAME}
            </Text>
          </View>
          <View style={[styles.metaRow, { borderBottomColor: colors.divider }]}>
            <Text style={[styles.metaLabel, { color: colors.secondaryText }]}>
              Version
            </Text>
            <Text style={[styles.metaVal, { color: colors.primaryText }]}>
              {APP_VERSION}
            </Text>
          </View>
          <View style={styles.metaRowLast}>
            <Text style={[styles.metaLabel, { color: colors.secondaryText }]}>
              Package Identifier
            </Text>
            <Text style={[styles.metaVal, { color: colors.primaryText }]}>
              {ANDROID_PACKAGE_ID}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: SPACING.LG, paddingBottom: SPACING.XXXL },
  brandCard: {
    borderRadius: RADIUS.container,
    padding: SPACING.XXL,
    alignItems: 'center',
    marginBottom: SPACING.LG,
  },
  logoCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.MD,
  },
  brandTitle: {
    ...TYPOGRAPHY.pageHeading,
    fontSize: 22,
  },
  brandTagline: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: SPACING.MD,
  },
  versionPill: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
  },
  versionText: {
    ...TYPOGRAPHY.caption,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  card: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.LG,
    marginBottom: SPACING.LG,
  },
  sectionTitle: {
    ...TYPOGRAPHY.cardTitle,
    marginBottom: SPACING.SM,
  },
  bodyText: {
    ...TYPOGRAPHY.bodySecondary,
    lineHeight: 21,
    marginBottom: SPACING.SM,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
    borderBottomWidth: 1,
  },
  metaRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: SPACING.SM + 2,
  },
  metaLabel: { ...TYPOGRAPHY.caption },
  metaVal: { ...TYPOGRAPHY.bodySecondary, fontWeight: '600' },
});
