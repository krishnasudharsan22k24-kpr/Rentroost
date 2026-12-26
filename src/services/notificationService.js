import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { executeQuery } from '../database/databaseOperations';
import { TABLE_NAMES } from '../database/schema';
import {
  getNotificationSettings,
  getScheduledNotificationsByRentRecordId,
  markNotificationAsRead,
  markNotificationHistorySent,
  markScheduledHistoryCancelled,
  upsertNotificationHistory,
} from '../database/repositories/notificationRepository';
import { formatINR } from '../utils/formatters';
import { computeRentStatus, formatLocalDateISO } from '../utils/rentStatus';
import { isValidISODate } from '../utils/validators';

export const ANDROID_CHANNELS = {
  RENT_REMINDERS: 'rent_reminders',
  RENT_OVERDUE: 'rent_overdue',
  RENT_UPDATES: 'rent_updates',
};

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

let runtimeSoundEnabled = true;
let handlerConfigured = false;
let reconcileQueuePromise = Promise.resolve();

function roundCurrency(value = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function parseISODateParts(isoDate) {
  if (!isValidISODate(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map((part) => Number(part));
  return { year: y, month: m, day: d };
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays using local calendar arithmetic.
 * Safely crosses month lengths (28/29/30/31) and year boundaries.
 */
export function shiftLocalDateISO(isoDate, deltaDays = 0) {
  const parts = parseISODateParts(isoDate);
  if (!parts) return '';
  const shifted = new Date(
    parts.year,
    parts.month - 1,
    parts.day + Math.trunc(Number(deltaDays) || 0)
  );
  return formatLocalDateISO(shifted);
}

/**
 * Returns exact whole calendar days elapsed from earlierISO to laterISO.
 */
export function diffCalendarDays(laterISO, earlierISO) {
  const a = parseISODateParts(laterISO);
  const b = parseISODateParts(earlierISO);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 86400000);
}

/**
 * Builds a local Date instance at a configured HH:MM time for scheduling.
 */
export function buildLocalTriggerDate(isoDate, timeHHMM = '09:00') {
  const parts = parseISODateParts(isoDate);
  if (!parts) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(timeHHMM || '').trim());
  const hour = match ? Number(match[1]) : 9;
  const minute = match ? Number(match[2]) : 0;
  return new Date(parts.year, parts.month - 1, parts.day, hour, minute, 0, 0);
}

/**
 * Formats YYYY-MM-DD into natural day-month label (e.g., "5 January").
 */
export function formatNotificationReadableDate(isoDate) {
  const parts = parseISODateParts(isoDate);
  if (!parts) return String(isoDate || '');
  const monthName = FULL_MONTHS[parts.month - 1] || '';
  return `${parts.day} ${monthName}`.trim();
}

function getOverdueIntervalDays(frequency = 'every_3_days') {
  switch (String(frequency || '').toLowerCase()) {
    case 'every_day':
      return 1;
    case 'every_3_days':
      return 3;
    case 'every_7_days':
      return 7;
    case 'disabled':
    default:
      return 0;
  }
}

export function buildUpcomingReminderContent({
  tenantName = 'Tenant',
  propertyName = 'Property',
  flatNumber = '',
  expectedAmount = 0,
  outstandingBalance = 0,
  dueDate = '',
}) {
  const unitLabel = flatNumber ? `${propertyName} - ${flatNumber}` : propertyName;
  const readableDue = formatNotificationReadableDate(dueDate);
  const dueText = readableDue ? ` on ${readableDue}` : '';
  const outstanding = roundCurrency(outstandingBalance);
  const expected = roundCurrency(expectedAmount);
  const hasPartial = outstanding > 0 && outstanding < expected;

  return {
    title: 'Upcoming Rent Reminder',
    body: hasPartial
      ? `${tenantName}'s remaining rent of ${formatINR(outstanding)} (Monthly rent: ${formatINR(expected)}) for ${unitLabel} is due${dueText}.`
      : `${tenantName}'s rent of ${formatINR(outstanding)} for ${unitLabel} is due${dueText}.`,
  };
}

export function buildDueDateReminderContent({
  tenantName = 'Tenant',
  propertyName = 'Property',
  flatNumber = '',
  expectedAmount = 0,
  outstandingBalance = 0,
}) {
  const unitLabel = flatNumber ? `${propertyName} - ${flatNumber}` : propertyName;
  return {
    title: 'Rent Due Today',
    body: `${tenantName}'s rent payment of ${formatINR(expectedAmount)} for ${unitLabel} is due today. Outstanding: ${formatINR(outstandingBalance)}.`,
  };
}

export function buildOverdueAlertContent({
  tenantName = 'Tenant',
  propertyName = 'Property',
  flatNumber = '',
  outstandingBalance = 0,
}) {
  const unitLabel = flatNumber ? `${propertyName} - ${flatNumber}` : propertyName;
  return {
    title: 'Overdue Rent Alert',
    body: `${tenantName} has an outstanding rent balance of ${formatINR(outstandingBalance)} for ${unitLabel}.`,
  };
}

export function buildPartialPaymentContent({
  tenantName = 'Tenant',
  paidThisTransaction = 0,
  remainingBalance = 0,
}) {
  return {
    title: 'Partial Rent Payment',
    body: `${formatINR(paidThisTransaction)} received from ${tenantName}. Remaining rent: ${formatINR(remainingBalance)}.`,
  };
}

/**
 * Configures Expo Notifications foreground display behavior safely once and updates sound state.
 */
export function configureNotificationRuntime({ soundEnabled } = {}) {
  if (typeof soundEnabled === 'boolean') {
    runtimeSoundEnabled = soundEnabled;
  }

  if (
    !handlerConfigured &&
    typeof Notifications?.setNotificationHandler === 'function'
  ) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: runtimeSoundEnabled,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  }
}

/**
 * Creates or updates RentRoost Android notification channels.
 */
export async function ensureNotificationChannels(soundEnabled = true) {
  runtimeSoundEnabled = Boolean(soundEnabled);

  if (
    Platform.OS !== 'android' ||
    typeof Notifications?.setNotificationChannelAsync !== 'function'
  ) {
    return;
  }

  const highImportance = Notifications.AndroidImportance?.HIGH ?? 4;
  const defaultImportance = Notifications.AndroidImportance?.DEFAULT ?? 3;
  const soundSetting = soundEnabled ? 'default' : null;

  await Promise.all([
    Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.RENT_REMINDERS, {
      name: 'Rent Reminders',
      description: 'Upcoming and due-date rent reminders for tenants',
      importance: highImportance,
      sound: soundSetting,
      enableVibrate: true,
      showBadge: true,
    }),
    Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.RENT_OVERDUE, {
      name: 'Overdue Rent Alerts',
      description: 'Alerts for overdue monthly rent balances',
      importance: highImportance,
      sound: soundSetting,
      enableVibrate: true,
      showBadge: true,
    }),
    Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.RENT_UPDATES, {
      name: 'Payment Updates',
      description: 'Partial payment alerts and rent payment confirmations',
      importance: defaultImportance,
      sound: soundSetting,
      enableVibrate: true,
      showBadge: false,
    }),
  ]);
}

