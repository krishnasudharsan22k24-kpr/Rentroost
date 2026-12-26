import { initializeDatabase } from '../database';
import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  updateNotificationSettings,
} from './notificationRepository';
import { cancelAllScheduledRentNotifications, reconcileRentReminders } from '../../services/notificationService';
import { setActiveFormattingPreferences } from '../../utils/formatters';

export const SETTING_KEYS = {
  THEME_MODE: 'theme_mode',
  DATE_FORMAT: 'date_format',
  CURRENCY_CODE: 'currency_code',
  CURRENCY_SYMBOL: 'currency_symbol',
  RENT_DUE_DAY: 'rent_due_day',
};

export const THEME_MODE_OPTIONS = [
  {
    key: 'light',
    label: 'Light',
    description: 'Clean white cards on a soft slate canvas (Default).',
  },
  {
    key: 'dark',
    label: 'Dark',
    description: 'High-contrast deep slate surface for comfortable evening use.',
  },
  {
    key: 'system',
    label: 'System Default',
    description: 'Follows your Android device light or dark appearance setting.',
  },
];

export const DATE_FORMAT_OPTIONS = [
  {
    key: 'DD MMM YYYY',
    label: '05 Jan 2026',
    description: 'Day Month Year (Default)',
  },
  {
    key: 'DD/MM/YYYY',
    label: '05/01/2026',
    description: 'DD/MM/YYYY (Indian Standard)',
  },
  {
    key: 'MM/DD/YYYY',
    label: '01/05/2026',
    description: 'MM/DD/YYYY',
  },
  {
    key: 'YYYY-MM-DD',
    label: '2026-01-05',
    description: 'YYYY-MM-DD (ISO Numeric)',
  },
];

export const DISPLAY_CURRENCY_OPTIONS = [
  {
    code: 'INR',
    symbol: '₹',
    locale: 'en-IN',
    label: 'INR (₹) – Indian Rupee',
    description: 'Default currency for RentRoost. Formats numbers in Indian numbering.',
  },
  {
    code: 'USD',
    symbol: '$',
    locale: 'en-US',
    label: 'USD ($) – Display Symbol Only',
    description: 'Changes display symbol only; stored amounts are never converted.',
  },
  {
    code: 'EUR',
    symbol: '€',
    locale: 'en-IE',
    label: 'EUR (€) – Display Symbol Only',
    description: 'Changes display symbol only; stored amounts are never converted.',
  },
];

export const DEFAULT_APP_PREFERENCES = {
  themeMode: 'light',
  dateFormat: 'DD MMM YYYY',
  currencyCode: 'INR',
  currencySymbol: '₹',
  currencyLocale: 'en-IN',
  rentDueDay: 5,
};

const VALID_THEMES = new Set(THEME_MODE_OPTIONS.map((t) => t.key));
const VALID_DATE_FORMATS = new Set(DATE_FORMAT_OPTIONS.map((d) => d.key));
const VALID_CURRENCIES = new Map(DISPLAY_CURRENCY_OPTIONS.map((c) => [c.code, c]));

function normalizeRentDueDay(rawValue) {
  const num = Number.parseInt(String(rawValue ?? DEFAULT_APP_PREFERENCES.rentDueDay), 10);
  if (!Number.isFinite(num) || num < 1) return 1;
  if (num > 28) return 28;
  return num;
}

async function upsertSettingRow(settingKey, value, timestamp) {
  const existing = await queryFirst(
    `SELECT id FROM ${TABLE_NAMES.SETTINGS} WHERE setting_key = ? LIMIT 1;`,
    [settingKey]
  );
  if (existing?.id) {
    await runStatement(
      `UPDATE ${TABLE_NAMES.SETTINGS}
       SET setting_value = ?, updated_at = ?
       WHERE id = ?;`,
      [String(value), timestamp, existing.id]
    );
  } else {
    await insertRecord(TABLE_NAMES.SETTINGS, {
      id: generateId('set'),
      setting_key: settingKey,
      setting_value: String(value),
      updated_at: timestamp,
    });
  }
}

/**
 * Loads application settings from SQLite and synchronizes active display formatters.
 */
export async function getAppPreferences() {
  await initializeDatabase();
  const rows = await executeQuery(
    `SELECT setting_key, setting_value FROM ${TABLE_NAMES.SETTINGS};`
  );
  const map = new Map(rows.map((r) => [r.setting_key, r.setting_value]));

  const rawTheme = String(map.get(SETTING_KEYS.THEME_MODE) || '').trim().toLowerCase();
  const themeMode = VALID_THEMES.has(rawTheme)
    ? rawTheme
    : DEFAULT_APP_PREFERENCES.themeMode;

  const rawDateFormat = String(map.get(SETTING_KEYS.DATE_FORMAT) || '').trim();
  const dateFormat = VALID_DATE_FORMATS.has(rawDateFormat)
    ? rawDateFormat
    : DEFAULT_APP_PREFERENCES.dateFormat;

  const rawCurrencyCode = String(map.get(SETTING_KEYS.CURRENCY_CODE) || '')
    .trim()
    .toUpperCase();
  const currencyMeta =
    VALID_CURRENCIES.get(rawCurrencyCode) ||
    VALID_CURRENCIES.get(DEFAULT_APP_PREFERENCES.currencyCode);

  const rentDueDay = normalizeRentDueDay(map.get(SETTING_KEYS.RENT_DUE_DAY));

  setActiveFormattingPreferences({
    currencyCode: currencyMeta.code,
    dateFormat,
  });

  return {
    themeMode,
    dateFormat,
    currencyCode: currencyMeta.code,
    currencySymbol: currencyMeta.symbol,
    currencyLocale: currencyMeta.locale,
    rentDueDay,
  };
}

