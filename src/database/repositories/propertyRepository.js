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
import { deleteStoredPropertyFile } from '../../utils/propertyDocumentStorage';
import {
  getFinancialSummary,
  getMonthlyTrendAnalytics,
  getPropertyFinancialAnalytics,
} from './financialReportRepository';
import {
  getFlatsByPropertyId,
  getFlatStatistics,
  groupFlatsByBlockAndFloor,
} from './flatRepository';
import { getAgreementsByPropertyId } from './agreementRepository';
import { getMaintenanceRequests, getPropertyMaintenanceSummary } from './maintenanceRepository';
import {
  getPropertyActivityTimeline,
  recordPropertyActivity,
} from './propertyActivityRepository';
import { getPropertyDocuments } from './propertyDocumentRepository';
import {
  getPropertyExpenses,
  getPropertyExpenseSummary,
} from './propertyExpenseRepository';

const PROPERTY_AGGREGATE_SELECT = `
  SELECT
    p.*,
    COUNT(DISTINCT f.id) AS added_flats_count,
    COALESCE(SUM(CASE
      WHEN (ta.id IS NOT NULL AND LOWER(COALESCE(t.status, 'active')) != 'upcoming')
        OR (ta.id IS NULL AND a.id IS NOT NULL AND LOWER(COALESCE(f.status, 'vacant')) != 'reserved')
      THEN 1 ELSE 0 END), 0) AS occupied_flats_count,
    COALESCE(SUM(CASE
      WHEN (ta.id IS NOT NULL AND LOWER(COALESCE(t.status, 'active')) = 'upcoming')
        OR (ta.id IS NULL AND a.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) = 'reserved')
      THEN 1 ELSE 0 END), 0) AS reserved_flats_count,
    COALESCE(SUM(CASE
      WHEN ta.id IS NULL AND a.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) IN ('vacant', 'occupied')
      THEN 1 ELSE 0 END), 0) AS vacant_flats_count,
    COALESCE(SUM(CASE
      WHEN LOWER(COALESCE(f.status, 'vacant')) NOT IN ('inactive', 'unavailable')
      THEN COALESCE(f.monthly_rent, 0) ELSE 0 END), 0) AS monthly_rental_value
  FROM ${TABLE_NAMES.PROPERTIES} p
  LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.property_id = p.id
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

function normalizeAmenitiesValue(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .join(', ');
  }
  return String(raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .join(', ');
}

function parseAmenitiesList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item || '').trim()).filter(Boolean);
  }
  return String(raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeGalleryUris(rawGallery, fallbackImageUri = '') {
  let list = [];
  if (Array.isArray(rawGallery)) {
    list = rawGallery;
  } else if (typeof rawGallery === 'string' && rawGallery.trim()) {
    try {
      const parsed = JSON.parse(rawGallery);
      if (Array.isArray(parsed)) {
        list = parsed;
      }
    } catch {
      list = rawGallery.split(',').map((s) => s.trim());
    }
  }
  const unique = [];
  for (const item of [fallbackImageUri, ...list]) {
    const uri = String(item || '').trim();
    if (uri && !unique.includes(uri)) {
      unique.push(uri);
    }
  }
  return unique;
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
  const purchaseDate = String(pick('purchaseDate', 'purchase_date', '')).trim();
  const notes = String(pick('notes', 'notes', '')).trim();
  const amenitiesRaw = pick('amenities', 'amenities', '');
  const amenities = normalizeAmenitiesValue(amenitiesRaw);
  const imageUriRaw = String(pick('imageUri', 'image_uri', '')).trim();
  const rawGallery =
    input.galleryUris !== undefined
      ? input.galleryUris
      : input.gallery_uris_json !== undefined
      ? input.gallery_uris_json
      : fallback.galleryUris ?? fallback.gallery_uris_json ?? [];
  const galleryUris = normalizeGalleryUris(rawGallery, imageUriRaw);
  const primaryImageUri = imageUriRaw || galleryUris[0] || '';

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
    purchaseDate,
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
    image_uri: primaryImageUri || null,
    gallery_uris_json: JSON.stringify(galleryUris),
    amenities,
    purchase_date: purchaseDate || null,
    notes,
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
  const reservedFlats = Math.max(0, Number(row.reserved_flats_count) || 0);
  const registeredVacantFlats = Math.max(0, Number(row.vacant_flats_count) || 0);
  const effectiveTotalFlats = Math.max(configuredTotalFlats, addedFlatsCount);
  const unaddedSlots = Math.max(0, configuredTotalFlats - addedFlatsCount);
  const vacantFlats = Math.max(0, unaddedSlots + registeredVacantFlats);
  const occupancyPercentage =
    effectiveTotalFlats > 0
      ? Math.round((occupiedFlats / effectiveTotalFlats) * 100)
      : 0;
  const galleryUris = normalizeGalleryUris(row.gallery_uris_json, row.image_uri || '');
  const imageUri = String(row.image_uri || galleryUris[0] || '').trim();
  const amenitiesList = parseAmenitiesList(row.amenities);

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
    reservedFlats,
    vacantFlats,
    registeredVacantFlats,
    occupancyPercentage,
    monthlyRentalValue: Number(row.monthly_rental_value) || 0,
    description: row.description || '',
    imageUri,
    galleryUris,
    amenities: amenitiesList.join(', '),
    amenitiesList,
    purchaseDate: row.purchase_date || '',
    notes: row.notes || '',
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

  await recordPropertyActivity({
    propertyId: id,
    eventType: 'property_created',
    title: 'Property Added',
    description: `${normalized.property_name} (${normalized.property_type}) registered with ${normalized.total_flats} unit(s).`,
    eventDate: nowIso.slice(0, 10),
    dedupeKey: `property_created:${id}`,
    metadata: { propertyId: id },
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
 * Searches, filters, and sorts saved properties.
 * Accepts either a plain string query or { query, propertyType, occupancyStatus, vacantOnly, sortBy }.
 */
export async function searchProperties(options = '') {
  const isStringArg = typeof options === 'string';
  const query = isStringArg ? options : String(options?.query || '');
  const propertyType = isStringArg ? 'All' : String(options?.propertyType || 'All');
  const occupancyStatus = isStringArg ? 'All' : String(options?.occupancyStatus || 'All');
  const vacantOnly = isStringArg ? false : Boolean(options?.vacantOnly);
  const sortBy = isStringArg ? 'newest' : String(options?.sortBy || 'newest');

  const trimmed = query.trim();
  let rows;

  if (!trimmed) {
    rows = await executeQuery(
      `${PROPERTY_AGGREGATE_SELECT}
       GROUP BY p.id
       ORDER BY datetime(p.created_at) DESC, p.property_name COLLATE NOCASE ASC;`
    );
  } else {
    const pattern = `%${escapeLikePattern(trimmed)}%`;
    rows = await executeQuery(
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
  }

  let items = rows.map(mapPropertyRow);

  if (propertyType && propertyType !== 'All') {
    items = items.filter(
      (item) => item.propertyType.toLowerCase() === propertyType.toLowerCase()
    );
  }

  if (vacantOnly) {
    items = items.filter((item) => item.vacantFlats > 0);
  }

  if (occupancyStatus && occupancyStatus !== 'All') {
    const filterKey = occupancyStatus.toLowerCase();
    if (filterKey === 'fully occupied') {
      items = items.filter((item) => item.occupiedFlats > 0 && item.vacantFlats === 0);
    } else if (filterKey === 'partially occupied') {
      items = items.filter((item) => item.occupiedFlats > 0 && item.vacantFlats > 0);
    } else if (filterKey === 'vacant' || filterKey === 'has vacant flats') {
      items = items.filter((item) => item.vacantFlats > 0);
    } else if (filterKey === 'reserved') {
      items = items.filter((item) => item.reservedFlats > 0);
    }
  }

  if (sortBy === 'name_asc') {
    items.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortBy === 'occupancy_desc') {
    items.sort(
      (a, b) =>
        b.occupancyPercentage - a.occupancyPercentage ||
        b.occupiedFlats - a.occupiedFlats ||
        a.name.localeCompare(b.name)
    );
  } else if (sortBy === 'rent_desc') {
    items.sort(
      (a, b) =>
        b.monthlyRentalValue - a.monthlyRentalValue || a.name.localeCompare(b.name)
    );
  }

  return items;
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
         image_uri = ?,
         gallery_uris_json = ?,
         amenities = ?,
         purchase_date = ?,
         notes = ?,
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
      normalized.image_uri,
      normalized.gallery_uris_json,
      normalized.amenities,
      normalized.purchase_date,
      normalized.notes,
      nowIso,
      id,
    ]
  );

  const removedGallery = (existing.galleryUris || []).filter(
    (uri) => uri && !normalizeGalleryUris(normalized.gallery_uris_json, normalized.image_uri || '').includes(uri)
  );
  for (const oldUri of removedGallery) {
    await deleteStoredPropertyFile(oldUri);
  }

  await recordPropertyActivity({
    propertyId: id,
    eventType: 'property_updated',
    title: 'Property Profile Updated',
    description: `${normalized.property_name} details saved (${normalized.total_flats} total unit(s)).`,
    eventDate: nowIso.slice(0, 10),
    dedupeKey: `property_updated:${id}:${nowIso}`,
    metadata: { propertyId: id },
  });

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
  let existingSnapshot = null;
  let docUrisToDelete = [];

  await runTransaction(async (txn) => {
    const existing = await getPropertyById(id, txn);
    if (!existing) {
      throw new Error('Property record not found.');
    }
    existingSnapshot = existing;

    const [
      occupiedRow,
      assignmentsRow,
      agreementsRow,
      paymentsRow,
      maintenanceRow,
      expensesRow,
      unassignedFlatsRow,
      docRows,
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
      executeQuery(
        `SELECT file_uri FROM ${TABLE_NAMES.PROPERTY_DOCUMENTS} WHERE property_id = ?;`,
        [id],
        txn
      ),
    ]);

    docUrisToDelete = (docRows || []).map((d) => d.file_uri).filter(Boolean);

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

  if (result.deleted) {
    for (const uri of [...(existingSnapshot?.galleryUris || []), ...docUrisToDelete]) {
      await deleteStoredPropertyFile(uri);
    }
  }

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
      acc.reservedFlats += item.reservedFlats;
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
      reservedFlats: 0,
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

/**
 * Computes complete Property Portfolio Dashboard KPIs, actual vs expected financial metrics,
 * property-by-property comparison analytics, and upcoming move-in/move-out queues.
 */
export async function getPortfolioOverviewAnalytics(options = {}) {
  const period = options.period || 'THIS_MONTH';
  const refDate =
    options.referenceDate || new Date().toISOString().slice(0, 10);

  const [
    properties,
    portfolioStats,
    financialSummary,
    propertyFinancialRows,
    upcomingMoveIns,
    upcomingMoveOuts,
  ] = await Promise.all([
    getAllProperties(),
    getPropertyStatistics(),
    getFinancialSummary({
      period,
      month: options.month,
      year: options.year,
      referenceDate: refDate,
    }),
    getPropertyFinancialAnalytics({
      period,
      month: options.month,
      year: options.year,
      referenceDate: refDate,
    }),
    executeQuery(
      `SELECT t.id AS tenant_id, t.full_name, t.joining_date, t.status AS tenant_status,
              p.id AS property_id, p.property_name, f.id AS flat_id, f.flat_number
       FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = ta.tenant_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = ta.property_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = ta.flat_id
       WHERE LOWER(ta.status) = 'active'
         AND (LOWER(COALESCE(t.status, 'active')) = 'upcoming' OR date(ta.joining_date) > date(?))
       ORDER BY date(ta.joining_date) ASC;`,
      [refDate]
    ),
    executeQuery(
      `SELECT t.id AS tenant_id, t.full_name, t.expected_move_out_date, t.notice_date,
              t.status AS tenant_status, p.id AS property_id, p.property_name,
              f.id AS flat_id, f.flat_number, a.end_date AS agreement_end_date
       FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = ta.tenant_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = ta.property_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = ta.flat_id
       LEFT JOIN ${TABLE_NAMES.AGREEMENTS} a
         ON a.flat_id = f.id AND a.tenant_id = t.id AND LOWER(COALESCE(a.status, 'active')) != 'terminated'
       WHERE LOWER(ta.status) = 'active'
         AND (
           LOWER(COALESCE(t.status, 'active')) = 'notice_period'
           OR (t.expected_move_out_date IS NOT NULL AND trim(t.expected_move_out_date) != '')
           OR (a.end_date IS NOT NULL AND date(a.end_date) >= date(?) AND date(a.end_date) <= date(?, '+30 days'))
         )
       ORDER BY date(COALESCE(NULLIF(t.expected_move_out_date, ''), a.end_date, '9999-12-31')) ASC;`,
      [refDate, refDate]
    ),
  ]);

  const finByPropId = new Map(
    (propertyFinancialRows || []).map((item) => [item.propertyId, item])
  );

  const propertyComparison = properties.map((prop) => {
    const fin = finByPropId.get(prop.id);
    const periodExpectedRent = Number(fin?.expectedRent) || 0;
    const periodCollectedRent = Number(fin?.rentCollected) || 0;
    const periodOutstandingRent = Number(fin?.outstandingRent) || 0;
    const periodExpenses = Number(fin?.totalExpenses ?? fin?.maintenanceExpenses) || 0;
    const periodNetIncome = Number(fin?.netRentalIncome) || 0;
    return {
      propertyId: prop.id,
      propertyName: prop.name,
      propertyType: prop.propertyType,
      city: prop.city,
      totalFlats: prop.effectiveTotalFlats,
      occupiedFlats: prop.occupiedFlats,
      reservedFlats: prop.reservedFlats,
      vacantFlats: prop.vacantFlats,
      occupancyPercentage: prop.occupancyPercentage,
      configuredMonthlyRent: prop.monthlyRentalValue,
      expectedRent:
        periodExpectedRent > 0 ? periodExpectedRent : prop.monthlyRentalValue,
      billedExpectedRent: periodExpectedRent,
      collectedRent: periodCollectedRent,
      outstandingRent: periodOutstandingRent,
      expenses: periodExpenses,
      netIncome: periodNetIncome,
      depositsHeld: Number(fin?.depositsHeldSeparately) || 0,
    };
  });

  const expectedFromConfigured = portfolioStats.totalExpectedMonthlyRent;
  const expectedFromRentRecords = Number(financialSummary?.expectedRent) || 0;
  const displayExpectedRent =
    period === 'THIS_MONTH' || period === 'PREVIOUS_MONTH'
      ? Math.max(expectedFromRentRecords, expectedFromConfigured)
      : expectedFromRentRecords;

  return {
    periodInfo: financialSummary?.periodInfo || { period, label: period },
    totalProperties: portfolioStats.totalProperties,
    totalFlats: portfolioStats.totalFlats,
    occupiedFlats: portfolioStats.occupiedFlats,
    reservedFlats: portfolioStats.reservedFlats,
    vacantFlats: portfolioStats.vacantFlats,
    occupancyPercentage: portfolioStats.occupancyPercentage,
    configuredMonthlyExpectedRent: expectedFromConfigured,
    billedExpectedRent: expectedFromRentRecords,
    totalExpectedMonthlyRent: displayExpectedRent,
    actualCollectedRent: Number(financialSummary?.rentCollected) || 0,
    outstandingRent: Number(financialSummary?.outstandingRent) || 0,
    totalExpenses: Number(financialSummary?.totalExpenses ?? financialSummary?.maintenanceExpenses) || 0,
    netRentalIncome: Number(financialSummary?.netRentalIncome) || 0,
    securityDepositsHeld: Number(financialSummary?.securityDeposits?.currentlyHeld) || 0,
    propertyComparison,
    upcomingMoveIns: upcomingMoveIns.map((r) => ({
      tenantId: r.tenant_id,
      tenantName: r.full_name,
      joiningDate: r.joining_date,
      propertyId: r.property_id,
      propertyName: r.property_name,
      flatId: r.flat_id,
      flatNumber: r.flat_number,
    })),
    upcomingMoveOuts: upcomingMoveOuts.map((r) => ({
      tenantId: r.tenant_id,
      tenantName: r.full_name,
      expectedMoveOutDate: r.expected_move_out_date || r.agreement_end_date || '',
      noticeDate: r.notice_date || '',
      propertyId: r.property_id,
      propertyName: r.property_name,
      flatId: r.flat_id,
      flatNumber: r.flat_number,
    })),
  };
}

/**
 * Loads the complete multi-section Property Details workspace payload from SQLite.
 */
export async function getPropertyDetailedWorkspace(propertyId, options = {}) {
  const id = assertValidPropertyId(propertyId);
  const period = options.period || 'THIS_MONTH';
  const refDate = options.referenceDate || new Date().toISOString().slice(0, 10);

  const property = await getPropertyById(id);
  if (!property) {
    return null;
  }

  const [
    flatStats,
    flats,
    agreements,
    maintenanceRequests,
    maintenanceSummary,
    expenses,
    expenseSummary,
    documents,
    analytics,
    monthlyTrend,
    activityTimeline,
    tenantAssignmentRows,
    rentRows,
    paymentTxRows,
  ] = await Promise.all([
    getFlatStatistics(id),
    getFlatsByPropertyId(id),
    getAgreementsByPropertyId(id),
    getMaintenanceRequests({ propertyId: id }),
    getPropertyMaintenanceSummary(id),
    getPropertyExpenses({ propertyId: id, includeMaintenance: true }),
    getPropertyExpenseSummary({ propertyId: id }),
    getPropertyDocuments(id),
    getFinancialSummary({
      propertyId: id,
      period,
      year: options.year,
      referenceDate: refDate,
    }),
    getMonthlyTrendAnalytics({
      propertyId: id,
      year: options.year,
      referenceDate: refDate,
    }),
    getPropertyActivityTimeline(id),
    executeQuery(
      `SELECT ta.*, t.full_name AS tenant_name, t.phone AS tenant_phone,
              t.status AS tenant_status, t.expected_move_out_date, t.notice_date,
              f.flat_number, f.block_wing
       FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = ta.tenant_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = ta.flat_id
       WHERE ta.property_id = ? AND LOWER(ta.status) = 'active'
       ORDER BY date(ta.joining_date) DESC;`,
      [id]
    ),
    executeQuery(
      `SELECT pay.*, t.full_name AS tenant_name, f.flat_number
       FROM ${TABLE_NAMES.PAYMENTS} pay
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = pay.tenant_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
       WHERE pay.property_id = ?
       ORDER BY pay.billing_month DESC, date(pay.due_date) DESC
       LIMIT 30;`,
      [id]
    ),
    executeQuery(
      `SELECT pt.*, pay.billing_month, t.full_name AS tenant_name, f.flat_number
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = COALESCE(pt.tenant_id, pay.tenant_id)
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
       WHERE pay.property_id = ?
       ORDER BY date(pt.payment_date) DESC, datetime(pt.created_at) DESC
       LIMIT 30;`,
      [id]
    ),
  ]);

  const tenants = tenantAssignmentRows.map((row) => ({
    assignmentId: row.id,
    tenantId: row.tenant_id,
    fullName: row.tenant_name || '',
    phone: row.tenant_phone || '',
    tenantStatus: row.tenant_status || 'active',
    flatId: row.flat_id,
    flatNumber: row.flat_number || '',
    blockWing: row.block_wing || '',
    joiningDate: row.joining_date || '',
    expectedMoveOutDate: row.expected_move_out_date || '',
    noticeDate: row.notice_date || '',
    monthlyRent: Number(row.monthly_rent) || 0,
    securityDeposit: Number(row.security_deposit) || 0,
  }));

  const upcomingMoveIns = tenants.filter(
    (t) =>
      String(t.tenantStatus || '').toLowerCase() === 'upcoming' ||
      (t.joiningDate && t.joiningDate > refDate)
  );
  const upcomingMoveOuts = tenants.filter(
    (t) =>
      String(t.tenantStatus || '').toLowerCase() === 'notice_period' ||
      Boolean(t.expectedMoveOutDate)
  );

  return {
    property,
    flatStats,
    flats,
    flatGroups: groupFlatsByBlockAndFloor(flats),
    tenants,
    upcomingMoveIns,
    upcomingMoveOuts,
    agreements,
    rentRecords: rentRows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      tenantName: r.tenant_name || '',
      flatNumber: r.flat_number || '',
      billingMonth: r.billing_month || '',
      rentDue: Number(r.rent_due) || 0,
      paidAmount: Number(r.paid_amount) || 0,
      outstandingAmount: Math.max(0, (Number(r.rent_due) || 0) - (Number(r.paid_amount) || 0)),
      dueDate: r.due_date || '',
      status: r.status || 'pending',
    })),
    paymentTransactions: paymentTxRows.map((pt) => ({
      id: pt.id,
      paymentId: pt.payment_id,
      tenantName: pt.tenant_name || '',
      flatNumber: pt.flat_number || '',
      billingMonth: pt.billing_month || '',
      amount: Number(pt.amount) || 0,
      paymentDate: pt.payment_date || '',
      paymentMethod: pt.payment_method || 'Cash',
      receiptNumber: pt.receipt_number || '',
    })),
    maintenanceRequests,
    maintenanceSummary,
    expenses,
    expenseSummary,
    documents,
    analytics,
    monthlyTrend,
    activityTimeline,
  };
}