/**
 * Checks current OS notification permission status safely without throwing.
 */
export async function getNotificationPermissionStatus() {
  try {
    if (typeof Notifications?.getPermissionsAsync !== 'function') {
      return {
        granted: false,
        status: 'undetermined',
        canAskAgain: false,
        supported: false,
      };
    }

    const perms = await Notifications.getPermissionsAsync();
    const statusStr = String(perms?.status || 'undetermined').toLowerCase();
    const granted = Boolean(perms?.granted) || statusStr === 'granted';

    return {
      granted,
      status: granted ? 'granted' : statusStr,
      canAskAgain: perms?.canAskAgain !== false,
      supported: true,
    };
  } catch {
    return {
      granted: false,
      status: 'denied',
      canAskAgain: false,
      supported: false,
    };
  }
}

/**
 * Requests Android local notification permission cleanly.
 */
export async function requestNotificationPermissions() {
  try {
    const existing = await getNotificationPermissionStatus();
    if (existing.granted) {
      return existing;
    }

    if (typeof Notifications?.requestPermissionsAsync !== 'function') {
      return existing;
    }

    const requested = await Notifications.requestPermissionsAsync();
    const statusStr = String(requested?.status || 'denied').toLowerCase();
    const granted = Boolean(requested?.granted) || statusStr === 'granted';

    return {
      granted,
      status: granted ? 'granted' : statusStr,
      canAskAgain: requested?.canAskAgain !== false,
      supported: true,
    };
  } catch {
    return {
      granted: false,
      status: 'denied',
      canAskAgain: false,
      supported: false,
    };
  }
}

/**
 * Opens Android App Notification Settings when user has denied OS permissions.
 */
export async function openAndroidNotificationSettings() {
  try {
    if (typeof Linking?.openSettings === 'function') {
      await Linking.openSettings();
      return true;
    }
  } catch {
    // Non-fatal fallback
  }
  return false;
}

