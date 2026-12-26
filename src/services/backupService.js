import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { APP_NAME, APP_VERSION } from '../constants/appConfig';
import { getSchemaVersion, initializeDatabase } from '../database/database';
import {
  executeQuery,
  runStatement,
  runTransaction,
} from '../database/databaseOperations';
import { getAppPreferences } from '../database/repositories/settingsRepository';
import { ALL_TABLES, LATEST_SCHEMA_VERSION, TABLE_NAMES } from '../database/schema';
import { reconcileRentReminders } from './notificationService';

export const BACKUP_FORMAT = 'rentroost-local-backup';
export const BACKUP_VERSION = 1;
const BACKUPS_DIR_NAME = 'backups';

/**
 * Child-to-parent table deletion order respecting SQLite PRAGMA foreign_keys = ON.
 */
export const RESTORE_DELETE_ORDER = [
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
  TABLE_NAMES.NOTIFICATION_SETTINGS,
  TABLE_NAMES.SETTINGS,
  TABLE_NAMES.LANDLORD_PROFILE,
];

/**
 * Parent-to-child insertion order matching RESTORE_DELETE_ORDER in reverse.
 */
export const RESTORE_INSERT_ORDER = [...RESTORE_DELETE_ORDER].reverse();

const CORE_REQUIRED_TABLES = [
  TABLE_NAMES.PROPERTIES,
  TABLE_NAMES.FLATS,
  TABLE_NAMES.TENANTS,
  TABLE_NAMES.TENANT_ASSIGNMENTS,
  TABLE_NAMES.AGREEMENTS,
  TABLE_NAMES.DEPOSITS,
  TABLE_NAMES.PAYMENTS,
  TABLE_NAMES.PAYMENT_TRANSACTIONS,
  TABLE_NAMES.RECEIPTS,
  TABLE_NAMES.MAINTENANCE,
  TABLE_NAMES.MAINTENANCE_EXPENSES,
];

