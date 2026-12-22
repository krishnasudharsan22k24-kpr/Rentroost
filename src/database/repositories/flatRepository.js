import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { validateFlatForm } from '../../utils/validators';

const ALLOWED_UNASSIGNED_STATUSES = ['vacant', 'maintenance', 'inactive'];

const FLAT_SELECT = `
  SELECT
    f.*,
    p.property_name AS property_name,
    t.full_name AS tenant_name
  FROM ${TABLE_NAMES.FLATS} f
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = f.property_id
  LEFT JOIN ${TABLE_NAMES.AGREEMENTS} a
    ON a.flat_id = f.id AND LOWER(a.status) = 'active'
  LEFT JOIN ${TABLE_NAMES.TENANTS} t
    ON t.id = a.tenant_id
`;

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function assertValidId(id, label = 'flat ID') {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new Error(`A valid ${label} is required.`);
  }
  return id.trim();
}

function formatStatusLabel(status = 'vacant') {
  const normalized = String(status || 'vacant').trim().toLowerCase();
  if (normalized === 'occupied') return 'Occupied';
  if (normalized === 'maintenance') return 'Maintenance';
  if (normalized === 'inactive') return 'Inactive';
  return 'Vacant';
}

function formatValidationMessage(errors = {}) {
  const firstError = Object.values(errors).find(Boolean);
  return firstError || 'Please complete all required flat fields correctly.';
}

function normalizeFlatPayload(input = {}, fallback = {}) {
  const pick = (camel, snake, defaultVal = '') => {
    if (input[camel] !== undefined) return input[camel];
    if (input[snake] !== undefined) return input[snake];
    if (fallback[camel] !== undefined) return fallback[camel];
    if (fallback[snake] !== undefined) return fallback[snake];
    return defaultVal;
  };

  const propertyId = String(pick('propertyId', 'property_id', '')).trim();
  const flatNumber = String(pick('flatNumber', 'flat_number', '')).trim();
  const floorNumberRaw = pick('floorNumber', 'floor_number', '');
  const monthlyRentRaw = pick('monthlyRent', 'monthly_rent', '');
  const bedroomsRaw = pick('bedrooms', 'bedrooms', '');
  const bathroomsRaw = pick('bathrooms', 'bathrooms', '');
  const description = String(pick('description', 'description', '')).trim();

  const validation = validateFlatForm({
    flatNumber,
    floorNumber: floorNumberRaw,
    monthlyRent: monthlyRentRaw,
    bedrooms: bedroomsRaw,
    bathrooms: bathroomsRaw,
    description,
  });

  if (!validation.isValid) {
    const err = new Error(formatValidationMessage(validation.errors));
    err.validationErrors = validation.errors;
    throw err;
  }

  return {
    property_id: propertyId,
    flat_number: flatNumber,
    floor_number: Number(floorNumberRaw),
    monthly_rent: Number(monthlyRentRaw),
    bedrooms: Number(bedroomsRaw),
    bathrooms: Number(bathroomsRaw),
    description,
  };
}

/**
 * Maps a joined SQLite flat row into the UI flat model.
 */
export function mapFlatRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    propertyId: row.property_id,
    propertyName: row.property_name || '',
    flatNumber: row.flat_number || '',
    floorNumber: Math.max(0, Number(row.floor_number) || 0),
    monthlyRent: Math.max(0, Number(row.monthly_rent) || 0),
    bedrooms: Math.max(0, Number(row.bedrooms) || 0),
    bathrooms: Math.max(0, Number(row.bathrooms) || 0),
    description: row.description || '',
    status: formatStatusLabel(row.status),
    rawStatus: String(row.status || 'vacant').toLowerCase(),
    tenantName: row.tenant_name || '',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Creates a new flat linked to a property, verifying property existence,
 * capacity limits (total_flats), duplicate flat numbers, and defaulting status to vacant.
 */