async function safeCancelOsNotification(identifier) {
  if (
    !identifier ||
    typeof Notifications?.cancelScheduledNotificationAsync !== 'function'
  ) {
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch {
    // Ignore missing OS notification errors
  }
}

/**
 * Cancels every scheduled OS notification tied to a specific rent record and updates SQLite status.
 */
export async function cancelRentRecordNotifications(rentRecordId) {
  if (!rentRecordId) return;

  const idsToCancel = new Set();

  try {
    const dbScheduled = await getScheduledNotificationsByRentRecordId(rentRecordId);
    for (const item of dbScheduled) {
      if (item.scheduledNotificationId) {
        idsToCancel.add(item.scheduledNotificationId);
      }
    }
  } catch {
    // Continue to OS query fallback
  }

  try {
    if (typeof Notifications?.getAllScheduledNotificationsAsync === 'function') {
      const osScheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const req of osScheduled || []) {
        const dataRentId = req?.content?.data?.rentRecordId;
        if (dataRentId === rentRecordId && req?.identifier) {
          idsToCancel.add(req.identifier);
        }
      }
    }
  } catch {
    // Non-fatal if OS scheduler unavailable
  }

  for (const id of idsToCancel) {
    await safeCancelOsNotification(id);
  }

  await markScheduledHistoryCancelled(rentRecordId);
}

/**
 * Cancels all scheduled rent notifications managed by RentRoost.
 */
export async function cancelAllScheduledRentNotifications() {
  const idsToCancel = new Set();

  try {
    const dbScheduled = await getScheduledNotificationsByRentRecordId();
    for (const item of dbScheduled) {
      if (item.scheduledNotificationId) {
        idsToCancel.add(item.scheduledNotificationId);
      }
    }
  } catch {
    // Ignore
  }

  try {
    if (typeof Notifications?.getAllScheduledNotificationsAsync === 'function') {
      const osScheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const req of osScheduled || []) {
        if (req?.identifier) {
          idsToCancel.add(req.identifier);
        }
      }
    }
  } catch {
    // Ignore
  }

  for (const id of idsToCancel) {
    await safeCancelOsNotification(id);
  }

  if (typeof Notifications?.cancelAllScheduledNotificationsAsync === 'function') {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // Ignore
    }
  }

  await markScheduledHistoryCancelled();
}

async function fetchRentRowsForReminders(rentRecordId = '') {
  const whereSql = rentRecordId ? 'WHERE pay.id = ?' : '';
  const params = rentRecordId ? [rentRecordId] : [];

  return executeQuery(
    `SELECT
       pay.id,
       pay.tenant_id,
       pay.agreement_id,
       pay.property_id,
       pay.flat_id,
       pay.billing_month,
       pay.rent_due,
       pay.due_date,
       t.full_name AS tenant_name,
       p.property_name,
       f.flat_number,
       a.status AS agreement_status,
       COALESCE((
         SELECT SUM(pt.amount)
         FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
         WHERE pt.payment_id = pay.id
       ), 0) AS tx_paid_total,
       pay.paid_amount
     FROM ${TABLE_NAMES.PAYMENTS} pay
     INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = pay.tenant_id
     INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
     INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
     LEFT JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = pay.agreement_id
     ${whereSql}
     ORDER BY date(pay.due_date) ASC;`,
    params
  );
}

async function fetchHistoryByDedupeKey(dedupeKey) {
  if (!dedupeKey) return null;
  const rows = await executeQuery(
    `SELECT * FROM ${TABLE_NAMES.NOTIFICATION_HISTORY} WHERE dedupe_key = ? LIMIT 1;`,
    [dedupeKey]
  );
  return rows[0] || null;
}

async function fetchLatestOverdueHistoryForRent(rentRecordId) {
  const rows = await executeQuery(
    `SELECT *
     FROM ${TABLE_NAMES.NOTIFICATION_HISTORY}
     WHERE rent_record_id = ?
       AND LOWER(notification_type) = 'overdue'
       AND LOWER(status) IN ('sent', 'in_app_only')
     ORDER BY datetime(COALESCE(sent_at, scheduled_at, created_at)) DESC
     LIMIT 1;`,
    [rentRecordId]
  );
  return rows[0] || null;
}

async function hasSentOrInAppUpcomingForDueDate(rentRecordId) {
  const rows = await executeQuery(
    `SELECT id
     FROM ${TABLE_NAMES.NOTIFICATION_HISTORY}
     WHERE rent_record_id = ?
       AND LOWER(notification_type) = 'upcoming'
       AND LOWER(status) IN ('sent', 'in_app_only')
     LIMIT 1;`,
    [rentRecordId]
  );
  return rows.length > 0;
}