function getBackupsDirectory() {
  const dir = new Directory(Paths.document, BACKUPS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function buildManifest(tablesObj = {}) {
  return {
    properties: Array.isArray(tablesObj.properties) ? tablesObj.properties.length : 0,
    propertyDocuments: Array.isArray(tablesObj.property_documents)
      ? tablesObj.property_documents.length
      : 0,
    propertyActivityLogs: Array.isArray(tablesObj.property_activity_logs)
      ? tablesObj.property_activity_logs.length
      : 0,
    flats: Array.isArray(tablesObj.flats) ? tablesObj.flats.length : 0,
    tenants: Array.isArray(tablesObj.tenants) ? tablesObj.tenants.length : 0,
    tenantDocuments: Array.isArray(tablesObj.tenant_documents)
      ? tablesObj.tenant_documents.length
      : 0,
    tenantActivityLogs: Array.isArray(tablesObj.tenant_activity_logs)
      ? tablesObj.tenant_activity_logs.length
      : 0,
    tenantAssignments: Array.isArray(tablesObj.tenant_assignments)
      ? tablesObj.tenant_assignments.length
      : 0,
    agreements: Array.isArray(tablesObj.agreements) ? tablesObj.agreements.length : 0,
    deposits: Array.isArray(tablesObj.deposits) ? tablesObj.deposits.length : 0,
    depositTransactions: Array.isArray(tablesObj.deposit_transactions)
      ? tablesObj.deposit_transactions.length
      : 0,
    payments: Array.isArray(tablesObj.payments) ? tablesObj.payments.length : 0,
    paymentTransactions: Array.isArray(tablesObj.payment_transactions)
      ? tablesObj.payment_transactions.length
      : 0,
    receipts: Array.isArray(tablesObj.receipts) ? tablesObj.receipts.length : 0,
    maintenance: Array.isArray(tablesObj.maintenance) ? tablesObj.maintenance.length : 0,
    maintenanceExpenses: Array.isArray(tablesObj.maintenance_expenses)
      ? tablesObj.maintenance_expenses.length
      : 0,
    maintenanceAttachments: Array.isArray(tablesObj.maintenance_attachments)
      ? tablesObj.maintenance_attachments.length
      : 0,
    serviceProviders: Array.isArray(tablesObj.service_providers)
      ? tablesObj.service_providers.length
      : 0,
    expenses: Array.isArray(tablesObj.expenses) ? tablesObj.expenses.length : 0,
    landlordProfile: Array.isArray(tablesObj.landlord_profile)
      ? tablesObj.landlord_profile.length
      : 0,
    settings: Array.isArray(tablesObj.settings) ? tablesObj.settings.length : 0,
    notificationSettings: Array.isArray(tablesObj.notification_settings)
      ? tablesObj.notification_settings.length
      : 0,
    notificationHistory: Array.isArray(tablesObj.notification_history)
      ? tablesObj.notification_history.length
      : 0,
  };
}

function checkLocalFileExists(uri) {
  const cleaned = String(uri || '').trim();
  if (!cleaned) return true;
  try {
    return Boolean(new File(cleaned).exists);
  } catch {
    return false;
  }
}

/**
 * Strictly validates a parsed backup JSON payload before any database writes occur.
 */
export function validateBackupPayload(payload) {
  const errors = [];
  const warnings = [];

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      isValid: false,
      errors: ['Backup file must contain a valid JSON object.'],
      warnings,
      manifest: null,
    };
  }

  if (payload.format !== BACKUP_FORMAT) {
    errors.push('Invalid backup format. Please select an authentic RentRoost JSON backup.');
  }

  if (Number(payload.backupVersion) !== BACKUP_VERSION) {
    errors.push(`Unsupported backup version (${payload.backupVersion ?? 'unknown'}).`);
  }

  if (
    payload.schemaVersion !== undefined &&
    Number(payload.schemaVersion) > LATEST_SCHEMA_VERSION
  ) {
    errors.push(
      `Backup schema version (${payload.schemaVersion}) is newer than this app version (${LATEST_SCHEMA_VERSION}).`
    );
  }

  if (!payload.tables || typeof payload.tables !== 'object' || Array.isArray(payload.tables)) {
    errors.push('Backup file is missing database table records.');
    return { isValid: false, errors, warnings, manifest: null };
  }

  for (const requiredTable of CORE_REQUIRED_TABLES) {
    if (!Array.isArray(payload.tables[requiredTable])) {
      errors.push(`Backup is missing required "${requiredTable}" records list.`);
    }
  }

  const pkSets = {};
  for (const tableName of ALL_TABLES) {
    if (payload.tables[tableName] === undefined) continue;
    if (!Array.isArray(payload.tables[tableName])) {
      errors.push(`Table "${tableName}" inside backup must be a list of records.`);
      continue;
    }

    const seen = new Set();
    const seenSettingKeys = new Set();
    for (const row of payload.tables[tableName]) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        errors.push(`Invalid record entry inside "${tableName}".`);
        break;
      }
      const pkVal = row.id;
      if (!pkVal || typeof pkVal !== 'string') {
        errors.push(`Missing primary key "id" in "${tableName}".`);
        break;
      }
      if (seen.has(pkVal)) {
        errors.push(`Duplicate "id" ("${pkVal}") detected in "${tableName}".`);
        break;
      }
      if (tableName === TABLE_NAMES.SETTINGS) {
        const sKey = row.setting_key;
        if (!sKey || typeof sKey !== 'string') {
          errors.push('Missing "setting_key" in "settings".');
          break;
        }
        if (seenSettingKeys.has(sKey)) {
          errors.push(`Duplicate setting_key "${sKey}" in "settings".`);
          break;
        }
        seenSettingKeys.add(sKey);
      }
      seen.add(pkVal);
    }
    pkSets[tableName] = seen;
  }

  // Referential sanity checks when core tables passed array validation
  if (errors.length === 0) {
    const propertyIds = pkSets.properties || new Set();
    const flatIds = pkSets.flats || new Set();
    const tenantIds = pkSets.tenants || new Set();
    const agreementIds = pkSets.agreements || new Set();
    const paymentIds = pkSets.payments || new Set();
    const maintenanceIds = pkSets.maintenance || new Set();

    for (const flat of payload.tables.flats || []) {
      if (!propertyIds.has(flat.property_id)) {
        errors.push(`Flat "${flat.flat_number || flat.id}" references a missing property.`);
        break;
      }
    }
    for (const ag of payload.tables.agreements || []) {
      if (
        !tenantIds.has(ag.tenant_id) ||
        !propertyIds.has(ag.property_id) ||
        !flatIds.has(ag.flat_id)
      ) {
        errors.push(
          `Agreement "${ag.agreement_number || ag.id}" has missing tenant, property, or flat link.`
        );
        break;
      }
    }
    for (const pay of payload.tables.payments || []) {
      if (
        !tenantIds.has(pay.tenant_id) ||
        !agreementIds.has(pay.agreement_id) ||
        !propertyIds.has(pay.property_id) ||
        !flatIds.has(pay.flat_id)
      ) {
        errors.push(`Rent record "${pay.id}" references missing tenant or agreement.`);
        break;
      }
    }
    for (const tx of payload.tables.payment_transactions || []) {
      if (!paymentIds.has(tx.payment_id) || !tenantIds.has(tx.tenant_id)) {
        errors.push(`Payment transaction "${tx.id}" references missing rent record.`);
        break;
      }
    }
    for (const exp of payload.tables.maintenance_expenses || []) {
      if (!maintenanceIds.has(exp.maintenance_request_id) || !propertyIds.has(exp.property_id)) {
        errors.push(`Maintenance expense "${exp.id}" references missing maintenance request.`);
        break;
      }
    }
  }

  const manifest = errors.length === 0 ? buildManifest(payload.tables) : null;
  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    manifest,
  };
}