export async function createFlat(flatInput = {}) {
  const normalized = normalizeFlatPayload(flatInput);
  const propertyId = assertValidId(normalized.property_id, 'property ID');

  const requestedStatus = String(flatInput.status || 'vacant').trim().toLowerCase();
  if (requestedStatus === 'occupied') {
    throw new Error(
      'Flats cannot be marked occupied without an active tenant assignment.'
    );
  }
  const safeStatus = ALLOWED_UNASSIGNED_STATUSES.includes(requestedStatus)
    ? requestedStatus
    : 'vacant';

  const id = generateId('flat');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const property = await queryFirst(
      `SELECT id, property_name, total_flats FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
      [propertyId],
      txn
    );
    if (!property) {
      throw new Error('Selected property does not exist.');
    }

    const countRow = await queryFirst(
      `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?;`,
      [propertyId],
      txn
    );
    const existingCount = Number(countRow?.count) || 0;
    const maxCapacity = Math.max(0, Number(property.total_flats) || 0);
    if (existingCount >= maxCapacity) {
      throw new Error(
        `Flat capacity reached: "${property.property_name}" allows up to ${maxCapacity} flat(s). Edit the property to increase Total Flats.`
      );
    }

    const duplicate = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.FLATS}
       WHERE property_id = ? AND LOWER(TRIM(flat_number)) = LOWER(TRIM(?))
       LIMIT 1;`,
      [propertyId, normalized.flat_number],
      txn
    );
    if (duplicate) {
      throw new Error(
        `Flat "${normalized.flat_number}" already exists in "${property.property_name}".`
      );
    }

    await insertRecord(
      TABLE_NAMES.FLATS,
      {
        id,
        ...normalized,
        property_id: propertyId,
        status: safeStatus,
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );
  });

  return getFlatById(id);
}

/**
 * Retrieves all flats across properties, with optional occupancy status filter.
 */
export async function getAllFlats({ status = 'All' } = {}) {
  const params = [];
  const clauses = [];

  if (status && String(status).toLowerCase() !== 'all') {
    clauses.push('LOWER(f.status) = LOWER(?)');
    params.push(String(status).trim());
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${FLAT_SELECT}
     ${whereSql}
     ORDER BY p.property_name COLLATE NOCASE ASC, f.floor_number ASC, f.flat_number COLLATE NOCASE ASC;`,
    params
  );
  return rows.map(mapFlatRow);
}

/**
 * Retrieves flats belonging to a specific property, with optional status filter.
 */
export async function getFlatsByPropertyId(propertyId, { status = 'All' } = {}) {
  const validPropertyId = assertValidId(propertyId, 'property ID');
  const params = [validPropertyId];
  const clauses = ['f.property_id = ?'];

  if (status && String(status).toLowerCase() !== 'all') {
    clauses.push('LOWER(f.status) = LOWER(?)');
    params.push(String(status).trim());
  }

  const rows = await executeQuery(
    `${FLAT_SELECT}
     WHERE ${clauses.join(' AND ')}
     ORDER BY f.floor_number ASC, f.flat_number COLLATE NOCASE ASC;`,
    params
  );
  return rows.map(mapFlatRow);
}

/**
 * Retrieves a single flat by ID, or null if not found.
 */
export async function getFlatById(flatId, dbOverride = null) {
  if (!flatId || typeof flatId !== 'string' || !flatId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${FLAT_SELECT}
     WHERE f.id = ?
     LIMIT 1;`,
    [flatId.trim()],
    dbOverride
  );
  return mapFlatRow(row);
}

/**
 * Searches flats by flat number, floor, tenant name, or property name with optional
 * propertyId and occupancy status filters.
 */