async function dispatchOrScheduleReminder({
  dedupeKey,
  identifier,
  title,
  body,
  notificationType,
  tenantId,
  rentRecordId,
  agreementId = null,
  tenantName,
  propertyName,
  flatNumber,
  channelId,
  triggerDate,
  immediate = false,
  permissionGranted = false,
  soundEnabled = true,
  nowIso,
  dataExtra = {},
}) {
  const existing = await fetchHistoryByDedupeKey(dedupeKey);
  if (
    existing &&
    (String(existing.status).toLowerCase() === 'sent' ||
      (immediate && String(existing.status).toLowerCase() === 'in_app_only'))
  ) {
    return { action: 'skipped_existing', entry: existing };
  }

  const dataPayload = {
    rentRecordId,
    agreementId,
    tenantId,
    notificationType,
    dedupeKey,
    targetScreen: rentRecordId ? 'PaymentDetails' : 'TenantDetails',
    ...dataExtra,
  };

  const targetIso = triggerDate ? triggerDate.toISOString() : nowIso;

  if (!permissionGranted) {
    const saved = await upsertNotificationHistory({
      dedupeKey,
      title,
      message: body,
      notificationType,
      tenantId,
      rentRecordId,
      agreementId,
      tenantName,
      propertyName,
      flatNumber,
      scheduledNotificationId: null,
      scheduledAt: targetIso,
      sentAt: immediate ? nowIso : null,
      status: immediate ? 'in_app_only' : 'in_app_only',
      readStatus: false,
    });
    return { action: 'in_app_only', entry: saved };
  }

  let scheduledOsId = identifier;
  const canSchedule = typeof Notifications?.scheduleNotificationAsync === 'function';

  if (canSchedule) {
    try {
      const triggerConfig = immediate
        ? null
        : {
            type: Notifications.SchedulableTriggerInputTypes?.DATE ?? 'date',
            date: triggerDate,
            channelId,
          };

      const osResultId = await Notifications.scheduleNotificationAsync({
        identifier,
        content: {
          title,
          body,
          data: dataPayload,
          sound: soundEnabled ? 'default' : false,
        },
        trigger: triggerConfig,
      });
      if (osResultId) {
        scheduledOsId = osResultId;
      }
    } catch {
      const savedFallback = await upsertNotificationHistory({
        dedupeKey,
        title,
        message: body,
        notificationType,
        tenantId,
        rentRecordId,
        tenantName,
        propertyName,
        flatNumber,
        scheduledNotificationId: null,
        scheduledAt: targetIso,
        sentAt: immediate ? nowIso : null,
        status: 'in_app_only',
        readStatus: false,
        agreementId,
      });
      return { action: 'in_app_fallback', entry: savedFallback };
    }
  }

  const saved = await upsertNotificationHistory({
    dedupeKey,
    title,
    message: body,
    notificationType,
    tenantId,
    rentRecordId,
    agreementId,
    tenantName,
    propertyName,
    flatNumber,
    scheduledNotificationId: immediate ? null : scheduledOsId,
    scheduledAt: targetIso,
    sentAt: immediate ? nowIso : null,
    status: immediate ? 'sent' : 'scheduled',
    readStatus: false,
  });

  return { action: immediate ? 'sent' : 'scheduled', entry: saved };
}

/**
 * Reconciles 30-day & 7-day lease expiry reminders for active agreements when agreement
 * expiry alerts are enabled in notification settings, avoiding duplicates cleanly.
 */