/**
 * Exports all 19 SQLite tables into a structured, human-inspectable JSON backup file in local storage.
 */
export async function createLocalBackup({ prefix = 'rentroost_backup' } = {}) {
  const db = await initializeDatabase();
  const schemaVersion = await getSchemaVersion(db);
  const tables = {};

  for (const tableName of ALL_TABLES) {
    tables[tableName] = await executeQuery(`SELECT * FROM ${tableName};`);
  }

  const createdAt = new Date().toISOString();
  const manifest = buildManifest(tables);
  const payload = {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    appName: APP_NAME,
    appVersion: APP_VERSION,
    schemaVersion,
    createdAt,
    notes:
      'Local RentRoost database backup. Attached photos, agreement PDFs, and generated receipt PDFs remain stored by URI on the originating device and are not embedded inside JSON.',
    manifest,
    tables,
  };

  const jsonContent = JSON.stringify(payload, null, 2);
  const safeStamp = createdAt.replace(/[:.]/g, '-');
  const fileName = `${prefix}_${safeStamp}.json`;

  if (Platform.OS === 'web') {
    return {
      uri: '',
      fileName,
      createdAt,
      manifest,
      payload,
      sizeBytes: jsonContent.length,
    };
  }

  const dir = getBackupsDirectory();
  const destFile = new File(dir, fileName);
  destFile.create({ intermediates: true, overwrite: true });
  await destFile.write(jsonContent);

  return {
    uri: destFile.uri,
    fileName,
    createdAt,
    manifest,
    payload,
    sizeBytes: jsonContent.length,
  };
}

/**
 * Shares a generated JSON backup file using Android native sharing.
 */
export async function shareBackupFile(fileUri, fileName = 'rentroost_backup.json') {
  if (!fileUri) {
    throw new Error('Backup file path is unavailable to share.');
  }
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(fileUri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: `Share ${fileName}`,
  });
  return true;
}

/**
 * Opens Android file picker, reads the selected JSON backup, and validates it without modifying SQLite.
 */
export async function pickAndValidateBackupFile() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { canceled: true };
  }

  const asset = result.assets[0];
  let rawText = '';
  try {
    const file = new File(asset.uri);
    rawText = await file.text();
  } catch (err) {
    throw new Error(`Could not read selected file: ${err?.message || 'Read error'}`);
  }

  let parsed = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('The selected file does not contain valid JSON.');
  }

  const validation = validateBackupPayload(parsed);
  if (!validation.isValid) {
    throw new Error(validation.errors[0] || 'Backup validation failed.');
  }

  return {
    canceled: false,
    fileName: asset.name || 'backup.json',
    fileUri: asset.uri,
    sizeBytes: asset.size || rawText.length,
    payload: parsed,
    manifest: validation.manifest,
    createdAt: parsed.createdAt || '',
  };
}

/**
 * Atomically restores a validated JSON backup inside a single SQLite transaction:
 * 1. Re-validates the payload before touching any tables.
 * 2. Saves a local pre-restore safety snapshot before modifying SQLite.
 * 3. Clears and re-inserts tables in foreign-key-safe order inside one transaction.
 * 4. Checks external media/PDF URIs cleanly and reports any missing files without crashing.
 */
