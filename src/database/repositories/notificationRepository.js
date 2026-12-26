import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';

export const DEFAULT_SETTINGS_ID = 'default';

export const VALID_REMINDER_DAYS = [1, 3, 5, 7];
export const VALID_OVERDUE_FREQUENCIES = [
  'every_day',
  'every_3_days',
  'every_7_days',
  'disabled',
];

export const DEFAULT_NOTIFICATION_SETTINGS = {
  id: DEFAULT_SETTINGS_ID,
  notificationsEnabled: true,
  upcomingReminderEnabled: true,
  dueDateReminderEnabled: true,
  overdueReminderEnabled: true,
  partialPaymentNotificationEnabled: true,
  agreementExpiryAlerts: true,
  reminderDaysBefore: 3,
  overdueFrequency: 'every_3_days',
  reminderTime: '09:00',
  soundEnabled: true,
  updatedAt: '',
};

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function toBoolInt(val) {
  return val ? 1 : 0;
}

function normalizeReminderTime(value = '09:00') {
  const trimmed = String(value || '').trim();
  if (TIME_HHMM_REGEX.test(trimmed)) {
    return trimmed;
  }
  return '09:00';
}

function normalizeReminderDays(value = 3) {
  const num = Number(value);
  return VALID_REMINDER_DAYS.includes(num) ? num : 3;
}

function normalizeOverdueFrequency(value = 'every_3_days') {
  const lower = String(value || 'every_3_days').trim().toLowerCase();
  return VALID_OVERDUE_FREQUENCIES.includes(lower) ? lower : 'every_3_days';
}