export async function reconcileLeaseExpiryReminders({
  referenceNow = new Date(),
  triggerTodayImmediate = true,
} = {}) {
  const nowDate =
    referenceNow instanceof Date && !Number.isNaN(referenceNow.getTime())
      ? referenceNow
      : new Date();
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();
  const todayISO = formatLocalDateISO(nowDate);

  const settings = await getNotificationSettings();
  if (!settings.notificationsEnabled || !settings.agreementExpiryAlerts) {
    return { skipped: true, scheduledCount: 0, sentCount: 0, inAppCount: 0 };
  }

  const permission = await getNotificationPermissionStatus();
  const agreements = await executeQuery(
    `SELECT
       a.id,
       a.agreement_number,
       a.tenant_id,
       a.end_date,
       a.status,
       t.full_name AS tenant_name,
       t.status AS tenant_status,
       p.property_name,
       f.flat_number
     FROM ${TABLE_NAMES.AGREEMENTS} a
     INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = a.tenant_id
     INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = a.property_id
     INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
     WHERE LOWER(COALESCE(a.status, 'active')) != 'terminated'
       AND LOWER(COALESCE(t.status, 'active')) IN ('active', 'upcoming', 'notice_period');`
  );

  let scheduledCount = 0;
  let sentCount = 0;
  let inAppCount = 0;

  for (const ag of agreements) {
    if (!isValidISODate(ag.end_date)) continue;
    const daysLeft = diffCalendarDays(ag.end_date, todayISO);
    if (daysLeft < 0 || daysLeft > 90) continue;

    const unitLabel = ag.flat_number
      ? `${ag.property_name} - Flat ${ag.flat_number}`
      : ag.property_name || 'Property';
    const leaseReadableEnd = formatNotificationReadableDate(ag.end_date);

    // Trigger immediate reminder for agreements already inside the 30-day window
    if (daysLeft <= 30 && triggerTodayImmediate) {
      const res = await dispatchOrScheduleReminder({
        dedupeKey: `lease_expiry:${ag.id}:30d:${ag.end_date}`,
        identifier: `rr_lease_30d_${ag.id}_${ag.end_date}`,
        title: 'Lease Expiring Soon',
        body: `${ag.tenant_name}'s rental agreement (${ag.agreement_number || 'Lease'}) for ${unitLabel} expires on ${leaseReadableEnd} (${daysLeft} days left).`,
        notificationType: 'lease_expiry',
        tenantId: ag.tenant_id,
        rentRecordId: null,
        agreementId: ag.id,
        tenantName: ag.tenant_name || 'Tenant',
        propertyName: ag.property_name || 'Property',
        flatNumber: ag.flat_number || '',
        channelId: ANDROID_CHANNELS.RENT_UPDATES,
        triggerDate: nowDate,
        immediate: true,
        permissionGranted: permission.granted,
        soundEnabled: settings.soundEnabled,
        nowIso,
        dataExtra: { endDate: ag.end_date, daysRemaining: daysLeft },
      });
      if (res.action === 'sent') sentCount += 1;
      else if (res.action === 'in_app_only' || res.action === 'in_app_fallback') inAppCount += 1;
    } else if (daysLeft > 30) {
      const future30DateISO = shiftLocalDateISO(ag.end_date, -30);
      const futureTrigger = buildLocalTriggerDate(future30DateISO, settings.reminderTime);
      if (futureTrigger && futureTrigger.getTime() > nowMs) {
        const res = await dispatchOrScheduleReminder({
          dedupeKey: `lease_expiry:${ag.id}:30d:${ag.end_date}`,
          identifier: `rr_lease_30d_${ag.id}_${ag.end_date}`,
          title: 'Lease Expiring in 30 Days',
          body: `${ag.tenant_name}'s rental agreement for ${unitLabel} ends on ${leaseReadableEnd}.`,
          notificationType: 'lease_expiry',
          tenantId: ag.tenant_id,
          rentRecordId: null,
          agreementId: ag.id,
          tenantName: ag.tenant_name || 'Tenant',
          propertyName: ag.property_name || 'Property',
          flatNumber: ag.flat_number || '',
          channelId: ANDROID_CHANNELS.RENT_UPDATES,
          triggerDate: futureTrigger,
          immediate: false,
          permissionGranted: permission.granted,
          soundEnabled: settings.soundEnabled,
          nowIso,
          dataExtra: { endDate: ag.end_date },
        });
        if (res.action === 'scheduled') scheduledCount += 1;
        else if (res.action === 'in_app_only' || res.action === 'in_app_fallback') inAppCount += 1;
      }
    }
  }

  return { skipped: false, scheduledCount, sentCount, inAppCount };
}

