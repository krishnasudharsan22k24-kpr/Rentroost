import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { validatePropertyForm } from '../../utils/validators';

const PROPERTY_AGGREGATE_SELECT = `
  SELECT
    p.*,
    COUNT(DISTINCT f.id) AS added_flats_count,
    COALESCE(SUM(CASE WHEN ta.id IS NOT NULL THEN 1 ELSE 0 END), 0) AS occupied_flats_count,
    COALESCE(SUM(CASE WHEN ta.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) IN ('vacant', 'occupied') THEN 1 ELSE 0 END), 0) AS vacant_flats_count,
    COALESCE(SUM(CASE WHEN LOWER(COALESCE(f.status, 'vacant')) != 'inactive' THEN COALESCE(f.monthly_rent, 0) ELSE 0 END), 0) AS monthly_rental_value
  FROM ${TABLE_NAMES.PROPERTIES} p
  LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.property_id = p.id
  LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
    ON ta.flat_id = f.id AND LOWER(ta.status) = 'active'
`;

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function assertValidPropertyId(propertyId) {
  if (!propertyId || typeof propertyId !== 'string' || !propertyId.trim()) {
    throw new Error('A valid property ID is required.');
  }
  return propertyId.trim();
}

function formatValidationMessage(errors = {}) {
  const firstError = Object.values(errors).find(Boolean);
  return firstError || 'Please complete all required property fields correctly.';
}

function normalizePropertyPayload(input = {}, fallback = {}) {
  const pick = (camel, snake, defaultVal = '') => {
    if (input[camel] !== undefined) return input[camel];
    if (input[snake] !== undefined) return input[snake];
    if (fallback[camel] !== undefined) return fallback[camel];
    if (fallback[snake] !== undefined) return fallback[snake];
    return defaultVal;
  };

  const name = String(pick('name', 'property_name', '')).trim();
  const propertyType = String(pick('propertyType', 'property_type', 'Apartment')).trim() || 'Apartment';
  const address = String(pick('address', 'address', '')).trim();
  const city = String(pick('city', 'city', '')).trim();
  const state = String(pick('state', 'state', '')).trim();
  const pinCode = String(pick('pinCode', 'pincode', '')).trim();
  const floorsRaw = pick('floors', 'number_of_floors', '');
  const totalFlatsRaw = pick('totalFlats', 'total_flats', '');
  const description = String(pick('description', 'description', '')).trim();

  const validation = validatePropertyForm({
    name,
    propertyType,
    address,
    city,
    state,
    pinCode,
    floors: floorsRaw,
    totalFlats: totalFlatsRaw,
    description,
  });

  if (!validation.isValid) {
    const err = new Error(formatValidationMessage(validation.errors));
    err.validationErrors = validation.errors;
    throw err;
  }

  return {
    property_name: name,
    property_type: propertyType,
    address,
    city,
    state,
    pincode: pinCode,
    number_of_floors: Number(floorsRaw),
    total_flats: Number(totalFlatsRaw),
    description,
  };
}

/**
 * Maps a joined SQLite property + flat-aggregate row into UI-friendly property model.
 */