function mapSettingsRow(row) {
  if (!row) {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
  return {
    id: row.id || DEFAULT_SETTINGS_ID,
    notificationsEnabled: Number(row.notifications_enabled ?? 1) === 1,
    upcomingReminderEnabled: Number(row.upcoming_reminder_enabled ?? 1) === 1,
    dueDateReminderEnabled: Number(row.due_date_reminder_enabled ?? 1) === 1,
    overdueReminderEnabled: Number(row.overdue_reminder_enabled ?? 1) === 1,
    partialPaymentNotificationEnabled:
      Number(row.partial_payment_notification_enabled ?? 1) === 1,
    agreementExpiryAlerts: Number(row.agreement_expiry_alerts ?? 1) === 1,
    reminderDaysBefore: normalizeReminderDays(row.reminder_days_before),
    overdueFrequency: normalizeOverdueFrequency(row.overdue_frequency),
    reminderTime: normalizeReminderTime(row.reminder_time),
    soundEnabled: Number(row.sound_enabled ?? 1) === 1,
    updatedAt: row.updated_at || '',
  };
}

/**
 * Maps a notification_history SQLite row into UI notification entry.
 */
export function mapNotificationHistoryRow(row) {
  if (!row) return null;

  const typeRaw = String(row.notification_type || 'upcoming').trim().toLowerCase();
  const typeLabelMap = {
    upcoming: 'Upcoming',
    due_date: 'Due Date',
    overdue: 'Overdue',
    partial_payment: 'Partial Payment',
    lease_expiry: 'Lease Expiry',
  };

  return {
    id: row.id,
    dedupeKey: row.dedupe_key || '',
    title: row.title || '',
    message: row.message || '',
    notificationType: typeRaw,
    typeLabel: typeLabelMap[typeRaw] || 'Reminder',
    tenantId: row.tenant_id || '',
    rentRecordId: row.rent_record_id || '',
    agreementId: row.agreement_id || '',
    tenantName: row.live_tenant_name || row.tenant_name || '',
    propertyName: row.live_property_name || row.property_name || '',
    flatNumber: row.live_flat_number || row.flat_number || '',
    scheduledNotificationId: row.scheduled_notification_id || '',
    scheduledAt: row.scheduled_at || '',
    sentAt: row.sent_at || '',
    status: String(row.status || 'scheduled').toLowerCase(),
    readStatus: Number(row.read_status ?? 0) === 1,
    isRead: Number(row.read_status ?? 0) === 1,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Reads landlord notification settings from SQLite, seeding defaults cleanly if missing.
 */
export async function getNotificationSettings(dbOverride = null) {
  const existing = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.NOTIFICATION_SETTINGS} ORDER BY datetime(updated_at) DESC LIMIT 1;`,
    [],
    dbOverride
  );

  if (existing) {
    return mapSettingsRow(existing);
  }

  const nowIso = new Date().toISOString();
  const seeded = {
    id: DEFAULT_SETTINGS_ID,
    notifications_enabled: 1,
    upcoming_reminder_enabled: 1,
    due_date_reminder_enabled: 1,
    overdue_reminder_enabled: 1,
    partial_payment_notification_enabled: 1,
    reminder_days_before: 3,
    overdue_frequency: 'every_3_days',
    reminder_time: '09:00',
    sound_enabled: 1,
    updated_at: nowIso,
  };

  try {
    await insertRecord(TABLE_NAMES.NOTIFICATION_SETTINGS, seeded, dbOverride);
  } catch {
    // Ignore concurrent seed race on identical PK
  }

  const row = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.NOTIFICATION_SETTINGS} WHERE id = ? LIMIT 1;`,
    [DEFAULT_SETTINGS_ID],
    dbOverride
  );
  return mapSettingsRow(row || seeded);
}

/**
 * Persists notification settings in SQLite and returns the updated model.
 */
export async function updateNotificationSettings(updates = {}) {
  const current = await getNotificationSettings();

  const merged = {
    notificationsEnabled:
      updates.notificationsEnabled !== undefined
        ? Boolean(updates.notificationsEnabled)
        : current.notificationsEnabled,
    upcomingReminderEnabled:
      updates.upcomingReminderEnabled !== undefined
        ? Boolean(updates.upcomingReminderEnabled)
        : current.upcomingReminderEnabled,
    dueDateReminderEnabled:
      updates.dueDateReminderEnabled !== undefined
        ? Boolean(updates.dueDateReminderEnabled)
        : current.dueDateReminderEnabled,
    overdueReminderEnabled:
      updates.overdueReminderEnabled !== undefined
        ? Boolean(updates.overdueReminderEnabled)
        : current.overdueReminderEnabled,
    partialPaymentNotificationEnabled:
      updates.partialPaymentNotificationEnabled !== undefined
        ? Boolean(updates.partialPaymentNotificationEnabled)
        : current.partialPaymentNotificationEnabled,
    agreementExpiryAlerts:
      updates.agreementExpiryAlerts !== undefined
        ? Boolean(updates.agreementExpiryAlerts)
        : current.agreementExpiryAlerts,
    reminderDaysBefore:
      updates.reminderDaysBefore !== undefined
        ? normalizeReminderDays(updates.reminderDaysBefore)
        : current.reminderDaysBefore,
    overdueFrequency:
      updates.overdueFrequency !== undefined
        ? normalizeOverdueFrequency(updates.overdueFrequency)
        : current.overdueFrequency,
    reminderTime:
      updates.reminderTime !== undefined
        ? normalizeReminderTime(updates.reminderTime)
        : current.reminderTime,
    soundEnabled:
      updates.soundEnabled !== undefined
        ? Boolean(updates.soundEnabled)
        : current.soundEnabled,
  };

  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.NOTIFICATION_SETTINGS} WHERE id = ? LIMIT 1;`,
      [current.id || DEFAULT_SETTINGS_ID],
      txn
    );

    if (existing) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.NOTIFICATION_SETTINGS}
         SET notifications_enabled = ?,
             upcoming_reminder_enabled = ?,
             due_date_reminder_enabled = ?,
             overdue_reminder_enabled = ?,
             partial_payment_notification_enabled = ?,
             agreement_expiry_alerts = ?,
             reminder_days_before = ?,
             overdue_frequency = ?,
             reminder_time = ?,
             sound_enabled = ?,
             updated_at = ?
         WHERE id = ?;`,
        [
          toBoolInt(merged.notificationsEnabled),
          toBoolInt(merged.upcomingReminderEnabled),
          toBoolInt(merged.dueDateReminderEnabled),
          toBoolInt(merged.overdueReminderEnabled),
          toBoolInt(merged.partialPaymentNotificationEnabled),
          toBoolInt(merged.agreementExpiryAlerts),
          merged.reminderDaysBefore,
          merged.overdueFrequency,
          merged.reminderTime,
          toBoolInt(merged.soundEnabled),
          nowIso,
          existing.id,
        ],
        txn
      );
    } else {
      await insertRecord(
        TABLE_NAMES.NOTIFICATION_SETTINGS,
        {
          id: current.id || DEFAULT_SETTINGS_ID,
          notifications_enabled: toBoolInt(merged.notificationsEnabled),
          upcoming_reminder_enabled: toBoolInt(merged.upcomingReminderEnabled),
          due_date_reminder_enabled: toBoolInt(merged.dueDateReminderEnabled),
          overdue_reminder_enabled: toBoolInt(merged.overdueReminderEnabled),
          partial_payment_notification_enabled: toBoolInt(
            merged.partialPaymentNotificationEnabled
          ),
          agreement_expiry_alerts: toBoolInt(merged.agreementExpiryAlerts),
          reminder_days_before: merged.reminderDaysBefore,
          overdue_frequency: merged.overdueFrequency,
          reminder_time: merged.reminderTime,
          sound_enabled: toBoolInt(merged.soundEnabled),
          updated_at: nowIso,
        },
        txn
      );
    }
  });

  return getNotificationSettings();
}