async function runReconcileInternal({
  rentRecordId = '',
  referenceNow = new Date(),
  triggerTodayImmediate = true,
} = {}) {
  const nowDate =
    referenceNow instanceof Date && !Number.isNaN(referenceNow.getTime())
      ? referenceNow
      : new Date();
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();
  const todayISO = formatLocalDateISO(nowDate);

  const settings = await getNotificationSettings();
  configureNotificationRuntime({ soundEnabled: settings.soundEnabled });
  await ensureNotificationChannels(settings.soundEnabled);

  if (!settings.notificationsEnabled) {
    if (rentRecordId) {
      await cancelRentRecordNotifications(rentRecordId);
    } else {
      await cancelAllScheduledRentNotifications();
    }
    return {
      notificationsEnabled: false,
      permissionGranted: false,
      processedCount: 0,
      scheduledCount: 0,
      sentCount: 0,
      cancelledCount: 1,
    };
  }

  const permission = await getNotificationPermissionStatus();
  const rows = await fetchRentRowsForReminders(rentRecordId);

  let scheduledCount = 0;
  let sentCount = 0;
  let inAppCount = 0;
  let cancelledCount = 0;

  for (const row of rows) {
    const expectedAmount = roundCurrency(row.rent_due);
    const txPaid = roundCurrency(row.tx_paid_total);
    const paidAmount = txPaid > 0 ? txPaid : roundCurrency(row.paid_amount);
    const computed = computeRentStatus(
      { expectedAmount, paidAmount, dueDate: row.due_date },
      todayISO
    );

    // Clear prior pending scheduled reminders for this record before rebuilding
    await cancelRentRecordNotifications(row.id);

    // Paid in full -> ensure zero active reminders remain
    if (computed.outstandingBalance <= 0) {
      cancelledCount += 1;
      continue;
    }

    const baseInfo = {
      tenantName: row.tenant_name || 'Tenant',
      propertyName: row.property_name || 'Property',
      flatNumber: row.flat_number || '',
      expectedAmount,
      outstandingBalance: computed.outstandingBalance,
      dueDate: row.due_date,
    };

    // 1. UPCOMING RENT REMINDER
    if (
      settings.upcomingReminderEnabled &&
      isValidISODate(row.due_date) &&
      todayISO < row.due_date
    ) {
      const upcomingDateISO = shiftLocalDateISO(
        row.due_date,
        -settings.reminderDaysBefore
      );
      const upcomingTriggerDate = buildLocalTriggerDate(
        upcomingDateISO,
        settings.reminderTime
      );
      const content = buildUpcomingReminderContent(baseInfo);

      if (upcomingTriggerDate && upcomingTriggerDate.getTime() > nowMs) {
        const res = await dispatchOrScheduleReminder({
          dedupeKey: `upcoming:${row.id}:${upcomingDateISO}`,
          identifier: `rr_upcoming_${row.id}_${upcomingDateISO}`,
          title: content.title,
          body: content.body,
          notificationType: 'upcoming',
          tenantId: row.tenant_id,
          rentRecordId: row.id,
          tenantName: baseInfo.tenantName,
          propertyName: baseInfo.propertyName,
          flatNumber: baseInfo.flatNumber,
          channelId: ANDROID_CHANNELS.RENT_REMINDERS,
          triggerDate: upcomingTriggerDate,
          immediate: false,
          permissionGranted: permission.granted,
          soundEnabled: settings.soundEnabled,
          nowIso,
          dataExtra: { dueDate: row.due_date, billingMonth: row.billing_month },
        });
        if (res.action === 'scheduled') scheduledCount += 1;
        else if (res.action === 'in_app_only' || res.action === 'in_app_fallback')
          inAppCount += 1;
      } else if (
        triggerTodayImmediate &&
        upcomingDateISO <= todayISO &&
        todayISO < row.due_date
      ) {
        const alreadyAlerted = await hasSentOrInAppUpcomingForDueDate(row.id);
        if (!alreadyAlerted) {
          const res = await dispatchOrScheduleReminder({
            dedupeKey: `upcoming:${row.id}:${upcomingDateISO}`,
            identifier: `rr_upcoming_${row.id}_${todayISO}`,
            title: content.title,
            body: content.body,
            notificationType: 'upcoming',
            tenantId: row.tenant_id,
            rentRecordId: row.id,
            tenantName: baseInfo.tenantName,
            propertyName: baseInfo.propertyName,
            flatNumber: baseInfo.flatNumber,
            channelId: ANDROID_CHANNELS.RENT_REMINDERS,
            triggerDate: nowDate,
            immediate: true,
            permissionGranted: permission.granted,
            soundEnabled: settings.soundEnabled,
            nowIso,
            dataExtra: { dueDate: row.due_date, billingMonth: row.billing_month },
          });
          if (res.action === 'sent') sentCount += 1;
          else if (res.action === 'in_app_only' || res.action === 'in_app_fallback')
            inAppCount += 1;
        }
      }
    }

    // 2. DUE-DATE REMINDER
    if (
      settings.dueDateReminderEnabled &&
      isValidISODate(row.due_date) &&
      todayISO <= row.due_date
    ) {
      const dueTriggerDate = buildLocalTriggerDate(row.due_date, settings.reminderTime);
      const content = buildDueDateReminderContent(baseInfo);

      if (dueTriggerDate && dueTriggerDate.getTime() > nowMs) {
        const res = await dispatchOrScheduleReminder({
          dedupeKey: `due_date:${row.id}:${row.due_date}`,
          identifier: `rr_due_${row.id}_${row.due_date}`,
          title: content.title,
          body: content.body,
          notificationType: 'due_date',
          tenantId: row.tenant_id,
          rentRecordId: row.id,
          tenantName: baseInfo.tenantName,
          propertyName: baseInfo.propertyName,
          flatNumber: baseInfo.flatNumber,
          channelId: ANDROID_CHANNELS.RENT_REMINDERS,
          triggerDate: dueTriggerDate,
          immediate: false,
          permissionGranted: permission.granted,
          soundEnabled: settings.soundEnabled,
          nowIso,
          dataExtra: { dueDate: row.due_date, billingMonth: row.billing_month },
        });
        if (res.action === 'scheduled') scheduledCount += 1;
        else if (res.action === 'in_app_only' || res.action === 'in_app_fallback')
          inAppCount += 1;
      } else if (triggerTodayImmediate && row.due_date === todayISO) {
        const res = await dispatchOrScheduleReminder({
          dedupeKey: `due_date:${row.id}:${row.due_date}`,
          identifier: `rr_due_${row.id}_${row.due_date}`,
          title: content.title,
          body: content.body,
          notificationType: 'due_date',
          tenantId: row.tenant_id,
          rentRecordId: row.id,
          tenantName: baseInfo.tenantName,
          propertyName: baseInfo.propertyName,
          flatNumber: baseInfo.flatNumber,
          channelId: ANDROID_CHANNELS.RENT_REMINDERS,
          triggerDate: nowDate,
          immediate: true,
          permissionGranted: permission.granted,
          soundEnabled: settings.soundEnabled,
          nowIso,
          dataExtra: { dueDate: row.due_date, billingMonth: row.billing_month },
        });
        if (res.action === 'sent') sentCount += 1;
        else if (res.action === 'in_app_only' || res.action === 'in_app_fallback')
          inAppCount += 1;
      }
    }

    // 3. OVERDUE RENT REMINDERS
    const stepDays = getOverdueIntervalDays(settings.overdueFrequency);
    if (settings.overdueReminderEnabled && stepDays > 0 && isValidISODate(row.due_date)) {
      const content = buildOverdueAlertContent(baseInfo);
      let nextOverdueDateISO = shiftLocalDateISO(row.due_date, 1);

      if (todayISO > row.due_date) {
        const latestOverdue = await fetchLatestOverdueHistoryForRent(row.id);
        const lastAlertISO = latestOverdue
          ? formatLocalDateISO(
              new Date(latestOverdue.sent_at || latestOverdue.scheduled_at || nowIso)
            )
          : '';
        const daysSinceLast = lastAlertISO
          ? diffCalendarDays(todayISO, lastAlertISO)
          : stepDays;

        const shouldAlertNow = !latestOverdue || daysSinceLast >= stepDays;

        if (shouldAlertNow && triggerTodayImmediate) {
          const res = await dispatchOrScheduleReminder({
            dedupeKey: `overdue:${row.id}:${row.due_date}:${todayISO}`,
            identifier: `rr_overdue_${row.id}_${todayISO}`,
            title: content.title,
            body: content.body,
            notificationType: 'overdue',
            tenantId: row.tenant_id,
            rentRecordId: row.id,
            tenantName: baseInfo.tenantName,
            propertyName: baseInfo.propertyName,
            flatNumber: baseInfo.flatNumber,
            channelId: ANDROID_CHANNELS.RENT_OVERDUE,
            triggerDate: nowDate,
            immediate: true,
            permissionGranted: permission.granted,
            soundEnabled: settings.soundEnabled,
            nowIso,
            dataExtra: { dueDate: row.due_date, billingMonth: row.billing_month },
          });
          if (res.action === 'sent') sentCount += 1;
          else if (res.action === 'in_app_only' || res.action === 'in_app_fallback')
            inAppCount += 1;

          nextOverdueDateISO = shiftLocalDateISO(todayISO, stepDays);
        } else if (lastAlertISO) {
          nextOverdueDateISO = shiftLocalDateISO(lastAlertISO, stepDays);
          if (nextOverdueDateISO <= todayISO) {
            nextOverdueDateISO = shiftLocalDateISO(todayISO, stepDays);
          }
        }
      }

      const nextOverdueTriggerDate = buildLocalTriggerDate(
        nextOverdueDateISO,
        settings.reminderTime
      );
      if (nextOverdueTriggerDate && nextOverdueTriggerDate.getTime() > nowMs) {
        const res = await dispatchOrScheduleReminder({
          dedupeKey: `overdue:${row.id}:${row.due_date}:${nextOverdueDateISO}`,
          identifier: `rr_overdue_${row.id}_${nextOverdueDateISO}`,
          title: content.title,
          body: content.body,
          notificationType: 'overdue',
          tenantId: row.tenant_id,
          rentRecordId: row.id,
          tenantName: baseInfo.tenantName,
          propertyName: baseInfo.propertyName,
          flatNumber: baseInfo.flatNumber,
          channelId: ANDROID_CHANNELS.RENT_OVERDUE,
          triggerDate: nextOverdueTriggerDate,
          immediate: false,
          permissionGranted: permission.granted,
          soundEnabled: settings.soundEnabled,
          nowIso,
          dataExtra: { dueDate: row.due_date, billingMonth: row.billing_month },
        });
        if (res.action === 'scheduled') scheduledCount += 1;
        else if (res.action === 'in_app_only' || res.action === 'in_app_fallback')
          inAppCount += 1;
      }
    }
  }

  const leaseSummary = !rentRecordId
    ? await reconcileLeaseExpiryReminders({ referenceNow: nowDate, triggerTodayImmediate })
    : { scheduledCount: 0, sentCount: 0, inAppCount: 0 };

  return {
    notificationsEnabled: true,
    permissionGranted: permission.granted,
    processedCount: rows.length,
    scheduledCount: scheduledCount + (leaseSummary?.scheduledCount || 0),
    sentCount: sentCount + (leaseSummary?.sentCount || 0),
    inAppCount: inAppCount + (leaseSummary?.inAppCount || 0),
    cancelledCount,
  };
}