export function mapPropertyRow(row) {
  if (!row) return null;

  const configuredTotalFlats = Math.max(0, Number(row.total_flats) || 0);
  const addedFlatsCount = Math.max(0, Number(row.added_flats_count) || 0);
  const occupiedFlats = Math.max(0, Number(row.occupied_flats_count) || 0);
  const registeredVacantFlats = Math.max(0, Number(row.vacant_flats_count) || 0);
  const effectiveTotalFlats = Math.max(configuredTotalFlats, addedFlatsCount);
  const vacantFlats = Math.max(0, effectiveTotalFlats - occupiedFlats);
  const occupancyPercentage =
    effectiveTotalFlats > 0
      ? Math.round((occupiedFlats / effectiveTotalFlats) * 100)
      : 0;

  return {
    id: row.id,
    name: row.property_name || '',
    propertyName: row.property_name || '',
    propertyType: row.property_type || 'Apartment',
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    pinCode: row.pincode || '',
    pincode: row.pincode || '',
    floors: Math.max(0, Number(row.number_of_floors) || 0),
    numberOfFloors: Math.max(0, Number(row.number_of_floors) || 0),
    totalFlats: configuredTotalFlats,
    effectiveTotalFlats,
    addedFlatsCount,
    occupiedFlats,
    vacantFlats,
    registeredVacantFlats,
    occupancyPercentage,
    monthlyRentalValue: Number(row.monthly_rental_value) || 0,
    description: row.description || '',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Validates and persists a new property record in SQLite.
 */
export async function createProperty(propertyInput = {}) {
  const normalized = normalizePropertyPayload(propertyInput);
  const nowIso = new Date().toISOString();
  const id = generateId('prop');

  await insertRecord(TABLE_NAMES.PROPERTIES, {
    id,
    ...normalized,
    created_at: nowIso,
    updated_at: nowIso,
  });

  return getPropertyById(id);
}

/**
 * Retrieves all saved properties from SQLite with computed flat and rental statistics.
 */
export async function getAllProperties() {
  const rows = await executeQuery(
    `${PROPERTY_AGGREGATE_SELECT}
     GROUP BY p.id
     ORDER BY datetime(p.created_at) DESC, p.property_name COLLATE NOCASE ASC;`
  );
  return rows.map(mapPropertyRow);
}

/**
 * Retrieves a single property by ID with computed flat statistics, or null if missing.
 */
export async function getPropertyById(propertyId, dbOverride = null) {
  if (!propertyId || typeof propertyId !== 'string' || !propertyId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${PROPERTY_AGGREGATE_SELECT}
     WHERE p.id = ?
     GROUP BY p.id
     LIMIT 1;`,
    [propertyId.trim()],
    dbOverride
  );
  return mapPropertyRow(row);
}

/**
 * Searches saved properties by name, address, city, state, PIN code, or property type.
 */
export async function searchProperties(query = '') {
  const trimmed = String(query || '').trim();
  if (!trimmed) {
    return getAllProperties();
  }

  const pattern = `%${escapeLikePattern(trimmed)}%`;
  const rows = await executeQuery(
    `${PROPERTY_AGGREGATE_SELECT}
     WHERE p.property_name LIKE ? ESCAPE '\\'
        OR p.address LIKE ? ESCAPE '\\'
        OR p.city LIKE ? ESCAPE '\\'
        OR p.state LIKE ? ESCAPE '\\'
        OR p.pincode LIKE ? ESCAPE '\\'
        OR p.property_type LIKE ? ESCAPE '\\'
     GROUP BY p.id
     ORDER BY datetime(p.created_at) DESC, p.property_name COLLATE NOCASE ASC;`,
    [pattern, pattern, pattern, pattern, pattern, pattern]
  );

  return rows.map(mapPropertyRow);
}

/**
 * Updates an existing property record and enforces flat-capacity integrity.
 */
export async function updateProperty(propertyId, updates = {}) {
  const id = assertValidPropertyId(propertyId);
  const existing = await getPropertyById(id);
  if (!existing) {
    throw new Error('Property record not found.');
  }

  const normalized = normalizePropertyPayload(updates, existing);

  if (normalized.total_flats < existing.addedFlatsCount) {
    throw new Error(
      `Total flats cannot be less than the ${existing.addedFlatsCount} flat(s) currently saved for this property.`
    );
  }

  const nowIso = new Date().toISOString();
  await runStatement(
    `UPDATE ${TABLE_NAMES.PROPERTIES}
     SET property_name = ?,
         property_type = ?,
         address = ?,
         city = ?,
         state = ?,
         pincode = ?,
         number_of_floors = ?,
         total_flats = ?,
         description = ?,
         updated_at = ?
     WHERE id = ?;`,
    [
      normalized.property_name,
      normalized.property_type,
      normalized.address,
      normalized.city,
      normalized.state,
      normalized.pincode,
      normalized.number_of_floors,
      normalized.total_flats,
      normalized.description,
      nowIso,
      id,
    ]
  );

  return getPropertyById(id);
}

/**
 * Safely deletes a property inside a transaction only when it has no active tenant assignments,
 * rental agreements, historical payments, maintenance requests, or expenses.
 * Unassigned flats belonging solely to this property are deleted transactionally.
 */
export async function deleteProperty(propertyId) {
  const id = assertValidPropertyId(propertyId);

  let result = { deleted: false, propertyId: id, deletedFlatsCount: 0 };

  await runTransaction(async (txn) => {
    const existing = await getPropertyById(id, txn);
    if (!existing) {
      throw new Error('Property record not found.');
    }

    const [
      occupiedRow,
      assignmentsRow,
      agreementsRow,
      paymentsRow,
      maintenanceRow,
      expensesRow,
      unassignedFlatsRow,
    ] = await Promise.all([
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS}
         WHERE LOWER(status) = 'active'
           AND (property_id = ? OR flat_id IN (SELECT id FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?));`,
        [id, id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS}
         WHERE property_id = ? OR flat_id IN (SELECT id FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?);`,
        [id, id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.AGREEMENTS}
         WHERE property_id = ? OR flat_id IN (SELECT id FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?);`,
        [id, id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.PAYMENTS}
         WHERE property_id = ? OR flat_id IN (SELECT id FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?);`,
        [id, id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.MAINTENANCE}
         WHERE property_id = ? OR flat_id IN (SELECT id FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?);`,
        [id, id],
        txn
      ),
      queryFirst(
        `SELECT
           (SELECT COUNT(*) FROM ${TABLE_NAMES.EXPENSES} WHERE property_id = ?) +
           (SELECT COUNT(*) FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} WHERE property_id = ?) AS count;`,
        [id, id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?;`,
        [id],
        txn
      ),
    ]);

    const blockers = [];
    const occupiedCount = Number(occupiedRow?.count) || 0;
    const totalAssignmentsCount = Number(assignmentsRow?.count) || 0;
    const historicalAssignmentsCount = Math.max(0, totalAssignmentsCount - occupiedCount);
    const agreementsCount = Number(agreementsRow?.count) || 0;
    const paymentsCount = Number(paymentsRow?.count) || 0;
    const maintenanceCount = Number(maintenanceRow?.count) || 0;
    const expensesCount = Number(expensesRow?.count) || 0;

    if (occupiedCount > 0) {
      blockers.push(`${occupiedCount} active tenant assignment(s)`);
    }
    if (historicalAssignmentsCount > 0) {
      blockers.push(`${historicalAssignmentsCount} historical tenant assignment record(s)`);
    }
    if (agreementsCount > 0) {
      blockers.push(`${agreementsCount} rental agreement record(s)`);
    }
    if (paymentsCount > 0) {
      blockers.push(`${paymentsCount} historical rent payment record(s)`);
    }
    if (maintenanceCount > 0) {
      blockers.push(`${maintenanceCount} maintenance record(s)`);
    }
    if (expensesCount > 0) {
      blockers.push(`${expensesCount} expense record(s)`);
    }

    if (blockers.length > 0) {
      throw new Error(
        `Cannot delete "${existing.name}" because it is linked to ${blockers.join(', ')}. Historical tenant and financial records cannot be deleted.`
      );
    }

    const unassignedCount = Number(unassignedFlatsRow?.count) || 0;
    if (unassignedCount > 0) {
      await runStatement(
        `DELETE FROM ${TABLE_NAMES.FLATS} WHERE property_id = ?;`,
        [id],
        txn
      );
    }

    await runStatement(
      `DELETE FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ?;`,
      [id],
      txn
    );

    result = {
      deleted: true,
      propertyId: id,
      deletedFlatsCount: unassignedCount,
    };
  });

  return result;
}

/**
 * Computes live portfolio property and unit occupancy statistics from SQLite.
 */
export async function getPropertyStatistics() {
  const properties = await getAllProperties();

  const summary = properties.reduce(
    (acc, item) => {
      acc.totalProperties += 1;
      acc.configuredTotalFlats += item.totalFlats;
      acc.addedFlatsCount += item.addedFlatsCount;
      acc.totalFlats += item.effectiveTotalFlats;
      acc.occupiedFlats += item.occupiedFlats;
      acc.vacantFlats += item.vacantFlats;
      acc.totalExpectedMonthlyRent += item.monthlyRentalValue;
      return acc;
    },
    {
      totalProperties: 0,
      configuredTotalFlats: 0,
      addedFlatsCount: 0,
      totalFlats: 0,
      occupiedFlats: 0,
      vacantFlats: 0,
      totalExpectedMonthlyRent: 0,
      occupancyPercentage: 0,
    }
  );

  summary.occupancyPercentage =
    summary.totalFlats > 0
      ? Math.round((summary.occupiedFlats / summary.totalFlats) * 100)
      : 0;

  return summary;
}