export async function restoreFromBackupPayload(payload, { createSafetySnapshot = true } = {}) {
  const validation = validateBackupPayload(payload);
  if (!validation.isValid) {
    throw new Error(validation.errors[0] || 'Invalid backup file.');
  }

  await initializeDatabase();

  let safetyBackup = null;
  if (createSafetySnapshot) {
    safetyBackup = await createLocalBackup({
      prefix: 'rentroost_pre_restore_safety',
    });
  }

  // Inspect existing columns per table so inserts never reference unknown columns.
  const tableColumnsMap = {};
  for (const tableName of RESTORE_INSERT_ORDER) {
    const cols = await executeQuery(`PRAGMA table_info(${tableName});`);
    tableColumnsMap[tableName] = cols.map((c) => c.name);
  }

  const restoredCounts = {};

  await runTransaction(async () => {
    for (const tableName of RESTORE_DELETE_ORDER) {
      await runStatement(`DELETE FROM ${tableName};`);
    }

    for (const tableName of RESTORE_INSERT_ORDER) {
      const rows = Array.isArray(payload.tables?.[tableName])
        ? payload.tables[tableName]
        : [];
      const tableCols = tableColumnsMap[tableName] || [];
      restoredCounts[tableName] = 0;

      if (rows.length === 0 || tableCols.length === 0) continue;

      for (const row of rows) {
        const insertCols = tableCols.filter((col) => row[col] !== undefined);
        if (insertCols.length === 0) continue;

        const placeholders = insertCols.map(() => '?').join(', ');
        const values = insertCols.map((col) => row[col]);
        await runStatement(
          `INSERT INTO ${tableName} (${insertCols.join(', ')}) VALUES (${placeholders});`,
          values
        );
        restoredCounts[tableName] += 1;
      }
    }
  });

  // Synchronize display formatters & reschedule notifications after transaction commits cleanly.
  await getAppPreferences();
  try {
    await reconcileRentReminders();
  } catch {
    // Do not fail restore if notifications cannot schedule (e.g. denied permission)
  }

  // Check file-based attachments/receipts/photos without failing if files were from another device.
  let missingMediaCount = 0;
  const profiles = payload.tables?.landlord_profile || [];
  for (const p of profiles) {
    if (p.profile_photo_uri && !checkLocalFileExists(p.profile_photo_uri)) {
      missingMediaCount += 1;
    }
    if (p.business_logo_uri && !checkLocalFileExists(p.business_logo_uri)) {
      missingMediaCount += 1;
    }
  }
  for (const ag of payload.tables?.agreements || []) {
    if (ag.document_uri && !checkLocalFileExists(ag.document_uri)) {
      missingMediaCount += 1;
    }
  }
  for (const r of payload.tables?.receipts || []) {
    if (r.pdf_path && !checkLocalFileExists(r.pdf_path)) {
      missingMediaCount += 1;
    }
  }
  for (const att of payload.tables?.maintenance_attachments || []) {
    if (att.file_uri && !checkLocalFileExists(att.file_uri)) {
      missingMediaCount += 1;
    }
  }
  for (const t of payload.tables?.tenants || []) {
    if (t.profile_photo_uri && !checkLocalFileExists(t.profile_photo_uri)) {
      missingMediaCount += 1;
    }
  }
  for (const td of payload.tables?.tenant_documents || []) {
    if (td.file_uri && !checkLocalFileExists(td.file_uri)) {
      missingMediaCount += 1;
    }
  }
  for (const p of payload.tables?.properties || []) {
    if (p.image_uri && !checkLocalFileExists(p.image_uri)) {
      missingMediaCount += 1;
    }
    if (p.gallery_uris_json) {
      try {
        const arr = JSON.parse(p.gallery_uris_json);
        if (Array.isArray(arr)) {
          for (const uri of arr) {
            if (uri && !checkLocalFileExists(uri)) {
              missingMediaCount += 1;
            }
          }
        }
      } catch {
        // Ignore invalid gallery JSON during missing media scan
      }
    }
  }
  for (const pd of payload.tables?.property_documents || []) {
    if (pd.file_uri && !checkLocalFileExists(pd.file_uri)) {
      missingMediaCount += 1;
    }
  }
  for (const ex of payload.tables?.expenses || []) {
    if (ex.attachment_uri && !checkLocalFileExists(ex.attachment_uri)) {
      missingMediaCount += 1;
    }
  }

  return {
    restored: true,
    restoredCounts,
    manifest: buildManifest(payload.tables),
    safetyBackupUri: safetyBackup?.uri || '',
    safetyBackupFileName: safetyBackup?.fileName || '',
    missingMediaCount,
  };
}