/**
 * Serialized reconciliation entry point preventing concurrent duplicate scheduling races.
 */
export function reconcileRentReminders(options = {}) {
  const next = reconcileQueuePromise
    .catch(() => {})
    .then(() => runReconcileInternal(options));
  reconcileQueuePromise = next.catch(() => {});
  return next;
}

/**
 * Sends a partial payment alert when balance remains and updates reminders for the remaining amount;
 * cancels all obsolete reminders automatically when paid in full.
 */
export async function notifyPartialPayment({
  rentRecord,
  transaction,
  referenceNow = new Date(),
} = {}) {
  if (!rentRecord?.id) {
    return null;
  }

  const nowDate =
    referenceNow instanceof Date && !Number.isNaN(referenceNow.getTime())
      ? referenceNow
      : new Date();
  const nowIso = nowDate.toISOString();

  // Always cancel prior reminders quoting old expected/remaining rent first
  await cancelRentRecordNotifications(rentRecord.id);

  const outstanding = roundCurrency(rentRecord.outstandingBalance);
  if (outstanding <= 0) {
    return {
      action: 'cancelled_paid_in_full',
      rentRecordId: rentRecord.id,
    };
  }

  const settings = await getNotificationSettings();
  configureNotificationRuntime({ soundEnabled: settings.soundEnabled });
  await ensureNotificationChannels(settings.soundEnabled);

  let partialResult = null;
  if (
    settings.notificationsEnabled &&
    settings.partialPaymentNotificationEnabled &&
    transaction
  ) {
    const permission = await getNotificationPermissionStatus();
    const content = buildPartialPaymentContent({
      tenantName: rentRecord.tenantName || 'Tenant',
      paidThisTransaction: roundCurrency(transaction.amount),
      remainingBalance: outstanding,
    });

    partialResult = await dispatchOrScheduleReminder({
      dedupeKey: `partial_payment:${rentRecord.id}:${transaction.id || nowIso}`,
      identifier: `rr_partial_${transaction.id || rentRecord.id}`,
      title: content.title,
      body: content.body,
      notificationType: 'partial_payment',
      tenantId: rentRecord.tenantId,
      rentRecordId: rentRecord.id,
      tenantName: rentRecord.tenantName || 'Tenant',
      propertyName: rentRecord.propertyName || 'Property',
      flatNumber: rentRecord.flatNumber || '',
      channelId: ANDROID_CHANNELS.RENT_UPDATES,
      triggerDate: nowDate,
      immediate: true,
      permissionGranted: permission.granted,
      soundEnabled: settings.soundEnabled,
      nowIso,
      dataExtra: {
        transactionId: transaction.id,
        remainingBalance: outstanding,
      },
    });
  }

  // Re-schedule future due/overdue reminders strictly for remaining balance
  await reconcileRentReminders({
    rentRecordId: rentRecord.id,
    referenceNow: nowDate,
    triggerTodayImmediate: false,
  });

  return partialResult;
}

/**
 * Syncs notification delivery/read metadata when a notification arrives or is tapped by the user.
 */
export async function syncNotificationInteraction(notificationOrResponse, { markRead = false } = {}) {
  try {
    const request =
      notificationOrResponse?.notification?.request ||
      notificationOrResponse?.request ||
      null;
    const identifier = request?.identifier || '';
    const data = request?.content?.data || {};
    const key = data?.dedupeKey || '';

    if (identifier) {
      await markNotificationHistorySent(identifier);
    } else if (key) {
      const existing = await fetchHistoryByDedupeKey(key);
      if (existing?.id) {
        await markNotificationHistorySent(existing.id);
      }
    }

    if (markRead) {
      if (identifier) {
        await markNotificationAsRead(identifier);
      } else if (key) {
        const existing = await fetchHistoryByDedupeKey(key);
        if (existing?.id) {
          await markNotificationAsRead(existing.id);
        }
      }
    }

    return data;
  } catch {
    return null;
  }
}