/**
 * Persists selected appearance/format/rent-cycle preferences in SQLite without altering stored data.
 */
export async function updateAppPreferences(updates = {}) {
  await initializeDatabase();
  const timestamp = new Date().toISOString();

  await runTransaction(async () => {
    if (updates.themeMode !== undefined) {
      const normalizedTheme = String(updates.themeMode).trim().toLowerCase();
      if (!VALID_THEMES.has(normalizedTheme)) {
        throw new Error(`Unsupported theme mode "${updates.themeMode}".`);
      }
      await upsertSettingRow(SETTING_KEYS.THEME_MODE, normalizedTheme, timestamp);
    }

    if (updates.dateFormat !== undefined) {
      const normalizedDateFmt = String(updates.dateFormat).trim();
      if (!VALID_DATE_FORMATS.has(normalizedDateFmt)) {
        throw new Error(`Unsupported date format "${updates.dateFormat}".`);
      }
      await upsertSettingRow(SETTING_KEYS.DATE_FORMAT, normalizedDateFmt, timestamp);
    }

    if (updates.currencyCode !== undefined) {
      const normalizedCode = String(updates.currencyCode).trim().toUpperCase();
      const meta = VALID_CURRENCIES.get(normalizedCode);
      if (!meta) {
        throw new Error(`Unsupported display currency "${updates.currencyCode}".`);
      }
      await upsertSettingRow(SETTING_KEYS.CURRENCY_CODE, meta.code, timestamp);
      await upsertSettingRow(SETTING_KEYS.CURRENCY_SYMBOL, meta.symbol, timestamp);
    }

    if (updates.rentDueDay !== undefined) {
      const dueDay = normalizeRentDueDay(updates.rentDueDay);
      await upsertSettingRow(SETTING_KEYS.RENT_DUE_DAY, String(dueDay), timestamp);
    }
  });

  return getAppPreferences();
}

/**
 * Resets UI/display/notification preferences to safe defaults without deleting ANY business records
 * (properties, flats, tenants, agreements, deposits, payments, receipts, maintenance, or landlord profile).
 */
export async function resetAppSettings({ includeNotificationDefaults = true } = {}) {
  await initializeDatabase();
  const timestamp = new Date().toISOString();

  await runTransaction(async () => {
    await upsertSettingRow(
      SETTING_KEYS.THEME_MODE,
      DEFAULT_APP_PREFERENCES.themeMode,
      timestamp
    );
    await upsertSettingRow(
      SETTING_KEYS.DATE_FORMAT,
      DEFAULT_APP_PREFERENCES.dateFormat,
      timestamp
    );
    await upsertSettingRow(
      SETTING_KEYS.CURRENCY_CODE,
      DEFAULT_APP_PREFERENCES.currencyCode,
      timestamp
    );
    await upsertSettingRow(
      SETTING_KEYS.CURRENCY_SYMBOL,
      DEFAULT_APP_PREFERENCES.currencySymbol,
      timestamp
    );
    await upsertSettingRow(
      SETTING_KEYS.RENT_DUE_DAY,
      String(DEFAULT_APP_PREFERENCES.rentDueDay),
      timestamp
    );
  });

  if (includeNotificationDefaults) {
    await updateNotificationSettings({
      ...DEFAULT_NOTIFICATION_SETTINGS,
    });
    try {
      await reconcileRentReminders();
    } catch {
      // Do not fail settings reset if notification permission is disabled on device
    }
  }

  return getAppPreferences();
}

/**
 * Permanently clears operational rental business records & landlord profile after explicit user confirmation.
 * Preserves the SQLite schema cleanly for fresh onboarding.
 */
export async function clearAllBusinessData() {
  await initializeDatabase();

  const tablesToClear = [
    TABLE_NAMES.NOTIFICATION_HISTORY,
    TABLE_NAMES.MAINTENANCE_ATTACHMENTS,
    TABLE_NAMES.MAINTENANCE_EXPENSES,
    TABLE_NAMES.MAINTENANCE,
    TABLE_NAMES.EXPENSES,
    TABLE_NAMES.SERVICE_PROVIDERS,
    TABLE_NAMES.RECEIPTS,
    TABLE_NAMES.PAYMENT_TRANSACTIONS,
    TABLE_NAMES.PAYMENTS,
    TABLE_NAMES.DEPOSIT_TRANSACTIONS,
    TABLE_NAMES.DEPOSITS,
    TABLE_NAMES.AGREEMENTS,
    TABLE_NAMES.TENANT_ACTIVITY_LOGS,
    TABLE_NAMES.TENANT_DOCUMENTS,
    TABLE_NAMES.TENANT_ASSIGNMENTS,
    TABLE_NAMES.TENANTS,
    TABLE_NAMES.FLATS,
    TABLE_NAMES.PROPERTY_ACTIVITY_LOGS,
    TABLE_NAMES.PROPERTY_DOCUMENTS,
    TABLE_NAMES.PROPERTIES,
    TABLE_NAMES.LANDLORD_PROFILE,
  ];

  await runTransaction(async () => {
    for (const tableName of tablesToClear) {
      await runStatement(`DELETE FROM ${tableName};`);
    }
  });

  try {
    await cancelAllScheduledRentNotifications();
  } catch {
    // Notification cancellation failure should not fail data reset
  }

  return { cleared: true, tablesCleared: tablesToClear.length };
}