export async function searchFlats({
  query = '',
  propertyId = null,
  status = 'All',
} = {}) {
  const trimmedQuery = String(query || '').trim();
  const params = [];
  const clauses = [];

  if (propertyId && String(propertyId).trim()) {
    clauses.push('f.property_id = ?');
    params.push(String(propertyId).trim());
  }

  if (status && String(status).toLowerCase() !== 'all') {
    clauses.push('LOWER(f.status) = LOWER(?)');
    params.push(String(status).trim());
  }

  if (trimmedQuery) {
    const pattern = `%${escapeLikePattern(trimmedQuery)}%`;
    clauses.push(
      `(f.flat_number LIKE ? ESCAPE '\\'
        OR CAST(f.floor_number AS TEXT) LIKE ? ESCAPE '\\'
        OR f.description LIKE ? ESCAPE '\\'
        OR p.property_name LIKE ? ESCAPE '\\'
        OR COALESCE(t.full_name, '') LIKE ? ESCAPE '\\')`
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${FLAT_SELECT}
     ${whereSql}
     ORDER BY p.property_name COLLATE NOCASE ASC, f.floor_number ASC, f.flat_number COLLATE NOCASE ASC;`,
    params
  );

  return rows.map(mapFlatRow);
}

/**
 * Updates flat details while preserving property integrity, preventing duplicate flat numbers,
 * and preventing manual occupancy changes without an active tenant agreement.
 */
export async function updateFlat(flatId, updates = {}) {
  const id = assertValidId(flatId, 'flat ID');

  await runTransaction(async (txn) => {
    const existing = await getFlatById(id, txn);
    if (!existing) {
      throw new Error('Flat record not found.');
    }

    const normalized = normalizeFlatPayload(updates, existing);
    const targetPropertyId = normalized.property_id || existing.propertyId;

    if (targetPropertyId !== existing.propertyId) {
      const targetProp = await queryFirst(
        `SELECT id, property_name, total_flats FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
        [targetPropertyId],
        txn
      );
      if (!targetProp) {
        throw new Error('Target property does not exist.');
      }

      const [linkedAgreements, linkedPayments] = await Promise.all([
        queryFirst(
          `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.AGREEMENTS} WHERE flat_id = ?;`,
          [id],
          txn
        ),
        queryFirst(
          `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.PAYMENTS} WHERE flat_id = ?;`,
          [id],
          txn
        ),
      ]);
      if (
        existing.rawStatus === 'occupied' ||
        (Number(linkedAgreements?.count) || 0) > 0 ||
        (Number(linkedPayments?.count) || 0) > 0
      ) {
        throw new Error(
          'Cannot move a flat to another property while it is occupied or linked to agreements or payments.'
        );
      }

      const targetCountRow = await queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?;`,
        [targetPropertyId],
        txn
      );
      if ((Number(targetCountRow?.count) || 0) >= (Number(targetProp.total_flats) || 0)) {
        throw new Error(
          `Target property "${targetProp.property_name}" has reached its flat capacity.`
        );
      }
    }

    let nextStatus = existing.rawStatus || 'vacant';
    if (updates.status !== undefined) {
      const requestedStatus = String(updates.status || '').trim().toLowerCase();
      if (requestedStatus !== nextStatus) {
        if (requestedStatus === 'occupied') {
          const activeAgreement = await queryFirst(
            `SELECT id FROM ${TABLE_NAMES.AGREEMENTS} WHERE flat_id = ? AND LOWER(status) = 'active' LIMIT 1;`,
            [id],
            txn
          );
          if (!activeAgreement) {
            throw new Error(
              'Flats cannot be marked occupied without an active tenant assignment.'
            );
          }
        }
        if (
          requestedStatus === 'occupied' ||
          ALLOWED_UNASSIGNED_STATUSES.includes(requestedStatus)
        ) {
          nextStatus = requestedStatus;
        }
      }
    }

    const duplicate = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.FLATS}
       WHERE property_id = ? AND LOWER(TRIM(flat_number)) = LOWER(TRIM(?)) AND id != ?
       LIMIT 1;`,
      [targetPropertyId, normalized.flat_number, id],
      txn
    );
    if (duplicate) {
      throw new Error(
        `Flat "${normalized.flat_number}" already exists in this property.`
      );
    }

    const nowIso = new Date().toISOString();
    await runStatement(
      `UPDATE ${TABLE_NAMES.FLATS}
       SET property_id = ?,
           flat_number = ?,
           floor_number = ?,
           monthly_rent = ?,
           bedrooms = ?,
           bathrooms = ?,
           description = ?,
           status = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        targetPropertyId,
        normalized.flat_number,
        normalized.floor_number,
        normalized.monthly_rent,
        normalized.bedrooms,
        normalized.bathrooms,
        normalized.description,
        nextStatus,
        nowIso,
        id,
      ],
      txn
    );
  });

  return getFlatById(id);
}

/**
 * Safely deletes a flat inside a transaction only when it is not occupied and has no linked
 * rental agreements or historical rent payments.
 */
export async function deleteFlat(flatId) {
  const id = assertValidId(flatId, 'flat ID');
  let result = { deleted: false, flatId: id, propertyId: '' };

  await runTransaction(async (txn) => {
    const existing = await getFlatById(id, txn);
    if (!existing) {
      throw new Error('Flat record not found.');
    }

    const [agreementsRow, paymentsRow] = await Promise.all([
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.AGREEMENTS} WHERE flat_id = ?;`,
        [id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.PAYMENTS} WHERE flat_id = ?;`,
        [id],
        txn
      ),
    ]);

    const blockers = [];
    if (existing.rawStatus === 'occupied') {
      blockers.push('an occupied tenant assignment');
    }
    const agreementCount = Number(agreementsRow?.count) || 0;
    const paymentCount = Number(paymentsRow?.count) || 0;
    if (agreementCount > 0) {
      blockers.push(`${agreementCount} rental agreement record(s)`);
    }
    if (paymentCount > 0) {
      blockers.push(`${paymentCount} historical rent payment record(s)`);
    }

    if (blockers.length > 0) {
      throw new Error(
        `Cannot delete Flat "${existing.flatNumber}" because it is linked to ${blockers.join(', ')}.`
      );
    }

    await runStatement(
      `DELETE FROM ${TABLE_NAMES.FLATS} WHERE id = ?;`,
      [id],
      txn
    );

    result = {
      deleted: true,
      flatId: id,
      propertyId: existing.propertyId,
    };
  });

  return result;
}

/**
 * Computes flat inventory & expected rent metrics globally or for a single property.
 */
export async function getFlatStatistics(propertyId = null) {
  const params = [];
  let whereSql = '';

  if (propertyId && String(propertyId).trim()) {
    whereSql = 'WHERE property_id = ?';
    params.push(String(propertyId).trim());
  }

  const row = await queryFirst(
    `SELECT
       COUNT(*) AS total_flats,
       COALESCE(SUM(CASE WHEN LOWER(status) = 'occupied' THEN 1 ELSE 0 END), 0) AS occupied_flats,
       COALESCE(SUM(CASE WHEN LOWER(status) = 'vacant' THEN 1 ELSE 0 END), 0) AS vacant_flats,
       COALESCE(SUM(CASE WHEN LOWER(status) = 'maintenance' THEN 1 ELSE 0 END), 0) AS maintenance_flats,
       COALESCE(SUM(CASE WHEN LOWER(status) = 'inactive' THEN 1 ELSE 0 END), 0) AS inactive_flats,
       COALESCE(SUM(CASE WHEN LOWER(COALESCE(status, 'vacant')) != 'inactive' THEN COALESCE(monthly_rent, 0) ELSE 0 END), 0) AS expected_monthly_rent
     FROM ${TABLE_NAMES.FLATS}
     ${whereSql};`,
    params
  );

  const totalFlats = Number(row?.total_flats) || 0;
  const occupiedFlats = Number(row?.occupied_flats) || 0;
  const vacantFlats = Number(row?.vacant_flats) || 0;
  const maintenanceFlats = Number(row?.maintenance_flats) || 0;
  const inactiveFlats = Number(row?.inactive_flats) || 0;
  const expectedMonthlyRent = Number(row?.expected_monthly_rent) || 0;
  const occupancyPercentage =
    totalFlats > 0 ? Math.round((occupiedFlats / totalFlats) * 100) : 0;

  return {
    totalFlats,
    occupiedFlats,
    vacantFlats,
    maintenanceFlats,
    inactiveFlats,
    expectedMonthlyRent,
    monthlyRentalValue: expectedMonthlyRent,
    occupancyPercentage,
  };
}
