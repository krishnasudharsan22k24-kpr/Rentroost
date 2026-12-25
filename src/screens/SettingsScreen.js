import { useCallback, useEffect, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
  ConfirmationDialog,
  CustomButton,
  Header,
  LoadingIndicator,
  SectionHeader,
} from '../components';
import { useAppTheme } from '../context/ThemeContext';
import {
  ANDROID_PACKAGE_ID,
  APP_DISPLAY_NAME,
  APP_VERSION,
} from '../constants/appConfig';
import {
  clearAllBusinessData,
  getDefaultRentDueDay,
  getLandlordProfile,
  getNotificationSettings,
  resetAppSettings,
  setDefaultRentDueDay,
  updateNotificationSettings,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { reconcileRentReminders } from '../services/notificationService';
import { RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

function getInitials(name = 'RR') {
  const words = String(name || 'RR')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return String(words[0] || 'RR').slice(0, 2).toUpperCase();
}

function SettingsNavRow({
  icon,
  title,
  subtitle,
  badge,
  onPress,
  colors,
  accessibilityLabel,
}) {
  return (
    <TouchableOpacity
      style={styles.navRow}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
    >
      <View style={[styles.navIconWrap, { backgroundColor: colors.primaryNavySoft }]}>
        <Ionicons name={icon} size={18} color={colors.secondaryEmerald} />
      </View>
      <View style={styles.navBody}>
        <Text style={[styles.navTitle, { color: colors.headingText }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.navSubtitle, { color: colors.secondaryText }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {badge ? (
        <Text style={[styles.navBadge, { color: colors.secondaryEmerald }]}>
          {badge}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colors.mutedText} />
    </TouchableOpacity>
  );
}

/**
 * Unified RentRoost Application Settings hub.
 */
export default function SettingsScreen({ navigation }) {
  const { preferences, resolvedScheme, colors, refreshPreferences } = useAppTheme();

  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState({});
  const [notifSettings, setNotifSettings] = useState({
    notificationsEnabled: true,
    agreementExpiryAlerts: true,
    reminderDaysBefore: 3,
  });
  const [rentDueDay, setRentDueDay] = useState(5);
  const [busyAction, setBusyAction] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [resetSettingsDialogOpen, setResetSettingsDialogOpen] = useState(false);
  const [clearDataDialogOpen, setClearDataDialogOpen] = useState(false);

  const loadSettingsState = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedProfile, loadedNotif, loadedDueDay] = await Promise.all([
        getLandlordProfile(),
        getNotificationSettings(),
        getDefaultRentDueDay(),
      ]);
      await refreshPreferences();
      setProfile(loadedProfile);
      setNotifSettings(loadedNotif);
      setRentDueDay(loadedDueDay);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to load settings.',
      });
    } finally {
      setLoading(false);
    }
  }, [refreshPreferences]);

  useEffect(() => {
    loadSettingsState();
  }, [loadSettingsState]);

  useFocusEffect(
    useCallback(() => {
      loadSettingsState();
    }, [loadSettingsState])
  );

  const handleToggleMasterReminders = async (val) => {
    setNotifSettings((prev) => ({ ...prev, notificationsEnabled: val }));
    try {
      const updated = await updateNotificationSettings({ notificationsEnabled: val });
      setNotifSettings(updated);
      await reconcileRentReminders();
    } catch {
      // Keep screen responsive
    }
  };

  const handleToggleAgreementAlerts = async (val) => {
    setNotifSettings((prev) => ({ ...prev, agreementExpiryAlerts: val }));
    try {
      const updated = await updateNotificationSettings({ agreementExpiryAlerts: val });
      setNotifSettings(updated);
    } catch {
      // Keep screen responsive
    }
  };

  const handleAdjustDueDay = async (delta) => {
    const nextDay = Math.max(1, Math.min(28, Number(rentDueDay) + delta));
    setRentDueDay(nextDay);
    try {
      const savedDay = await setDefaultRentDueDay(nextDay);
      setRentDueDay(savedDay);
      await refreshPreferences();
    } catch {
      // Keep screen responsive
    }
  };

  const handleConfirmResetSettings = async () => {
    setBusyAction('reset_settings');
    setFeedback(null);
    try {
      await resetAppSettings({ includeNotificationDefaults: true });
      await loadSettingsState();
      setResetSettingsDialogOpen(false);
      setFeedback({
        type: 'success',
        text: 'App preferences and notification settings restored to defaults. All properties, tenants, agreements, payments, receipts, and maintenance records remain untouched.',
      });
    } catch (error) {
      setResetSettingsDialogOpen(false);
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to reset app preferences.',
      });
    } finally {
      setBusyAction('');
    }
  };

  const handleConfirmClearAllData = async () => {
    setBusyAction('clear_data');
    setFeedback(null);
    try {
      await clearAllBusinessData();
      await loadSettingsState();
      setClearDataDialogOpen(false);
      setFeedback({
        type: 'success',
        text: 'All properties, flats, tenants, agreements, financial records, maintenance history, and profile entries have been cleared from local storage.',
      });
    } catch (error) {
      setClearDataDialogOpen(false);
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to clear stored business records.',
      });
    } finally {
      setBusyAction('');
    }
  };

  const themeBadge =
    preferences.themeMode === 'system'
      ? `System (${resolvedScheme === 'dark' ? 'Dark' : 'Light'})`
      : preferences.themeMode === 'dark'
      ? 'Dark'
      : 'Light';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="Settings"
        subtitle="Profile, business, preferences & backup"
        onBackPress={() => navigation.goBack()}
      />

      {loading && !profile?.fullName && !profile?.businessName ? (
        <LoadingIndicator message="Refreshing settings..." />
      ) : null}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
          {feedback ? (
            <View
              style={[
                styles.feedbackBanner,
                {
                  backgroundColor:
                    feedback.type === 'error'
                      ? colors.errorSoft
                      : colors.successSoft,
                  borderColor:
                    feedback.type === 'error' ? colors.error : colors.success,
                },
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  {
                    color:
                      feedback.type === 'error' ? colors.error : colors.success,
                  },
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          ) : null}

          {/* LANDLORD PROFILE SUMMARY */}
          <SectionHeader
            title="Landlord & Business Profile"
            subtitle="Used on rent receipts & PDF reports"
          />
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              style={styles.profileTop}
              onPress={() => navigation.navigate(STACK_ROUTES.LANDLORD_PROFILE)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Open Landlord Profile"
            >
              {profile?.profilePhotoUri && profile?.profilePhotoAvailable ? (
                <Image
                  source={{ uri: profile.profilePhotoUri }}
                  style={styles.avatarImage}
                />
              ) : (
                <View
                  style={[styles.avatar, { backgroundColor: colors.primaryNavy }]}
                >
                  <Text style={styles.avatarText}>
                    {getInitials(
                      profile?.fullName || profile?.businessName || 'RR'
                    )}
                  </Text>
                </View>
              )}

              <View style={styles.profileBody}>
                <Text style={[styles.profileName, { color: colors.headingText }]}>
                  {profile?.fullName || 'Configure Landlord Profile'}
                </Text>
                <Text
                  style={[styles.profileMeta, { color: colors.secondaryText }]}
                >
                  {profile?.businessName || 'Individual Landlord (On-Device)'}
                </Text>
                <Text
                  style={[styles.profileMeta, { color: colors.secondaryText }]}
                >
                  {profile?.phone || 'Tap to add mobile, address & properties'}
                </Text>
              </View>

              <CustomButton
                title="Edit"
                variant="outlined"
                onPress={() => navigation.navigate(STACK_ROUTES.EDIT_PROFILE)}
                style={styles.editSmallBtn}
              />
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <SettingsNavRow
              icon="briefcase-outline"
              title="Rental Business Information"
              subtitle={
                profile?.hasBusinessProfile
                  ? `${profile.businessName || 'Business details configured'}`
                  : 'Optional business name, address, phone & logo'
              }
              onPress={() => navigation.navigate(STACK_ROUTES.BUSINESS_INFO)}
              colors={colors}
            />
          </View>

          {/* APPEARANCE & DISPLAY PREFERENCES */}
          <SectionHeader
            title="Application Preferences"
            subtitle="Appearance, dates & currency display"
          />
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <SettingsNavRow
              icon="color-palette-outline"
              title="Appearance, Date & Currency"
              subtitle={`${themeBadge} • ${preferences.dateFormat} • ${preferences.currencyCode} (${preferences.currencySymbol})`}
              onPress={() =>
                navigation.navigate(STACK_ROUTES.APPEARANCE_SETTINGS)
              }
              colors={colors}
            />
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <View style={styles.prefRow}>
              <View style={styles.prefText}>
                <Text style={[styles.prefTitle, { color: colors.primaryText }]}>
                  Default Monthly Rent Due Day
                </Text>
                <Text
                  style={[styles.prefSubtitle, { color: colors.secondaryText }]}
                >
                  Day {rentDueDay} of each month (used when generating rent)
                </Text>
              </View>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => handleAdjustDueDay(-1)}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease default rent due day"
                >
                  <Ionicons name="remove" size={16} color={colors.primaryText} />
                </TouchableOpacity>
                <Text style={[styles.stepVal, { color: colors.headingText }]}>
                  {rentDueDay}
                </Text>
                <TouchableOpacity
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => handleAdjustDueDay(1)}
                  accessibilityRole="button"
                  accessibilityLabel="Increase default rent due day"
                >
                  <Ionicons name="add" size={16} color={colors.primaryText} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* NOTIFICATIONS (REUSING MODULE 16) */}
          <SectionHeader
            title="Notification Settings"
            subtitle="Local Android reminders & alert log"
          />
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={styles.prefText}>
                <Text style={[styles.prefTitle, { color: colors.primaryText }]}>
                  Rent Due & Overdue Reminders
                </Text>
                <Text
                  style={[styles.prefSubtitle, { color: colors.secondaryText }]}
                >
                  Schedule local notifications ({notifSettings.reminderDaysBefore} days before due date)
                </Text>
              </View>
              <Switch
                value={Boolean(notifSettings.notificationsEnabled)}
                onValueChange={handleToggleMasterReminders}
                trackColor={{
                  false: colors.border,
                  true: colors.secondaryEmerald,
                }}
                thumbColor="#FFFFFF"
                accessibilityLabel="Toggle Rent Due Reminders"
              />
            </View>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <View style={styles.switchRow}>
              <View style={styles.prefText}>
                <Text style={[styles.prefTitle, { color: colors.primaryText }]}>
                  Agreement Expiry Alerts
                </Text>
                <Text
                  style={[styles.prefSubtitle, { color: colors.secondaryText }]}
                >
                  Surface agreements expiring within 30 days
                </Text>
              </View>
              <Switch
                value={Boolean(notifSettings.agreementExpiryAlerts)}
                onValueChange={handleToggleAgreementAlerts}
                trackColor={{
                  false: colors.border,
                  true: colors.secondaryEmerald,
                }}
                thumbColor="#FFFFFF"
                accessibilityLabel="Toggle Agreement Expiry Alerts"
              />
            </View>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <SettingsNavRow
              icon="notifications-outline"
              title="Detailed Reminder Preferences"
              subtitle="Reminder timing, overdue frequency & test alert"
              accessibilityLabel="Open Notification Settings"
              onPress={() =>
                navigation.navigate(STACK_ROUTES.NOTIFICATION_SETTINGS)
              }
              colors={colors}
            />
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <SettingsNavRow
              icon="time-outline"
              title="Notification & Reminder History"
              subtitle="View sent, read, or in-app reminder logs"
              onPress={() =>
                navigation.navigate(STACK_ROUTES.NOTIFICATION_HISTORY)
              }
              colors={colors}
            />
          </View>

          {/* BACKUP, RESTORE & EXPORT */}
          <SectionHeader
            title="Backup, Restore & Export"
            subtitle="Local JSON backups & CSV/PDF spreadsheets"
          />
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <SettingsNavRow
              icon="cloud-download-outline"
              title="Backup, Restore & Data Export"
              subtitle="Create JSON backup, restore safely, or export CSV/PDF"
              onPress={() => navigation.navigate(STACK_ROUTES.BACKUP_RESTORE)}
              colors={colors}
            />
          </View>

          {/* LOCAL ACCOUNT CLARITY & SAFE RESET OPTIONS */}
          <SectionHeader
            title="Local Device Storage & Reset"
            subtitle="On-device profile mode & reset controls"
          />
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.accountNoticeBox,
                {
                  backgroundColor: colors.primaryNavySoft,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={colors.secondaryEmerald}
                style={styles.noticeIcon}
              />
              <View style={styles.prefText}>
                <Text
                  style={[styles.accountNoticeTitle, { color: colors.headingText }]}
                >
                  Local Profile Mode (No Cloud Account Required)
                </Text>
                <Text
                  style={[
                    styles.accountNoticeBody,
                    { color: colors.secondaryText },
                  ]}
                >
                  All data is stored directly on this phone in SQLite. Nothing
                  is uploaded or synced to external servers. Export a JSON
                  backup before clearing data or switching phones.
                </Text>
              </View>
            </View>

            <CustomButton
              title="Reset App Settings (Keep All Data)"
              variant="outlined"
              onPress={() => setResetSettingsDialogOpen(true)}
              disabled={Boolean(busyAction)}
              fullWidth
              style={styles.resetBtn}
            />

            <CustomButton
              title="Clear All Business Data"
              variant="danger"
              onPress={() => setClearDataDialogOpen(true)}
              disabled={Boolean(busyAction)}
              fullWidth
            />
          </View>

          {/* ABOUT RENTROOST */}
          <SectionHeader title="Privacy & About" />
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <SettingsNavRow
              icon="information-circle-outline"
              title={`About ${APP_DISPLAY_NAME}`}
              subtitle={`Version ${APP_VERSION} • ${ANDROID_PACKAGE_ID} • Local Privacy`}
              onPress={() => navigation.navigate(STACK_ROUTES.ABOUT_RENTROOST)}
              colors={colors}
            />
          </View>
        </ScrollView>

      <ConfirmationDialog
        visible={resetSettingsDialogOpen}
        title="Reset App Preferences?"
        description="This restores appearance mode (Light), date format (DD MMM YYYY), display currency (INR), default due day (5), and notification defaults. Your properties, tenants, agreements, payments, receipts, and maintenance records will NOT be deleted."
        cancelText="Cancel"
        confirmText="Reset Settings"
        confirmVariant="primary"
        loading={busyAction === 'reset_settings'}
        disabled={busyAction === 'reset_settings'}
        onCancel={() => setResetSettingsDialogOpen(false)}
        onConfirm={handleConfirmResetSettings}
      />

      <ConfirmationDialog
        visible={clearDataDialogOpen}
        title="Clear All Business Data?"
        description="WARNING: This permanently removes all properties, flats, tenants, agreements, security deposits, rent records, payment histories, receipts, maintenance requests, expenses, and landlord profile details from this device. Create a JSON backup first if you want to keep a copy."
        cancelText="Cancel"
        confirmText="Delete All Data"
        confirmVariant="danger"
        loading={busyAction === 'clear_data'}
        disabled={busyAction === 'clear_data'}
        onCancel={() => setClearDataDialogOpen(false)}
        onConfirm={handleConfirmClearAllData}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: SPACING.LG, paddingBottom: SPACING.XXXL },
  feedbackBanner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  feedbackText: { ...TYPOGRAPHY.bodySecondary, fontWeight: '600', lineHeight: 20 },
  card: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.LG,
    marginBottom: SPACING.XXL,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: SPACING.MD,
    gap: SPACING.MD,
  },
  avatarImage: { width: 52, height: 52, borderRadius: 26 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...TYPOGRAPHY.cardTitle, color: '#FFFFFF' },
  profileBody: { flex: 1 },
  profileName: { ...TYPOGRAPHY.cardTitle, fontSize: 16 },
  profileMeta: { ...TYPOGRAPHY.caption, marginTop: 2 },
  editSmallBtn: { minWidth: 72 },
  divider: { height: 1 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.MD,
    gap: SPACING.MD,
  },
  navIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBody: { flex: 1 },
  navTitle: { ...TYPOGRAPHY.cardTitle, fontSize: 15 },
  navSubtitle: { ...TYPOGRAPHY.caption, marginTop: 2 },
  navBadge: { ...TYPOGRAPHY.caption, fontWeight: '700' },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.MD,
    gap: SPACING.MD,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.MD,
    gap: SPACING.MD,
  },
  prefText: { flex: 1 },
  prefTitle: { ...TYPOGRAPHY.cardTitle, fontSize: 15 },
  prefSubtitle: { ...TYPOGRAPHY.caption, marginTop: 2 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.SM },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    ...TYPOGRAPHY.cardTitle,
    minWidth: 24,
    textAlign: 'center',
  },
  accountNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  noticeIcon: { marginRight: SPACING.SM, marginTop: 2 },
  accountNoticeTitle: { ...TYPOGRAPHY.caption, fontWeight: '700', marginBottom: 4 },
  accountNoticeBody: { ...TYPOGRAPHY.caption, lineHeight: 18 },
  resetBtn: { marginBottom: SPACING.MD },
});
