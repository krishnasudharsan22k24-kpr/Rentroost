import { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  FilterChipRow,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  getNotificationSettings,
  updateNotificationSettings,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import {
  getNotificationPermissionStatus,
  openAndroidNotificationSettings,
  reconcileRentReminders,
  requestNotificationPermissions,
} from '../services/notificationService';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const REMINDER_DAY_OPTIONS = [
  { label: '1 day', value: 1 },
  { label: '3 days', value: 3 },
  { label: '5 days', value: 5 },
  { label: '7 days', value: 7 },
];

const OVERDUE_FREQUENCY_OPTIONS = [
  { label: 'Every day', value: 'every_day' },
  { label: 'Every 3 days', value: 'every_3_days' },
  { label: 'Every 7 days', value: 'every_7_days' },
  { label: 'Disabled', value: 'disabled' },
];

const REMINDER_TIME_OPTIONS = [
  { label: '08:00 AM', value: '08:00' },
  { label: '09:00 AM', value: '09:00' },
  { label: '10:00 AM', value: '10:00' },
  { label: '06:00 PM', value: '18:00' },
];

/**
 * Configures local Android rent reminder preferences, timing schedules, overdue alerts,
 * notification sound, and Android OS permissions backed by SQLite.
 */
export default function NotificationSettingsScreen({ navigation }) {
  const [settings, setSettings] = useState(DEFAULT_NOTIFICATION_SETTINGS);
  const [permission, setPermission] = useState({
    granted: false,
    status: 'undetermined',
    canAskAgain: true,
    supported: true,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadData = useCallback(async ({ isRefresh = false } = {}) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMessage('');

    try {
      const [loadedSettings, permStatus] = await Promise.all([
        getNotificationSettings(),
        getNotificationPermissionStatus(),
      ]);
      setSettings(loadedSettings || DEFAULT_NOTIFICATION_SETTINGS);
      setPermission(permStatus);
    } catch (error) {
      setErrorMessage(
        error?.message || 'Unable to load notification preferences.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsubscribe =
      navigation && typeof navigation.addListener === 'function'
        ? navigation.addListener('focus', () => loadData({ isRefresh: true }))
        : null;
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [loadData, navigation]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const applySettingUpdate = async (patch, successLabel = '') => {
    if (saving) return;
    setSaving(true);
    setErrorMessage('');
    setFeedback('');

    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);

    try {
      const persisted = await updateNotificationSettings(patch);
      setSettings(persisted);

      const syncSummary = await reconcileRentReminders();
      const refreshedPerm = await getNotificationPermissionStatus();
      setPermission(refreshedPerm);

      if (!persisted.notificationsEnabled) {
        setFeedback('All rent notifications disabled and pending OS reminders cancelled.');
      } else if (refreshedPerm.granted) {
        setFeedback(
          successLabel
            ? `${successLabel} Synced ${syncSummary.scheduledCount} upcoming/scheduled reminder(s).`
            : `Notification settings saved. Scheduled reminders updated (${syncSummary.scheduledCount}).`
        );
      } else {
        setFeedback(
          'Preferences saved. Reminders remain tracked in Notification History (enable Android notification permission for status-bar alerts).'
        );
      }
    } catch (error) {
      setErrorMessage(
        error?.message || 'Failed to save notification settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRequestPermission = async () => {
    setErrorMessage('');
    setFeedback('');
    try {
      const result = await requestNotificationPermissions();
      setPermission(result);
      if (result.granted) {
        const syncSummary = await reconcileRentReminders();
        setFeedback(
          `Android notifications enabled. Scheduled ${syncSummary.scheduledCount} rent reminder(s).`
        );
      } else {
        setFeedback(
          'Notification permission not granted. You can enable notifications in Android Settings > Apps > RentRoost > Notifications.'
        );
      }
    } catch (error) {
      setErrorMessage(
        error?.message || 'Unable to check or request notification permissions.'
      );
    }
  };

  const handleOpenSettings = async () => {
    const opened = await openAndroidNotificationSettings();
    if (!opened) {
      setFeedback(
        'Open your device Settings > Apps > RentRoost > Notifications to enable alerts manually.'
      );
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Notification Settings"
          subtitle="Local Rent Reminders"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator message="Loading notification preferences..." fullScreen />
      </View>
    );
  }

  const masterDisabled = !settings.notificationsEnabled;

  return (
    <View style={styles.screen}>
      <Header
        title="Notification Settings"
        subtitle="Rent Reminders & Alerts"
        showBack
        onBackPress={handleBack}
        rightAction={
          <CustomButton
            title="History"
            variant="outlined"
            size="sm"
            onPress={() => navigation?.navigate(STACK_ROUTES.NOTIFICATION_HISTORY)}
          />
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData({ isRefresh: true })}
            colors={[COLORS.primaryNavy]}
            tintColor={COLORS.primaryNavy}
          />
        }
      >
        {feedback ? (
          <View style={styles.feedbackBanner} accessibilityRole="text">
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={styles.bannerIcon}
            />
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={styles.errorBanner} accessibilityRole="text">
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* OS Notification Permission Card */}
        <SectionHeader title="Device Notification Permission" />
        <View style={styles.card}>
          <View style={styles.permissionHeader}>
            <View style={styles.permissionTitleWrap}>
              <Text style={styles.prefTitle}>Android Notification Access</Text>
              <Text style={styles.prefSubtitle}>
                {permission.granted
                  ? 'Local rent reminders and overdue alerts can appear in your Android notification shade.'
                  : 'Permission is currently disabled. In-app reminders still appear inside RentRoost Notification History. Enable notifications in Android Settings > Apps > RentRoost > Notifications.'}
              </Text>
            </View>
            <StatusBadge
              status={permission.granted ? 'Active' : 'Pending'}
              label={permission.granted ? 'Granted' : 'Denied'}
              size="sm"
            />
          </View>

          {!permission.granted ? (
            <View style={styles.permissionActions}>
              {permission.canAskAgain ? (
                <CustomButton
                  title="Allow Notifications"
                  variant="secondary"
                  size="sm"
                  onPress={handleRequestPermission}
                  style={styles.permBtn}
                />
              ) : null}
              <CustomButton
                title="Open Android Settings"
                variant="outlined"
                size="sm"
                onPress={handleOpenSettings}
                style={styles.permBtn}
              />
            </View>
          ) : null}
        </View>

        {/* Master & Alert Type Toggles */}
        <SectionHeader title="Reminder Controls" subtitle="Saved to SQLite" />
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Enable All Notifications</Text>
              <Text style={styles.prefSubtitle}>
                Master switch for all local RentRoost rent alerts
              </Text>
            </View>
            <Switch
              value={settings.notificationsEnabled}
              disabled={saving}
              onValueChange={(value) =>
                applySettingUpdate(
                  { notificationsEnabled: value },
                  value ? 'Notifications enabled.' : ''
                )
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                settings.notificationsEnabled ? COLORS.secondaryEmerald : COLORS.mutedText
              }
              accessibilityLabel="Enable All Notifications"
            />
          </View>

          <View style={styles.divider} />

          <View style={[styles.switchRow, masterDisabled ? styles.disabledRow : null]}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Upcoming Rent Reminders</Text>
              <Text style={styles.prefSubtitle}>
                Notify ahead of monthly due dates before rent becomes due
              </Text>
            </View>
            <Switch
              value={settings.upcomingReminderEnabled}
              disabled={saving || masterDisabled}
              onValueChange={(value) =>
                applySettingUpdate(
                  { upcomingReminderEnabled: value },
                  'Upcoming reminder preference updated.'
                )
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                settings.upcomingReminderEnabled && !masterDisabled
                  ? COLORS.secondaryEmerald
                  : COLORS.mutedText
              }
              accessibilityLabel="Upcoming Rent Reminders"
            />
          </View>

          <View style={styles.divider} />

          <View style={[styles.switchRow, masterDisabled ? styles.disabledRow : null]}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Due-Date Reminders</Text>
              <Text style={styles.prefSubtitle}>
                Notify on the scheduled rent due date when balance remains
              </Text>
            </View>
            <Switch
              value={settings.dueDateReminderEnabled}
              disabled={saving || masterDisabled}
              onValueChange={(value) =>
                applySettingUpdate(
                  { dueDateReminderEnabled: value },
                  'Due-date reminder preference updated.'
                )
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                settings.dueDateReminderEnabled && !masterDisabled
                  ? COLORS.secondaryEmerald
                  : COLORS.mutedText
              }
              accessibilityLabel="Due-Date Reminders"
            />
          </View>

          <View style={styles.divider} />

          <View style={[styles.switchRow, masterDisabled ? styles.disabledRow : null]}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Overdue Rent Alerts</Text>
              <Text style={styles.prefSubtitle}>
                Follow-up reminders when due date has passed with unpaid balance
              </Text>
            </View>
            <Switch
              value={settings.overdueReminderEnabled}
              disabled={saving || masterDisabled}
              onValueChange={(value) =>
                applySettingUpdate(
                  { overdueReminderEnabled: value },
                  'Overdue alert preference updated.'
                )
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                settings.overdueReminderEnabled && !masterDisabled
                  ? COLORS.secondaryEmerald
                  : COLORS.mutedText
              }
              accessibilityLabel="Overdue Rent Alerts"
            />
          </View>

          <View style={styles.divider} />

          <View style={[styles.switchRow, masterDisabled ? styles.disabledRow : null]}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Partial Payment Notifications</Text>
              <Text style={styles.prefSubtitle}>
                Confirm amount received &amp; remaining rent balance after partial payments
              </Text>
            </View>
            <Switch
              value={settings.partialPaymentNotificationEnabled}
              disabled={saving || masterDisabled}
              onValueChange={(value) =>
                applySettingUpdate(
                  { partialPaymentNotificationEnabled: value },
                  'Partial payment alert preference updated.'
                )
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                settings.partialPaymentNotificationEnabled && !masterDisabled
                  ? COLORS.secondaryEmerald
                  : COLORS.mutedText
              }
              accessibilityLabel="Partial Payment Notifications"
            />
          </View>

          <View style={styles.divider} />

          <View style={[styles.switchRow, masterDisabled ? styles.disabledRow : null]}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Notification Sound</Text>
              <Text style={styles.prefSubtitle}>
                Play Android notification sound for rent alert channels
              </Text>
            </View>
            <Switch
              value={settings.soundEnabled}
              disabled={saving || masterDisabled}
              onValueChange={(value) =>
                applySettingUpdate(
                  { soundEnabled: value },
                  'Notification sound preference updated.'
                )
              }
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                settings.soundEnabled && !masterDisabled
                  ? COLORS.secondaryEmerald
                  : COLORS.mutedText
              }
              accessibilityLabel="Notification Sound"
            />
          </View>
        </View>

        {/* Timing & Cadence Section */}
        <SectionHeader title="Schedule & Frequency" />
        <View style={styles.card}>
          <FilterChipRow
            label="Upcoming Reminder Before Due Date"
            options={REMINDER_DAY_OPTIONS}
            selectedValue={settings.reminderDaysBefore}
            onSelect={(value) =>
              applySettingUpdate(
                { reminderDaysBefore: value },
                `Upcoming reminders set to ${value} day(s) before due date.`
              )
            }
          />

          <FilterChipRow
            label="Overdue Reminder Frequency"
            options={OVERDUE_FREQUENCY_OPTIONS}
            selectedValue={settings.overdueFrequency}
            onSelect={(value) =>
              applySettingUpdate(
                { overdueFrequency: value },
                'Overdue reminder frequency updated.'
              )
            }
          />

          <FilterChipRow
            label="Preferred Local Alert Time"
            options={REMINDER_TIME_OPTIONS}
            selectedValue={settings.reminderTime}
            onSelect={(value) =>
              applySettingUpdate(
                { reminderTime: value },
                `Daily reminder time set to ${value}.`
              )
            }
            style={styles.lastChipGroup}
          />
        </View>

        {/* Quick Navigation & Local Limitations Note */}
        <View style={styles.footerActions}>
          <CustomButton
            title="Sync & Refresh Reminders Now"
            variant="primary"
            loading={saving}
            leftIcon={
              <Ionicons name="refresh-outline" size={18} color={COLORS.white} />
            }
            onPress={() => applySettingUpdate({}, 'All active rent reminders refreshed.')}
            fullWidth
            style={styles.actionBtn}
          />
          <CustomButton
            title="View Notification History"
            variant="outlined"
            leftIcon={
              <Ionicons name="notifications-outline" size={18} color={COLORS.primaryNavy} />
            }
            onPress={() => navigation?.navigate(STACK_ROUTES.NOTIFICATION_HISTORY)}
            fullWidth
          />
        </View>

        <View style={styles.infoNote}>
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={COLORS.secondaryText}
            style={styles.bannerIcon}
          />
          <Text style={styles.infoNoteText}>
            RentRoost schedules local on-device Android notifications only (no remote cloud push notifications are sent). Timely OS delivery depends on your device battery optimization settings.
          </Text>
        </View>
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
    paddingHorizontal: SPACING.LG,
    paddingTop: SPACING.LG,
    paddingBottom: SPACING.XXXL,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XL,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: RADIUS.card,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  feedbackText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADIUS.card,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  permissionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.MD,
  },
  permissionTitleWrap: {
    flex: 1,
  },
  permissionActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginTop: SPACING.MD,
  },
  permBtn: {
    alignSelf: 'flex-start',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
  },
  disabledRow: {
    opacity: 0.55,
  },
  switchText: {
    flex: 1,
    paddingRight: SPACING.MD,
  },
  prefTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    marginBottom: 2,
  },
  prefSubtitle: {
    ...TYPOGRAPHY.caption,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
    marginVertical: SPACING.SM,
  },
  lastChipGroup: {
    marginBottom: 0,
  },
  footerActions: {
    marginBottom: SPACING.LG,
  },
  actionBtn: {
    marginBottom: SPACING.MD,
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
  },
  infoNoteText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
    lineHeight: 18,
  },
});
