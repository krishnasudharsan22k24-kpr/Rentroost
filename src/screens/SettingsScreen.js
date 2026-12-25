import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  FilterChipRow,
  Header,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  ANDROID_PACKAGE_ID,
  APP_DISPLAY_NAME,
  APP_VERSION,
  CURRENCY,
} from '../constants/appConfig';
import {
  getDefaultRentDueDay,
  getNotificationSettings,
  setDefaultRentDueDay,
  updateNotificationSettings,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { reconcileRentReminders } from '../services/notificationService';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const DUE_DAY_OPTIONS = ['1st', '5th', '7th', '10th'];

/**
 * Application settings hub providing Landlord Profile access, INR preferences,
 * notification toggles, module links, and pre-SQLite backup/restore interfaces.
 */
export default function SettingsScreen({ navigation }) {
  const [dueDay, setDueDay] = useState('5th');
  const [rentRemindersEnabled, setRentRemindersEnabled] = useState(true);
  const [expiryAlertsEnabled, setExpiryAlertsEnabled] = useState(true);
  const [backupNotice, setBackupNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      getDefaultRentDueDay(),
      getNotificationSettings().catch(() => null),
    ])
      .then(([day, notifSettings]) => {
        if (!active) return;
        const matched = DUE_DAY_OPTIONS.find((opt) => parseInt(opt, 10) === day);
        if (matched) setDueDay(matched);
        if (notifSettings) {
          setRentRemindersEnabled(Boolean(notifSettings.notificationsEnabled));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSelectDueDay = (opt) => {
    setDueDay(opt);
    setDefaultRentDueDay(opt).catch(() => {});
  };

  const handleToggleRentReminders = (value) => {
    setRentRemindersEnabled(value);
    updateNotificationSettings({ notificationsEnabled: value })
      .then(() => reconcileRentReminders())
      .catch(() => {});
  };

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const goTo = (routeName) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Settings"
        subtitle="Preferences & Landlord Profile"
        showBack
        onBackPress={handleBack}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Landlord Profile */}
        <SectionHeader title="Landlord Profile" />
        <TouchableOpacity
          style={styles.profileCard}
          onPress={() => goTo(STACK_ROUTES.LANDLORD_PROFILE)}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Open Landlord Profile"
        >
          <View style={styles.iconBox}>
            <Ionicons name="person-circle-outline" size={24} color={COLORS.primaryNavy} />
          </View>
          <View style={styles.linkBody}>
            <Text style={styles.linkTitle}>Landlord Profile</Text>
            <Text style={styles.linkSubtitle}>
              Configure name, phone, email, and business details
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
        </TouchableOpacity>

        {/* Application & Currency Preferences */}
        <SectionHeader title="Application Preferences" />
        <View style={styles.card}>
          <View style={styles.prefRow}>
            <View>
              <Text style={styles.prefTitle}>Currency Settings</Text>
              <Text style={styles.prefSubtitle}>
                Indian Rupee ({CURRENCY.code} {CURRENCY.symbol})
              </Text>
            </View>
            <StatusBadge status="Active" label={`${CURRENCY.symbol} ${CURRENCY.code}`} size="sm" />
          </View>

          <View style={styles.divider} />

          <FilterChipRow
            label="Rent Due Date Preference (Monthly)"
            options={DUE_DAY_OPTIONS}
            selectedValue={dueDay}
            onSelect={handleSelectDueDay}
            style={styles.dueDateRow}
          />
        </View>

        {/* Notification Preferences */}
        <SectionHeader title="Notification Preferences" />
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Rent Due Reminders</Text>
              <Text style={styles.prefSubtitle}>
                Local alerts before monthly rent due date
              </Text>
            </View>
            <Switch
              value={rentRemindersEnabled}
              onValueChange={handleToggleRentReminders}
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                rentRemindersEnabled ? COLORS.secondaryEmerald : COLORS.mutedText
              }
              accessibilityLabel="Toggle Rent Due Reminders"
            />
          </View>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.moduleRow}
            onPress={() => goTo(STACK_ROUTES.NOTIFICATION_SETTINGS)}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel="Open Notification Settings"
          >
            <View style={styles.smallIconBox}>
              <Ionicons name="options-outline" size={18} color={COLORS.primaryNavy} />
            </View>
            <View style={styles.linkBody}>
              <Text style={styles.linkTitle}>Reminder Schedule &amp; Alerts</Text>
              <Text style={styles.linkSubtitle}>
                Upcoming days, overdue frequency, sound &amp; permissions
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.moduleRow}
            onPress={() => goTo(STACK_ROUTES.NOTIFICATION_HISTORY)}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel="Open Notification History"
          >
            <View style={styles.smallIconBox}>
              <Ionicons name="notifications-outline" size={18} color={COLORS.primaryNavy} />
            </View>
            <View style={styles.linkBody}>
              <Text style={styles.linkTitle}>Notification History</Text>
              <Text style={styles.linkSubtitle}>
                Sent, scheduled &amp; unread rent reminders
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
          </TouchableOpacity>

          <View style={styles.divider} />

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.prefTitle}>Agreement Expiry Alerts</Text>
              <Text style={styles.prefSubtitle}>
                Notify ahead of rental lease end dates
              </Text>
            </View>
            <Switch
              value={expiryAlertsEnabled}
              onValueChange={setExpiryAlertsEnabled}
              trackColor={{ false: COLORS.border, true: COLORS.secondaryEmeraldSoft }}
              thumbColor={
                expiryAlertsEnabled ? COLORS.secondaryEmerald : COLORS.mutedText
              }
              accessibilityLabel="Toggle Agreement Expiry Alerts"
            />
          </View>
        </View>

        {/* Management Shortcuts */}
        <SectionHeader title="Rental Records & Ledgers" />
        <View style={styles.card}>
          {[
            {
              title: 'Rent Receipt Archive',
              subtitle: 'Generated PDF rent receipts & sharing',
              icon: 'document-attach-outline',
              route: STACK_ROUTES.RECEIPT_HISTORY,
            },
            {
              title: 'Rental Agreements',
              subtitle: 'Lease durations & PDF contracts',
              icon: 'document-text-outline',
              route: STACK_ROUTES.AGREEMENTS,
            },
            {
              title: 'Security Deposits',
              subtitle: 'Held deposits & settlement refunds',
              icon: 'shield-checkmark-outline',
              route: STACK_ROUTES.DEPOSITS,
            },
            {
              title: 'Maintenance Requests',
              subtitle: 'Repairs, plumbers & service tracking',
              icon: 'construct-outline',
              route: STACK_ROUTES.MAINTENANCE,
            },
            {
              title: 'Property Expenses',
              subtitle: 'Upkeep, electricity & repair bills',
              icon: 'receipt-outline',
              route: STACK_ROUTES.EXPENSES,
            },
          ].map((item, idx, arr) => (
            <View key={item.route}>
              <TouchableOpacity
                style={styles.moduleRow}
                onPress={() => goTo(item.route)}
                activeOpacity={0.78}
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.title}`}
              >
                <View style={styles.smallIconBox}>
                  <Ionicons name={item.icon} size={18} color={COLORS.primaryNavy} />
                </View>
                <View style={styles.linkBody}>
                  <Text style={styles.linkTitle}>{item.title}</Text>
                  <Text style={styles.linkSubtitle}>{item.subtitle}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.secondaryText} />
              </TouchableOpacity>
              {idx < arr.length - 1 ? <View style={styles.divider} /> : null}
            </View>
          ))}
        </View>

        {/* Data Backup & Restore */}
        <SectionHeader title="Data Backup & Restore" />
        <View style={styles.card}>
          <Text style={styles.backupBody}>
            Export or restore your local RentRoost SQLite database. Backup and restore
            operations will be activated after SQLite integration.
          </Text>

          {backupNotice ? (
            <View style={styles.noticeBox}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={COLORS.primaryNavy}
                style={styles.noticeIcon}
              />
              <Text style={styles.noticeText}>{backupNotice}</Text>
            </View>
          ) : null}

          <View style={styles.backupRow}>
            <CustomButton
              title="Data Backup"
              variant="primary"
              leftIcon={<Ionicons name="cloud-upload-outline" size={17} color={COLORS.white} />}
              onPress={() =>
                setBackupNotice(
                  'Data Backup UI verified. SQLite export will be enabled in database milestones.'
                )
              }
              style={styles.halfBtn}
            />
            <CustomButton
              title="Data Restore"
              variant="outlined"
              leftIcon={
                <Ionicons
                  name="cloud-download-outline"
                  size={17}
                  color={COLORS.primaryNavy}
                />
              }
              onPress={() =>
                setBackupNotice(
                  'Data Restore UI verified. SQLite import will be enabled in database milestones.'
                )
              }
              style={styles.halfBtn}
            />
          </View>
        </View>

        {/* About RentRoost */}
        <SectionHeader title="About RentRoost" />
        <View style={styles.card}>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Application</Text>
            <Text style={styles.aboutValue}>{APP_DISPLAY_NAME}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Version</Text>
            <Text style={styles.aboutValue}>v{APP_VERSION}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Android Package</Text>
            <Text style={styles.aboutValue}>{ANDROID_PACKAGE_ID}</Text>
          </View>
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
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  profileCard: {
    ...COMPONENT_STYLES.whiteCard,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
    marginBottom: SPACING.XXL,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.MD,
  },
  linkBody: {
    flex: 1,
  },
  linkTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  linkSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: SPACING.MD,
    gap: SPACING.MD,
  },
  prefTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
  },
  prefSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  dueDateRow: {
    marginTop: SPACING.MD,
    marginBottom: 0,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  switchText: {
    flex: 1,
  },
  moduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.SM + 2,
  },
  backupBody: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  noticeIcon: {
    marginRight: SPACING.SM,
  },
  noticeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
  backupRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfBtn: {
    flex: 1,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
  },
  aboutLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  aboutValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
});