const HISTORY_SELECT = `
  SELECT
    nh.*,
    t.full_name AS live_tenant_name,
    p.property_name AS live_property_name,
    f.flat_number AS live_flat_number
  FROM ${TABLE_NAMES.NOTIFICATION_HISTORY} nh
  LEFT JOIN ${TABLE_NAMES.TENANTS} t ON t.id = nh.tenant_id
  LEFT JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = nh.rent_record_id
  LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
  LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
`;

/**
 * Inserts or updates a deduplicated notification_history record safely.
 */
export async function upsertNotificationHistory(entry = {}, dbOverride = null) {
  const dedupeKey = String(entry.dedupeKey || '').trim() || null;
  const nowIso = new Date().toISOString();

  const writeWork = async (txn) => {
    const existing = dedupeKey
      ? await queryFirst(
          `SELECT * FROM ${TABLE_NAMES.NOTIFICATION_HISTORY} WHERE dedupe_key = ? LIMIT 1;`,
          [dedupeKey],
          txn
        )
      : null;

    if (existing) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.NOTIFICATION_HISTORY}
         SET title = ?,
             message = ?,
             notification_type = ?,
             tenant_id = ?,
             rent_record_id = ?,
             agreement_id = ?,
             tenant_name = ?,
             property_name = ?,
             flat_number = ?,
             scheduled_notification_id = ?,
             scheduled_at = ?,
             sent_at = COALESCE(?, sent_at),
             status = ?,
             updated_at = ?
         WHERE id = ?;`,
        [
          entry.title,
          entry.message,
          entry.notificationType,
          entry.tenantId || null,
          entry.rentRecordId || null,
          entry.agreementId || null,
          entry.tenantName || existing.tenant_name || '',
          entry.propertyName || existing.property_name || '',
          entry.flatNumber || existing.flat_number || '',
          entry.scheduledNotificationId || existing.scheduled_notification_id || null,
          entry.scheduledAt || existing.scheduled_at || null,
          entry.sentAt || null,
          entry.status || existing.status || 'scheduled',
          nowIso,
          existing.id,
        ],
        txn
      );
      return existing.id;
    }

    const newId = generateId('ntf');
    await insertRecord(
      TABLE_NAMES.NOTIFICATION_HISTORY,
      {
        id: newId,
        dedupe_key: dedupeKey,
        title: entry.title,
        message: entry.message,
        notification_type: entry.notificationType,
        tenant_id: entry.tenantId || null,
        rent_record_id: entry.rentRecordId || null,
        agreement_id: entry.agreementId || null,
        tenant_name: entry.tenantName || '',
        property_name: entry.propertyName || '',
        flat_number: entry.flatNumber || '',
        scheduled_notification_id: entry.scheduledNotificationId || null,
        scheduled_at: entry.scheduledAt || null,
        sent_at: entry.sentAt || null,
        status: entry.status || 'scheduled',
        read_status: entry.readStatus ? 1 : 0,
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );
    return newId;
  };

  let targetId = '';
  if (dbOverride) {
    targetId = await writeWork(dbOverride);
    return getNotificationById(targetId, dbOverride);
  }

  await runTransaction(async (txn) => {
    targetId = await writeWork(txn);
  });
  return getNotificationById(targetId);
}

/**
 * Retrieves notification history entries (excluding cancelled/obsolete unsent schedules by default).
 */
export async function getNotificationHistory({
  type = 'All',
  unreadOnly = false,
  includeScheduled = true,
  includeCancelled = false,
} = {}) {
  const conditions = [];
  const params = [];

  if (!includeCancelled) {
    conditions.push("LOWER(nh.status) != 'cancelled'");
  }
  if (!includeScheduled) {
    conditions.push("LOWER(nh.status) IN ('sent', 'in_app_only')");
  }
  if (unreadOnly) {
    conditions.push('nh.read_status = 0');
  }

  const typeLower = String(type || 'All').trim().toLowerCase();
  if (typeLower && typeLower !== 'all') {
    const normalizedType =
      typeLower === 'due date'
        ? 'due_date'
        : typeLower === 'partial payment'
        ? 'partial_payment'
        : typeLower;
    conditions.push('LOWER(nh.notification_type) = ?');
    params.push(normalizedType);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${HISTORY_SELECT}
     ${whereSql}
     ORDER BY datetime(COALESCE(nh.sent_at, nh.scheduled_at, nh.created_at)) DESC, datetime(nh.created_at) DESC;`,
    params
  );

  return rows.map(mapNotificationHistoryRow);
}

