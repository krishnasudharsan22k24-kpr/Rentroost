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
  MAINTENANCE_CATEGORIES,
  validateServiceProviderForm,
} from '../../utils/validators';
import { formatLocalDateISO } from '../../utils/rentStatus';

function assertValidId(id, label = 'service provider ID') {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new Error(`A valid ${label} is required.`);
  }
  return id.trim();
}

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/**
 * Maps a service_providers SQLite row into the UI technician model.
 */
export function mapServiceProviderRow(row) {
  if (!row) return null;
  const rawStatus = String(row.status || 'active').toLowerCase();
  return {
    id: row.id,
    name: row.name || '',
    phone: row.phone || '',
    serviceCategory: row.service_category || 'General Maintenance',
    assignedDate: row.assigned_date || '',
    notes: row.notes || '',
    rawStatus,
    status: rawStatus === 'inactive' ? 'Inactive' : 'Active',
    assignedRequestsCount: Number(row.assigned_requests_count ?? 0) || 0,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Creates a new technician or service provider record in SQLite.
 */
export async function createServiceProvider(input = {}) {
  const payload = {
    name: String(input.name ?? input.technicianName ?? '').trim(),
    phone: String(input.phone ?? input.mobile ?? '').trim(),
    serviceCategory:
      MAINTENANCE_CATEGORIES.includes(input.serviceCategory)
        ? input.serviceCategory
        : String(input.serviceCategory || 'General Maintenance').trim(),
    assignedDate:
      String(input.assignedDate || '').trim() || formatLocalDateISO(new Date()),
    notes: String(input.notes || '').trim(),
  };

  const validation = validateServiceProviderForm(payload);
  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors).find(Boolean);
    const err = new Error(firstMsg || 'Invalid technician details.');
    err.validationErrors = validation.errors;
    throw err;
  }

  const id = generateId('srv');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.SERVICE_PROVIDERS}
       WHERE lower(trim(name)) = lower(trim(?))
         AND trim(phone) = trim(?)
       LIMIT 1;`,
      [payload.name, validation.normalizedPhone],
      txn
    );
    if (existing) {
      throw new Error(
        `A service provider named "${payload.name}" with phone ${validation.normalizedPhone} already exists.`
      );
    }

    await insertRecord(
      TABLE_NAMES.SERVICE_PROVIDERS,
      {
        id,
        name: payload.name,
        phone: validation.normalizedPhone,
        service_category: payload.serviceCategory,
        assigned_date: payload.assignedDate || null,
        notes: payload.notes,
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );
  });

  return getServiceProviderById(id);
}

/**
 * Retrieves technicians/service providers filterable by category, search query, and active status.
 */
export async function getAllServiceProviders({
  category = 'All',
  query = '',
  activeOnly = false,
} = {}) {
  const conditions = [];
  const params = [];

  if (activeOnly) {
    conditions.push("LOWER(sp.status) = 'active'");
  }
  if (category && category !== 'All') {
    conditions.push('LOWER(sp.service_category) = LOWER(?)');
    params.push(String(category).trim());
  }
  const q = String(query || '').trim();
  if (q) {
    const pattern = `%${escapeLikePattern(q)}%`;
    conditions.push(`(
      sp.name LIKE ? ESCAPE '\\'
      OR sp.phone LIKE ? ESCAPE '\\'
      OR sp.service_category LIKE ? ESCAPE '\\'
    )`);
    params.push(pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeQuery(
    `SELECT
       sp.*,
       (
         SELECT COUNT(*)
         FROM ${TABLE_NAMES.MAINTENANCE} m
         WHERE m.assigned_technician_id = sp.id
       ) AS assigned_requests_count
     FROM ${TABLE_NAMES.SERVICE_PROVIDERS} sp
     ${whereSql}
     ORDER BY CASE WHEN LOWER(sp.status) = 'active' THEN 0 ELSE 1 END,
              LOWER(sp.name) ASC;`,
    params
  );

  return rows.map(mapServiceProviderRow);
}

/**
 * Retrieves a single service provider by ID.
 */
export async function getServiceProviderById(providerId, dbOverride = null) {
  const id = assertValidId(providerId, 'service provider ID');
  const row = await queryFirst(
    `SELECT
       sp.*,
       (
         SELECT COUNT(*)
         FROM ${TABLE_NAMES.MAINTENANCE} m
         WHERE m.assigned_technician_id = sp.id
       ) AS assigned_requests_count
     FROM ${TABLE_NAMES.SERVICE_PROVIDERS} sp
     WHERE sp.id = ?
     LIMIT 1;`,
    [id],
    dbOverride
  );
  return mapServiceProviderRow(row);
}

/**
 * Updates an existing service provider and propagates display name onto linked open requests.
 */
export async function updateServiceProvider(providerId, updates = {}) {
  const id = assertValidId(providerId, 'service provider ID');
  const existing = await getServiceProviderById(id);
  if (!existing) {
    throw new Error('Service provider record not found.');
  }

  const merged = {
    name: updates.name !== undefined ? String(updates.name).trim() : existing.name,
    phone: updates.phone !== undefined ? String(updates.phone).trim() : existing.phone,
    serviceCategory:
      updates.serviceCategory !== undefined
        ? String(updates.serviceCategory).trim()
        : existing.serviceCategory,
    assignedDate:
      updates.assignedDate !== undefined
        ? String(updates.assignedDate || '').trim()
        : existing.assignedDate,
    notes: updates.notes !== undefined ? String(updates.notes || '').trim() : existing.notes,
    status:
      updates.status !== undefined
        ? String(updates.status).trim().toLowerCase() === 'inactive'
          ? 'inactive'
          : 'active'
        : existing.rawStatus,
  };

  const validation = validateServiceProviderForm(merged);
  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors).find(Boolean);
    const err = new Error(firstMsg || 'Invalid technician details.');
    err.validationErrors = validation.errors;
    throw err;
  }

  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    await runStatement(
      `UPDATE ${TABLE_NAMES.SERVICE_PROVIDERS}
       SET name = ?,
           phone = ?,
           service_category = ?,
           assigned_date = ?,
           notes = ?,
           status = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        merged.name,
        validation.normalizedPhone,
        merged.serviceCategory,
        merged.assignedDate || null,
        merged.notes,
        merged.status,
        nowIso,
        id,
      ],
      txn
    );

    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE}
       SET assigned_person = ?, updated_at = ?
       WHERE assigned_technician_id = ?;`,
      [merged.name, nowIso, id],
      txn
    );
  });

  return getServiceProviderById(id);
}

/**
 * Deactivates a technician if linked to historical maintenance jobs, or deletes when unlinked.
 */
export async function deleteServiceProviderSafely(providerId) {
  const id = assertValidId(providerId, 'service provider ID');
  let outcome = { deleted: false, deactivated: false, id };

  await runTransaction(async (txn) => {
    const existing = await getServiceProviderById(id, txn);
    if (!existing) {
      throw new Error('Service provider record not found.');
    }

    const usageRow = await queryFirst(
      `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.MAINTENANCE}
       WHERE assigned_technician_id = ?;`,
      [id],
      txn
    );
    const linkedCount = Number(usageRow?.count) || 0;

    if (linkedCount > 0) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.SERVICE_PROVIDERS}
         SET status = 'inactive', updated_at = ?
         WHERE id = ?;`,
        [new Date().toISOString(), id],
        txn
      );
      outcome = { deleted: false, deactivated: true, id, linkedCount };
      return;
    }

    await runStatement(
      `DELETE FROM ${TABLE_NAMES.SERVICE_PROVIDERS} WHERE id = ?;`,
      [id],
      txn
    );
    outcome = { deleted: true, deactivated: false, id, linkedCount: 0 };
  });

  return outcome;
}
