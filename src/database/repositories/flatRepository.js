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
import { recordPropertyActivity } from './propertyActivityRepository';

const ALLOWED_UNASSIGNED_STATUSES = [
  'vacant',
  'reserved',
  'maintenance',
  'under_maintenance',
  'under maintenance',
  'unavailable',
  'inactive',
];

function normalizeFlatStatusToken(status = 'vacant') {
  const normalized = String(status || 'vacant').trim().toLowerCase();
  if (normalized === 'occupied') return 'occupied';
  if (normalized === 'reserved') return 'reserved';
  if (
    normalized === 'maintenance' ||
    normalized === 'under_maintenance' ||
    normalized === 'under maintenance'
  ) {
    return 'maintenance';
  }
  if (normalized === 'unavailable' || normalized === 'inactive') {
    return 'inactive';
  }
  return 'vacant';
}

const FLAT_SELECT = `
  SELECT
    f.*,
    p.property_name AS property_name,
    ta.id AS active_assignment_id,
    ta.tenant_id AS active_tenant_id,
    t.status AS active_tenant_status,
    t.joining_date AS tenant_joining_date,
    t.expected_move_out_date AS tenant_expected_move_out_date,
    a.id AS active_agreement_id,
    a.start_date AS agreement_start_date,
    a.end_date AS agreement_end_date,
    COALESCE(t.full_name, ag_t.full_name) AS tenant_name,
    CASE
      WHEN ta.id IS NOT NULL AND LOWER(COALESCE(t.status, 'active')) = 'upcoming' THEN 'reserved'
      WHEN ta.id IS NOT NULL THEN 'occupied'
      WHEN a.id IS NOT NULL AND date(COALESCE(a.end_date, '9999-12-31')) >= date('now', 'localtime') THEN
        CASE
          WHEN LOWER(COALESCE(f.status, 'vacant')) = 'reserved' THEN 'reserved'
          ELSE 'occupied'
        END
      WHEN LOWER(COALESCE(f.status, 'vacant')) = 'occupied' THEN 'vacant'
      WHEN LOWER(COALESCE(f.status, 'vacant')) IN ('under_maintenance', 'under maintenance', 'maintenance') THEN 'maintenance'
      WHEN LOWER(COALESCE(f.status, 'vacant')) IN ('unavailable', 'inactive') THEN 'inactive'
      ELSE LOWER(COALESCE(f.status, 'vacant'))
    END AS resolved_status
  FROM ${TABLE_NAMES.FLATS} f
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = f.property_id
  LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
    ON ta.flat_id = f.id AND LOWER(ta.status) = 'active'
  LEFT JOIN ${TABLE_NAMES.TENANTS} t
    ON t.id = ta.tenant_id
  LEFT JOIN ${TABLE_NAMES.AGREEMENTS} a
    ON a.id = (
      SELECT ag2.id
      FROM ${TABLE_NAMES.AGREEMENTS} ag2
      LEFT JOIN ${TABLE_NAMES.TENANTS} ag2_t ON ag2_t.id = ag2.tenant_id
      LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ag2_ta ON ag2_ta.id = ag2.tenant_assignment_id
      WHERE ag2.flat_id = f.id
        AND LOWER(COALESCE(ag2.status, 'active')) IN ('active', 'expiring soon', 'expiring_soon')
        AND LOWER(COALESCE(ag2_t.status, 'active')) NOT IN ('vacated', 'inactive')
        AND LOWER(COALESCE(ag2_ta.status, 'active')) = 'active'
      ORDER BY date(ag2.end_date) DESC, datetime(ag2.created_at) DESC
      LIMIT 1
    )
  LEFT JOIN ${TABLE_NAMES.TENANTS} ag_t
    ON ag_t.id = a.tenant_id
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

function buildStatusWhereClause(status = 'All', params = []) {
  const normalized = String(status || 'All').trim().toLowerCase();
  if (!normalized || normalized === 'all') {
    return null;
  }
  if (normalized === 'occupied') {
    return "((ta.id IS NOT NULL AND LOWER(COALESCE(t.status, 'active')) != 'upcoming') OR (ta.id IS NULL AND a.id IS NOT NULL AND date(COALESCE(a.end_date, '9999-12-31')) >= date('now', 'localtime') AND LOWER(COALESCE(f.status, 'vacant')) != 'reserved'))";
  }
  if (normalized === 'reserved') {
    return "((ta.id IS NOT NULL AND LOWER(COALESCE(t.status, 'active')) = 'upcoming') OR (ta.id IS NULL AND (a.id IS NULL OR date(COALESCE(a.end_date, '9999-12-31')) < date('now', 'localtime') OR LOWER(COALESCE(f.status, 'vacant')) = 'reserved') AND LOWER(COALESCE(f.status, 'vacant')) = 'reserved'))";
  }
  if (
    normalized === 'maintenance' ||
    normalized === 'under maintenance' ||
    normalized === 'under_maintenance'
  ) {
    return "ta.id IS NULL AND (a.id IS NULL OR date(COALESCE(a.end_date, '9999-12-31')) < date('now', 'localtime')) AND LOWER(COALESCE(f.status, 'vacant')) IN ('maintenance', 'under_maintenance', 'under maintenance')";
  }
  if (normalized === 'unavailable' || normalized === 'inactive') {
    return "ta.id IS NULL AND (a.id IS NULL OR date(COALESCE(a.end_date, '9999-12-31')) < date('now', 'localtime')) AND LOWER(COALESCE(f.status, 'vacant')) IN ('inactive', 'unavailable')";
  }
  if (normalized === 'vacant') {
    return "ta.id IS NULL AND (a.id IS NULL OR date(COALESCE(a.end_date, '9999-12-31')) < date('now', 'localtime')) AND LOWER(COALESCE(f.status, 'vacant')) IN ('vacant', 'occupied')";
  }
  params.push(normalized);
  return "ta.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) = ?";
}

function formatValidationMessage(errors = {}) {
  const firstError = Object.values(errors).find(Boolean);
  return firstError || 'Please complete all required flat fields correctly.';
}

function formatStatusLabel(status = 'vacant') {
  const normalized = String(status || 'vacant').trim().toLowerCase();
  if (normalized === 'occupied') return 'Occupied';
  if (normalized === 'reserved') return 'Reserved';
  if (
    normalized === 'maintenance' ||
    normalized === 'under_maintenance' ||
    normalized === 'under maintenance'
  ) {
    return 'Under Maintenance';
  }
  if (normalized === 'unavailable' || normalized === 'inactive') {
    return 'Unavailable';
  }
  return 'Vacant';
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
  const blockWing = String(pick('blockWing', 'block_wing', '')).trim();
  const floorNumberRaw = pick('floorNumber', 'floor_number', '');
  const flatType = String(pick('flatType', 'flat_type', '')).trim();
  const furnishingStatus = String(pick('furnishingStatus', 'furnishing_status', '')).trim();
  const monthlyRentRaw = pick('monthlyRent', 'monthly_rent', '');
  const securityDepositRaw = pick('securityDeposit', 'security_deposit', 0);
  const bedroomsRaw = pick('bedrooms', 'bedrooms', '');
  const bathroomsRaw = pick('bathrooms', 'bathrooms', '');
  const description = String(pick('description', 'description', '')).trim();
  const notes = String(pick('notes', 'notes', '')).trim();

  const validation = validateFlatForm({
    flatNumber,
    floorNumber: floorNumberRaw,
    monthlyRent: monthlyRentRaw,
    securityDeposit: securityDepositRaw,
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
    block_wing: blockWing,
    floor_number: Number(floorNumberRaw),
    flat_type: flatType,
    furnishing_status: furnishingStatus,
    monthly_rent: Number(monthlyRentRaw),
    security_deposit: Math.max(0, Number(securityDepositRaw) || 0),
    bedrooms: Number(bedroomsRaw),
    bathrooms: Number(bathroomsRaw),
    description,
    notes,
  };
}

/**
 * Maps a joined SQLite flat row into the UI flat model.
 */
export function mapFlatRow(row) {
  if (!row) return null;

  const effectiveStatus = row.resolved_status ?? row.status ?? 'vacant';
  const tenantStatusLower = String(row.active_tenant_status || '').toLowerCase();

  return {
    id: row.id,
    propertyId: row.property_id,
    propertyName: row.property_name || '',
    flatNumber: row.flat_number || '',
    blockWing: row.block_wing || '',
    floorNumber: Math.max(0, Number(row.floor_number) || 0),
    flatType: row.flat_type || '',
    furnishingStatus: row.furnishing_status || '',
    monthlyRent: Math.max(0, Number(row.monthly_rent) || 0),
    securityDeposit: Math.max(0, Number(row.security_deposit) || 0),
    bedrooms: Math.max(0, Number(row.bedrooms) || 0),
    bathrooms: Math.max(0, Number(row.bathrooms) || 0),
    description: row.description || '',
    notes: row.notes || '',
    status: formatStatusLabel(effectiveStatus),
    rawStatus: normalizeFlatStatusToken(effectiveStatus),
    tenantId: row.active_tenant_id || '',
    tenantName: row.tenant_name || '',
    tenantStatus: tenantStatusLower,
    tenantJoiningDate: row.tenant_joining_date || '',
    expectedMoveOutDate: row.tenant_expected_move_out_date || '',
    activeAssignmentId: row.active_assignment_id || '',
    activeAgreementId: row.active_agreement_id || '',
    agreementStartDate: row.agreement_start_date || '',
    agreementEndDate: row.agreement_end_date || '',
    hasUpcomingMoveIn: tenantStatusLower === 'upcoming',
    hasUpcomingMoveOut:
      tenantStatusLower === 'notice_period' || Boolean(row.tenant_expected_move_out_date),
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

  const requestedStatusRaw = String(flatInput.status || 'vacant').trim().toLowerCase();
  if (requestedStatusRaw === 'occupied') {
    throw new Error(
      'Flats cannot be marked occupied without an active tenant assignment.'
    );
  }
  const safeStatus = ALLOWED_UNASSIGNED_STATUSES.includes(requestedStatusRaw)
    ? normalizeFlatStatusToken(requestedStatusRaw)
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

  const createdFlat = await getFlatById(id);
  if (createdFlat) {
    const unitLabel = createdFlat.blockWing
      ? `${createdFlat.blockWing} - ${createdFlat.flatNumber}`
      : `Flat ${createdFlat.flatNumber}`;
    await recordPropertyActivity({
      propertyId: createdFlat.propertyId,
      eventType: 'flat_added',
      title: `Unit ${unitLabel} Added`,
      description: `Floor ${createdFlat.floorNumber} • Monthly Rent ₹${Math.round(
        createdFlat.monthlyRent
      )}.`,
      eventDate: nowIso.slice(0, 10),
      dedupeKey: `flat_added:${createdFlat.id}`,
      metadata: { flatId: createdFlat.id },
    });
  }
  return createdFlat;
}

/**
 * Retrieves all flats across properties, with optional occupancy status filter.
 */
export async function getAllFlats({ status = 'All' } = {}) {
  const params = [];
  const clauses = [];

  const statusClause = buildStatusWhereClause(status, params);
  if (statusClause) {
    clauses.push(statusClause);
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

  const statusClause = buildStatusWhereClause(status, params);
  if (statusClause) {
    clauses.push(statusClause);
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

  const statusClause = buildStatusWhereClause(status, params);
  if (statusClause) {
    clauses.push(statusClause);
  }

  if (trimmedQuery) {
    const pattern = `%${escapeLikePattern(trimmedQuery)}%`;
    clauses.push(
      `(f.flat_number LIKE ? ESCAPE '\\'
        OR CAST(f.floor_number AS TEXT) LIKE ? ESCAPE '\\'
        OR f.description LIKE ? ESCAPE '\\'
        OR p.property_name LIKE ? ESCAPE '\\'
        OR COALESCE(t.full_name, ag_t.full_name, '') LIKE ? ESCAPE '\\')`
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

      const [linkedAssignments, linkedAgreements, linkedPayments] = await Promise.all([
        queryFirst(
          `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} WHERE flat_id = ?;`,
          [id],
          txn
        ),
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
        (Number(linkedAssignments?.count) || 0) > 0 ||
        (Number(linkedAgreements?.count) || 0) > 0 ||
        (Number(linkedPayments?.count) || 0) > 0
      ) {
        throw new Error(
          'Cannot move a flat to another property while it is occupied or linked to tenant assignments, agreements, or payments.'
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
      const requestedStatusRaw = String(updates.status || '').trim().toLowerCase();
      const normalizedTargetStatus = normalizeFlatStatusToken(requestedStatusRaw);
      if (normalizedTargetStatus !== nextStatus) {
        const [activeAssignment, activeAgreement] = await Promise.all([
          queryFirst(
            `SELECT id FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS}
             WHERE flat_id = ? AND LOWER(status) = 'active' LIMIT 1;`,
            [id],
            txn
          ),
          queryFirst(
            `SELECT ag2.id, ag2.agreement_number
             FROM ${TABLE_NAMES.AGREEMENTS} ag2
             LEFT JOIN ${TABLE_NAMES.TENANTS} ag2_t ON ag2_t.id = ag2.tenant_id
             LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ag2_ta ON ag2_ta.id = ag2.tenant_assignment_id
             WHERE ag2.flat_id = ?
               AND LOWER(COALESCE(ag2.status, 'active')) IN ('active', 'expiring soon', 'expiring_soon')
               AND LOWER(COALESCE(ag2_t.status, 'active')) NOT IN ('vacated', 'inactive')
               AND LOWER(COALESCE(ag2_ta.status, 'active')) = 'active'
               AND date(ag2.end_date) >= date('now', 'localtime')
             LIMIT 1;`,
            [id],
            txn
          ),
        ]);

        if (normalizedTargetStatus === 'occupied') {
          if (!activeAssignment && !activeAgreement) {
            throw new Error(
              'Flats cannot be marked occupied without an active tenant assignment or rental agreement.'
            );
          }
          nextStatus = 'occupied';
        } else if (activeAssignment || activeAgreement) {
          throw new Error(
            `Cannot mark Flat "${existing.flatNumber}" as ${formatStatusLabel(
              normalizedTargetStatus
            )} while an active tenant assignment or active rental agreement exists.`
          );
        } else if (ALLOWED_UNASSIGNED_STATUSES.includes(requestedStatusRaw)) {
          nextStatus = normalizedTargetStatus;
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
           block_wing = ?,
           floor_number = ?,
           flat_type = ?,
           furnishing_status = ?,
           monthly_rent = ?,
           security_deposit = ?,
           bedrooms = ?,
           bathrooms = ?,
           description = ?,
           notes = ?,
           status = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        targetPropertyId,
        normalized.flat_number,
        normalized.block_wing,
        normalized.floor_number,
        normalized.flat_type,
        normalized.furnishing_status,
        normalized.monthly_rent,
        normalized.security_deposit,
        normalized.bedrooms,
        normalized.bathrooms,
        normalized.description,
        normalized.notes,
        nextStatus,
        nowIso,
        id,
      ],
      txn
    );
  });

  const updatedFlat = await getFlatById(id);
  if (updatedFlat) {
    const unitLabel = updatedFlat.blockWing
      ? `${updatedFlat.blockWing} - ${updatedFlat.flatNumber}`
      : `Flat ${updatedFlat.flatNumber}`;
    await recordPropertyActivity({
      propertyId: updatedFlat.propertyId,
      eventType: 'flat_updated',
      title: `Unit ${unitLabel} Updated`,
      description: `Status: ${updatedFlat.status} • Rent ₹${Math.round(
        updatedFlat.monthlyRent
      )}.`,
      eventDate: new Date().toISOString().slice(0, 10),
      dedupeKey: `flat_updated:${updatedFlat.id}:${updatedFlat.updatedAt}`,
      metadata: { flatId: updatedFlat.id },
    });
  }
  return updatedFlat;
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

    const [assignmentsRow, agreementsRow, paymentsRow, maintenanceRow, expensesRow] =
      await Promise.all([
        queryFirst(
          `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} WHERE flat_id = ?;`,
          [id],
          txn
        ),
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
        queryFirst(
          `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.MAINTENANCE} WHERE flat_id = ?;`,
          [id],
          txn
        ),
        queryFirst(
          `SELECT
             (SELECT COUNT(*) FROM ${TABLE_NAMES.EXPENSES} WHERE flat_id = ?) +
             (SELECT COUNT(*) FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} WHERE flat_id = ?) AS count;`,
          [id, id],
          txn
        ),
      ]);

    const blockers = [];
    if (existing.rawStatus === 'occupied') {
      blockers.push('an active tenant assignment');
    } else if ((Number(assignmentsRow?.count) || 0) > 0) {
      blockers.push(`${Number(assignmentsRow.count)} historical tenant assignment record(s)`);
    }
    const agreementCount = Number(agreementsRow?.count) || 0;
    const paymentCount = Number(paymentsRow?.count) || 0;
    const maintenanceCount = Number(maintenanceRow?.count) || 0;
    const expenseCount = Number(expensesRow?.count) || 0;
    if (agreementCount > 0) {
      blockers.push(`${agreementCount} rental agreement record(s)`);
    }
    if (paymentCount > 0) {
      blockers.push(`${paymentCount} historical rent payment record(s)`);
    }
    if (maintenanceCount > 0) {
      blockers.push(`${maintenanceCount} maintenance request(s)`);
    }
    if (expenseCount > 0) {
      blockers.push(`${expenseCount} maintenance expense record(s)`);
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
    whereSql = 'WHERE f.property_id = ?';
    params.push(String(propertyId).trim());
  }

  const row = await queryFirst(
    `SELECT
       COUNT(*) AS total_flats,
       COALESCE(SUM(CASE
         WHEN (ta.id IS NOT NULL AND LOWER(COALESCE(t.status, 'active')) != 'upcoming')
           OR (ta.id IS NULL AND a.id IS NOT NULL AND LOWER(COALESCE(f.status, 'vacant')) != 'reserved')
         THEN 1 ELSE 0 END), 0) AS occupied_flats,
       COALESCE(SUM(CASE
         WHEN (ta.id IS NOT NULL AND LOWER(COALESCE(t.status, 'active')) = 'upcoming')
           OR (ta.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) = 'reserved')
         THEN 1 ELSE 0 END), 0) AS reserved_flats,
       COALESCE(SUM(CASE
         WHEN ta.id IS NULL AND a.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) IN ('vacant', 'occupied')
         THEN 1 ELSE 0 END), 0) AS vacant_flats,
       COALESCE(SUM(CASE
         WHEN ta.id IS NULL AND a.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) IN ('maintenance', 'under_maintenance', 'under maintenance')
         THEN 1 ELSE 0 END), 0) AS maintenance_flats,
       COALESCE(SUM(CASE
         WHEN ta.id IS NULL AND a.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) IN ('inactive', 'unavailable')
         THEN 1 ELSE 0 END), 0) AS inactive_flats,
       COALESCE(SUM(CASE
         WHEN LOWER(COALESCE(f.status, 'vacant')) NOT IN ('inactive', 'unavailable')
         THEN COALESCE(f.monthly_rent, 0) ELSE 0 END), 0) AS expected_monthly_rent
     FROM ${TABLE_NAMES.FLATS} f
     LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
       ON ta.flat_id = f.id AND LOWER(ta.status) = 'active'
     LEFT JOIN ${TABLE_NAMES.TENANTS} t
       ON t.id = ta.tenant_id
     LEFT JOIN ${TABLE_NAMES.AGREEMENTS} a
       ON a.id = (
         SELECT ag2.id
         FROM ${TABLE_NAMES.AGREEMENTS} ag2
         LEFT JOIN ${TABLE_NAMES.TENANTS} ag2_t ON ag2_t.id = ag2.tenant_id
         LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ag2_ta ON ag2_ta.id = ag2.tenant_assignment_id
         WHERE ag2.flat_id = f.id
           AND LOWER(COALESCE(ag2.status, 'active')) IN ('active', 'expiring soon', 'expiring_soon')
           AND LOWER(COALESCE(ag2_t.status, 'active')) NOT IN ('vacated', 'inactive')
           AND LOWER(COALESCE(ag2_ta.status, 'active')) = 'active'
           AND date(COALESCE(ag2.end_date, '9999-12-31')) >= date('now', 'localtime')
         LIMIT 1
       )
     ${whereSql};`,
    params
  );

  const totalFlats = Number(row?.total_flats) || 0;
  const occupiedFlats = Number(row?.occupied_flats) || 0;
  const reservedFlats = Number(row?.reserved_flats) || 0;
  const vacantFlats = Number(row?.vacant_flats) || 0;
  const maintenanceFlats = Number(row?.maintenance_flats) || 0;
  const inactiveFlats = Number(row?.inactive_flats) || 0;
  const expectedMonthlyRent = Number(row?.expected_monthly_rent) || 0;
  const occupancyPercentage =
    totalFlats > 0 ? Math.round((occupiedFlats / totalFlats) * 100) : 0;

  return {
    totalFlats,
    occupiedFlats,
    reservedFlats,
    vacantFlats,
    maintenanceFlats,
    inactiveFlats,
    unavailableFlats: inactiveFlats,
    expectedMonthlyRent,
    monthlyRentalValue: expectedMonthlyRent,
    occupancyPercentage,
  };
}

/**
 * Groups flats by block/wing and floor number for structured building visualization.
 */
export function groupFlatsByBlockAndFloor(flats = []) {
  const groupsMap = new Map();

  for (const flat of flats || []) {
    const block = String(flat.blockWing || '').trim();
    const floorNum = Math.max(0, Number(flat.floorNumber) || 0);
    const key = `${block || '__MAIN__'}::${floorNum}`;
    const floorLabel = floorNum === 0 ? 'Ground Floor' : `Floor ${floorNum}`;
    const title = block ? `${block} • ${floorLabel}` : floorLabel;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        key,
        title,
        blockWing: block,
        floorNumber: floorNum,
        flats: [],
      });
    }
    groupsMap.get(key).flats.push(flat);
  }

  return Array.from(groupsMap.values())
    .map((group) => ({
      ...group,
      flats: [...group.flats].sort((a, b) =>
        String(a.flatNumber || '').localeCompare(String(b.flatNumber || ''), undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      ),
    }))
    .sort((a, b) => {
      const blockCmp = String(a.blockWing || '').localeCompare(String(b.blockWing || ''));
      if (blockCmp !== 0) return blockCmp;
      return a.floorNumber - b.floorNumber;
    });
}