/**
 * Retrieves a single notification history entry by ID.
 */
export async function getNotificationById(id, dbOverride = null) {
  if (!id || typeof id !== 'string' || !id.trim()) return null;
  const row = await queryFirst(
    `${HISTORY_SELECT} WHERE nh.id = ? LIMIT 1;`,
    [id.trim()],
    dbOverride
  );
  return mapNotificationHistoryRow(row);
}

/**
 * Retrieves pending scheduled notifications recorded for a rent record or all scheduled rows.
 */
export async function getScheduledNotificationsByRentRecordId(rentRecordId = '') {
  if (rentRecordId) {
    const rows = await executeQuery(
      `${HISTORY_SELECT}
       WHERE nh.rent_record_id = ?
         AND LOWER(nh.status) = 'scheduled'
         AND nh.scheduled_notification_id IS NOT NULL;`,
      [rentRecordId]
    );
    return rows.map(mapNotificationHistoryRow);
  }

  const rows = await executeQuery(
    `${HISTORY_SELECT}
     WHERE LOWER(nh.status) = 'scheduled'
       AND nh.scheduled_notification_id IS NOT NULL;`
  );
  return rows.map(mapNotificationHistoryRow);
}

/**
 * Marks a single notification history record as read.
 */
export async function markNotificationAsRead(notificationId) {
  if (!notificationId) return null;
  const nowIso = new Date().toISOString();
  await runStatement(
    `UPDATE ${TABLE_NAMES.NOTIFICATION_HISTORY}
     SET read_status = 1, updated_at = ?
     WHERE id = ? OR scheduled_notification_id = ?;`,
    [nowIso, notificationId, notificationId]
  );
  return getNotificationById(notificationId);
}

/**
 * Marks all active notifications in history as read.
 */
export async function markAllNotificationsAsRead() {
  const nowIso = new Date().toISOString();
  await runStatement(
    `UPDATE ${TABLE_NAMES.NOTIFICATION_HISTORY}
     SET read_status = 1, updated_at = ?
     WHERE read_status = 0 AND LOWER(status) != 'cancelled';`,
    [nowIso]
  );
}

/**
 * Marks a scheduled notification as delivered/sent in history.
 */
export async function markNotificationHistorySent(
  identifierOrId,
  sentAtIso = new Date().toISOString()
) {
  if (!identifierOrId) return;
  await runStatement(
    `UPDATE ${TABLE_NAMES.NOTIFICATION_HISTORY}
     SET status = 'sent',
         sent_at = COALESCE(sent_at, ?),
         updated_at = ?
     WHERE id = ? OR scheduled_notification_id = ?;`,
    [sentAtIso, sentAtIso, identifierOrId, identifierOrId]
  );
}

/**
 * Marks pending scheduled reminders cancelled for one rent record or all records.
 */
export async function markScheduledHistoryCancelled(rentRecordId = '') {
  const nowIso = new Date().toISOString();
  if (rentRecordId) {
    await runStatement(
      `UPDATE ${TABLE_NAMES.NOTIFICATION_HISTORY}
       SET status = 'cancelled', updated_at = ?
       WHERE rent_record_id = ? AND LOWER(status) = 'scheduled';`,
      [nowIso, rentRecordId]
    );
    return;
  }

  await runStatement(
    `UPDATE ${TABLE_NAMES.NOTIFICATION_HISTORY}
     SET status = 'cancelled', updated_at = ?
     WHERE LOWER(status) = 'scheduled';`,
    [nowIso]
  );
}

/**
 * Returns unread notification count (excluding cancelled entries).
 */
export async function getUnreadNotificationCount() {
  const row = await queryFirst(
    `SELECT COUNT(*) AS count
     FROM ${TABLE_NAMES.NOTIFICATION_HISTORY}
     WHERE read_status = 0 AND LOWER(status) != 'cancelled';`
  );
  return Number(row?.count) || 0;
}

/**
 * Clears notification history records ONLY; never deletes rent, payment, or settings data.
 */
export async function clearNotificationHistory() {
  await runTransaction(async (txn) => {
    await runStatement(
      `DELETE FROM ${TABLE_NAMES.NOTIFICATION_HISTORY};`,
      [],
      txn
    );
  });
}
