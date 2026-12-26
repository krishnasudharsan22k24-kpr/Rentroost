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
  formatTenantStatusLabel,
  isValidISODate,
  normalizeTenantStatusKey,
  validateTenantForm,
  validateTenantPersonalFields,
} from '../../utils/validators';
import { getPhotoAvailability } from '../../utils/maintenancePhotoStorage';
import { formatLocalDateISO } from '../../utils/rentStatus';
import {
  assignTenantToFlat,
  endTenantAssignment,
  getActiveAssignmentByTenant,
  getTenantAssignmentHistory,
  updateTenantAssignment,
} from './tenantAssignmentRepository';
import { computeAgreementStatus } from './agreementRepository';
import { getRentRecords } from './rentRepository';
import { getPaymentHistory } from './paymentRepository';
import { getTenantMaintenanceSummary } from './maintenanceRepository';
import { getTenantDocuments } from './tenantDocumentRepository';
import {
  getTenantActivityTimeline,
  recordTenantActivity,
} from './tenantActivityRepository';

const TENANT_DIRECTORY_SELECT = `
  SELECT
    t.*,
    ta.id AS active_assignment_id,
    ta.property_id AS active_property_id,
    ta.flat_id AS active_flat_id,
    ta.joining_date AS active_joining_date,
    ta.monthly_rent AS active_monthly_rent,
    ta.security_deposit AS active_security_deposit,
    ta.status AS active_assignment_status,
    p.property_name AS active_property_name,
    f.flat_number AS active_flat_number,
    f.floor_number AS active_floor_number,
    (
      SELECT lp.id
      FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} lta
      INNER JOIN ${TABLE_NAMES.PROPERTIES} lp ON lp.id = lta.property_id
      WHERE lta.tenant_id = t.id
      ORDER BY date(lta.joining_date) DESC, datetime(lta.created_at) DESC
      LIMIT 1
    ) AS last_property_id,
    (
      SELECT lp.property_name
      FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} lta
      INNER JOIN ${TABLE_NAMES.PROPERTIES} lp ON lp.id = lta.property_id
      WHERE lta.tenant_id = t.id
      ORDER BY date(lta.joining_date) DESC, datetime(lta.created_at) DESC
      LIMIT 1
    ) AS last_property_name,
    (
      SELECT lf.id
      FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} lta
      INNER JOIN ${TABLE_NAMES.FLATS} lf ON lf.id = lta.flat_id
      WHERE lta.tenant_id = t.id
      ORDER BY date(lta.joining_date) DESC, datetime(lta.created_at) DESC
      LIMIT 1
    ) AS last_flat_id,
    (
      SELECT lf.flat_number
      FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} lta
      INNER JOIN ${TABLE_NAMES.FLATS} lf ON lf.id = lta.flat_id
      WHERE lta.tenant_id = t.id
      ORDER BY date(lta.joining_date) DESC, datetime(lta.created_at) DESC
      LIMIT 1
    ) AS last_flat_number,
    (
      SELECT lta.end_date
      FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} lta
      WHERE lta.tenant_id = t.id
      ORDER BY date(lta.joining_date) DESC, datetime(lta.created_at) DESC
      LIMIT 1
    ) AS last_end_date,
    (
      SELECT a.id
      FROM ${TABLE_NAMES.AGREEMENTS} a
      WHERE a.tenant_id = t.id
      ORDER BY CASE WHEN LOWER(a.status) = 'terminated' THEN 1 ELSE 0 END,
               date(a.end_date) DESC,
               datetime(a.created_at) DESC
      LIMIT 1
    ) AS latest_agreement_id,
    (
      SELECT a.agreement_number
      FROM ${TABLE_NAMES.AGREEMENTS} a
      WHERE a.tenant_id = t.id
      ORDER BY CASE WHEN LOWER(a.status) = 'terminated' THEN 1 ELSE 0 END,
               date(a.end_date) DESC,
               datetime(a.created_at) DESC
      LIMIT 1
    ) AS latest_agreement_number,
    (
      SELECT a.start_date
      FROM ${TABLE_NAMES.AGREEMENTS} a
      WHERE a.tenant_id = t.id
      ORDER BY CASE WHEN LOWER(a.status) = 'terminated' THEN 1 ELSE 0 END,
               date(a.end_date) DESC,
               datetime(a.created_at) DESC
      LIMIT 1
    ) AS latest_agreement_start_date,
    (
      SELECT a.end_date
      FROM ${TABLE_NAMES.AGREEMENTS} a
      WHERE a.tenant_id = t.id
      ORDER BY CASE WHEN LOWER(a.status) = 'terminated' THEN 1 ELSE 0 END,
               date(a.end_date) DESC,
               datetime(a.created_at) DESC
      LIMIT 1
    ) AS latest_agreement_end_date,
    (
      SELECT a.status
      FROM ${TABLE_NAMES.AGREEMENTS} a
      WHERE a.tenant_id = t.id
      ORDER BY CASE WHEN LOWER(a.status) = 'terminated' THEN 1 ELSE 0 END,
               date(a.end_date) DESC,
               datetime(a.created_at) DESC
      LIMIT 1
    ) AS latest_agreement_status
  FROM ${TABLE_NAMES.TENANTS} t
  LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
    ON ta.tenant_id = t.id AND LOWER(ta.status) = 'active'
  LEFT JOIN ${TABLE_NAMES.PROPERTIES} p
    ON p.id = ta.property_id
  LEFT JOIN ${TABLE_NAMES.FLATS} f
    ON f.id = ta.flat_id
`;

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function assertValidTenantId(tenantId) {
  if (!tenantId || typeof tenantId !== 'string' || !tenantId.trim()) {
    throw new Error('A valid tenant ID is required.');
  }
  return tenantId.trim();
}

function formatValidationMessage(errors = {}) {
  const firstError = Object.values(errors).find(Boolean);
  return firstError || 'Please complete all required tenant fields correctly.';
}

function getTodayISODate(referenceDate = null) {
  if (referenceDate && isValidISODate(referenceDate)) {
    return String(referenceDate).trim();
  }
  return formatLocalDateISO(new Date());
}

/**
 * Formats remaining lease duration into a readable human string.
 */
export function formatLeaseDurationText(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) {
    return '—';
  }
  if (daysRemaining < 0) {
    const past = Math.abs(daysRemaining);
    return `Expired ${past} ${past === 1 ? 'day' : 'days'} ago`;
  }
  if (daysRemaining === 0) {
    return 'Expires today';
  }
  if (daysRemaining < 30) {
    return `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} remaining`;
  }
  const months = Math.floor(daysRemaining / 30);
  const remDays = daysRemaining % 30;
  if (remDays === 0) {
    return `${months} ${months === 1 ? 'month' : 'months'} remaining`;
  }
  return `${months}m ${remDays}d (${daysRemaining} days remaining)`;
}

/**
 * Classifies lease expiry timing into Expired / Within 30 / 60 / 90 days / Active / Terminated / None.
 */
export function evaluateLeaseExpiry(
  { status, endDate } = {},
  referenceDateStr = getTodayISODate()
) {
  if (!endDate) {
    return {
      agreementStatus: 'None',
      daysRemaining: null,
      expiryBucket: 'none',
      expiryLabel: 'No Agreement',
      durationText: 'No rental agreement linked',
    };
  }

  const info = computeAgreementStatus({ status, endDate }, referenceDateStr);
  if (info.status === 'Terminated') {
    return {
      agreementStatus: 'Terminated',
      daysRemaining: null,
      expiryBucket: 'terminated',
      expiryLabel: 'Terminated',
      durationText: 'Agreement terminated',
    };
  }

  const days = info.daysRemaining;
  let expiryBucket = 'active';
  let expiryLabel = 'Valid (>90 Days)';

  if (days !== null && days < 0) {
    expiryBucket = 'expired';
    expiryLabel = 'Expired';
  } else if (days !== null && days <= 30) {
    expiryBucket = 'within_30';
    expiryLabel = 'Expiring in 30 Days';
  } else if (days !== null && days <= 60) {
    expiryBucket = 'within_60';
    expiryLabel = 'Expiring in 60 Days';
  } else if (days !== null && days <= 90) {
    expiryBucket = 'within_90';
    expiryLabel = 'Expiring in 90 Days';
  }

  return {
    agreementStatus: info.status,
    daysRemaining: days,
    expiryBucket,
    expiryLabel,
    durationText: formatLeaseDurationText(days),
  };
}

function normalizePersonalPayload(input = {}, fallback = {}, options = {}) {
  const pick = (camel, snake, defaultVal = '') => {
    if (input[camel] !== undefined) return input[camel];
    if (input[snake] !== undefined) return input[snake];
    if (fallback[camel] !== undefined) return fallback[camel];
    if (fallback[snake] !== undefined) return fallback[snake];
    return defaultVal;
  };

  const fullName = String(pick('fullName', 'full_name', '')).trim();
  const rawMobile = pick('mobile', 'phone', '');
  const email = String(pick('email', 'email', '')).trim();
  const permanentAddress = String(
    pick('permanentAddress', 'permanent_address', '')
  ).trim();
  const profilePhotoUri = String(
    pick('profilePhotoUri', 'profile_photo_uri', '')
  ).trim();
  const notes = String(pick('notes', 'notes', '')).trim();

  const emergencyContactName = String(
    pick('emergencyContactName', 'emergency_contact_name', '')
  ).trim();
  const emergencyContactRelationship = String(
    pick('emergencyContactRelationship', 'emergency_contact_relationship', '')
  ).trim();
  const emergencyContactPhoneRaw = String(
    pick('emergencyContactPhone', 'emergency_contact_phone', '')
  ).trim();
  const emergencyContactAltPhoneRaw = String(
    pick('emergencyContactAltPhone', 'emergency_contact_alt_phone', '')
  ).trim();
  const legacyEmergency = String(
    pick('emergencyContact', 'emergency_contact', '')
  ).trim();

  const joiningDateRaw = pick('joiningDate', 'joining_date', '');
  const joiningDate = joiningDateRaw ? String(joiningDateRaw).trim() : '';
  const noticeDateRaw = pick('noticeDate', 'notice_date', '');
  const noticeDate = noticeDateRaw ? String(noticeDateRaw).trim() : '';
  const expectedMoveOutDateRaw = pick(
    'expectedMoveOutDate',
    'expected_move_out_date',
    ''
  );
  const expectedMoveOutDate = expectedMoveOutDateRaw
    ? String(expectedMoveOutDateRaw).trim()
    : '';
  const moveOutDateRaw = pick('moveOutDate', 'move_out_date', '');
  const moveOutDate = moveOutDateRaw ? String(moveOutDateRaw).trim() : '';
  const statusRaw = pick('status', 'status', 'Active');

  const personal = validateTenantPersonalFields({
    fullName,
    mobile: rawMobile,
    email,
    emergencyContact: legacyEmergency,
    emergencyContactName,
    emergencyContactRelationship,
    emergencyContactPhone: emergencyContactPhoneRaw,
    emergencyContactAltPhone: emergencyContactAltPhoneRaw,
    noticeDate,
    expectedMoveOutDate,
    moveOutDate,
    status: statusRaw,
  });

  if (!personal.isValid) {
    const err = new Error(formatValidationMessage(personal.errors));
    err.validationErrors = personal.errors;
    throw err;
  }

  if (joiningDate && !isValidISODate(joiningDate)) {
    throw new Error('Enter a valid joining date in YYYY-MM-DD format.');
  }

  const todayISO = getTodayISODate(options.referenceDate);
  let normalizedStatus = normalizeTenantStatusKey(statusRaw);

  // Automatically identify upcoming move-in dates unless user explicitly locked an ended/notice status
  if (
    joiningDate &&
    joiningDate > todayISO &&
    (normalizedStatus === 'active' || normalizedStatus === 'upcoming')
  ) {
    normalizedStatus = 'upcoming';
  }

  const derivedLegacyEmergency =
    legacyEmergency ||
    [
      emergencyContactName,
      emergencyContactRelationship ? `(${emergencyContactRelationship})` : '',
      personal.normalizedEmergencyPhone,
    ]
      .filter(Boolean)
      .join(' ');

  return {
    full_name: fullName,
    phone: personal.normalizedMobile,
    email,
    permanent_address: permanentAddress || null,
    profile_photo_uri: profilePhotoUri || null,
    notes: notes || null,
    emergency_contact: derivedLegacyEmergency || '',
    emergency_contact_name: emergencyContactName || null,
    emergency_contact_relationship: emergencyContactRelationship || null,
    emergency_contact_phone: personal.normalizedEmergencyPhone || null,
    emergency_contact_alt_phone: personal.normalizedEmergencyAltPhone || null,
    joining_date: joiningDate || null,
    notice_date: noticeDate || null,
    expected_move_out_date: expectedMoveOutDate || null,
    move_out_date: moveOutDate || null,
    status: normalizedStatus,
  };
}

/**
 * Maps a joined tenants + active assignment + latest lease row into the UI tenant profile model.
 */
export function mapTenantRow(row, referenceDateStr = getTodayISODate()) {
  if (!row) return null;

  const hasActiveAssignment = Boolean(row.active_assignment_id);
  const rawStatus = normalizeTenantStatusKey(row.status);
  const status = formatTenantStatusLabel(rawStatus);
  const joiningDate = row.active_joining_date || row.joining_date || '';
  const isUpcomingMoveIn =
    rawStatus === 'upcoming' ||
    Boolean(joiningDate && isValidISODate(joiningDate) && joiningDate > referenceDateStr && rawStatus === 'active');

  const leaseSummary = evaluateLeaseExpiry(
    {
      status: row.latest_agreement_status,
      endDate: row.latest_agreement_end_date,
    },
    referenceDateStr
  );

  const formattedEmergency =
    row.emergency_contact ||
    [
      row.emergency_contact_name,
      row.emergency_contact_relationship
        ? `(${row.emergency_contact_relationship})`
        : '',
      row.emergency_contact_phone,
    ]
      .filter(Boolean)
      .join(' ');

  return {
    id: row.id,
    fullName: row.full_name || '',
    mobile: row.phone || '',
    phone: row.phone || '',
    email: row.email || '',
    permanentAddress: row.permanent_address || '',
    profilePhotoUri: row.profile_photo_uri || '',
    notes: row.notes || '',
    emergencyContact: formattedEmergency || '',
    emergencyContactName: row.emergency_contact_name || '',
    emergencyContactRelationship: row.emergency_contact_relationship || '',
    emergencyContactPhone: row.emergency_contact_phone || '',
    emergencyContactAltPhone: row.emergency_contact_alt_phone || '',
    joiningDate,
    noticeDate: row.notice_date || '',
    expectedMoveOutDate: row.expected_move_out_date || '',
    moveOutDate: row.move_out_date || row.last_end_date || '',
    isUpcomingMoveIn,
    status,
    rawStatus,
    hasActiveAssignment,
    activeAssignmentId: row.active_assignment_id || '',
    assignmentStatus: hasActiveAssignment
      ? 'Active'
      : row.last_property_name
      ? 'Completed'
      : 'Unassigned',
    propertyId: row.active_property_id || '',
    propertyName: row.active_property_name || '',
    flatId: row.active_flat_id || '',
    flatNumber: row.active_flat_number || '',
    floorNumber: Number(row.active_floor_number) || 0,
    monthlyRent: hasActiveAssignment ? Number(row.active_monthly_rent) || 0 : 0,
    securityDeposit: hasActiveAssignment
      ? Number(row.active_security_deposit) || 0
      : 0,
    lastPropertyId: row.last_property_id || '',
    lastPropertyName: row.last_property_name || '',
    lastFlatId: row.last_flat_id || '',
    lastFlatNumber: row.last_flat_number || '',
    lastEndDate: row.last_end_date || '',
    latestAgreementId: row.latest_agreement_id || '',
    latestAgreementNumber: row.latest_agreement_number || '',
    latestAgreementStartDate: row.latest_agreement_start_date || '',
    latestAgreementEndDate: row.latest_agreement_end_date || '',
    latestAgreementStatus: leaseSummary.agreementStatus,
    agreementDaysRemaining: leaseSummary.daysRemaining,
    leaseExpiryBucket: leaseSummary.expiryBucket,
    leaseExpiryLabel: leaseSummary.expiryLabel,
    leaseDurationText: leaseSummary.durationText,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Transitions upcoming tenants to Active automatically when their joining date has arrived.
 */
export async function syncUpcomingTenantStatuses(referenceDate = getTodayISODate()) {
  const refStr = getTodayISODate(referenceDate);
  const nowIso = new Date().toISOString();

  const dueRows = await executeQuery(
    `SELECT id, full_name, joining_date
     FROM ${TABLE_NAMES.TENANTS}
     WHERE LOWER(status) = 'upcoming'
       AND joining_date IS NOT NULL
       AND date(joining_date) <= date(?);`,
    [refStr]
  );

  if (dueRows.length === 0) {
    return { updatedCount: 0, updatedIds: [] };
  }

  await runTransaction(async (txn) => {
    for (const row of dueRows) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.TENANTS}
         SET status = 'active', updated_at = ?
         WHERE id = ? AND LOWER(status) = 'upcoming';`,
        [nowIso, row.id],
        txn
      );
      await runStatement(
        `UPDATE ${TABLE_NAMES.FLATS}
         SET status = 'occupied', updated_at = ?
         WHERE id IN (
           SELECT flat_id FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS}
           WHERE tenant_id = ? AND LOWER(status) = 'active'
         );`,
        [nowIso, row.id],
        txn
      );
      await recordTenantActivity(
        {
          tenantId: row.id,
          eventType: 'status_changed',
          title: 'Tenant Activated on Move-In Date',
          description: `"${row.full_name}" transitioned from Upcoming to Active (${row.joining_date}).`,
          eventDate: row.joining_date || refStr,
          dedupeKey: `upcoming_activated:${row.id}:${row.joining_date || refStr}`,
        },
        txn
      );
    }
  });

  return {
    updatedCount: dueRows.length,
    updatedIds: dueRows.map((r) => r.id),
  };
}

/**
 * Validates and persists a new tenant profile in SQLite with idempotent activity logging.
 */
export async function createTenant(tenantInput = {}, dbOverride = null) {
  const normalized = normalizePersonalPayload(tenantInput, {}, {
    referenceDate: tenantInput.referenceDate,
  });
  const id = generateId('tent');
  const nowIso = new Date().toISOString();

  await insertRecord(
    TABLE_NAMES.TENANTS,
    {
      id,
      ...normalized,
      created_at: nowIso,
      updated_at: nowIso,
    },
    dbOverride
  );

  await recordTenantActivity(
    {
      tenantId: id,
      eventType: 'tenant_added',
      title: 'Tenant Added',
      description: `${normalized.full_name} registered (${formatTenantStatusLabel(normalized.status)}).`,
      eventDate: normalized.joining_date || nowIso.slice(0, 10),
      dedupeKey: `tenant_added:${id}`,
    },
    dbOverride
  );

  return getTenantById(id, dbOverride, { referenceDate: tenantInput.referenceDate });
}

/**
 * Atomically registers a new tenant AND creates their initial flat assignment inside one
 * database transaction. If flat assignment fails, tenant creation is rolled back cleanly.
 */
export async function registerTenantWithAssignment(formInput = {}) {
  const validation = validateTenantForm(formInput, { requireAssignment: true });
  if (!validation.isValid) {
    const err = new Error(formatValidationMessage(validation.errors));
    err.validationErrors = validation.errors;
    throw err;
  }

  let createdTenantId = '';

  await runTransaction(async (txn) => {
    const created = await createTenant(formInput, txn);
    createdTenantId = created.id;

    await assignTenantToFlat(
      {
        tenantId: created.id,
        propertyId: formInput.propertyId,
        flatId: formInput.flatId,
        joiningDate: formInput.joiningDate,
        monthlyRent: formInput.monthlyRent,
        securityDeposit: formInput.securityDeposit,
      },
      txn
    );
  });

  return getTenantById(createdTenantId, null, { referenceDate: formInput.referenceDate });
}

function applyTenantSort(rows = [], sortBy = 'default') {
  const copy = [...rows];
  switch (String(sortBy || 'default').toLowerCase()) {
    case 'alphabetical_asc':
    case 'name_asc':
      return copy.sort((a, b) =>
        String(a.fullName || '').localeCompare(String(b.fullName || ''), undefined, {
          sensitivity: 'base',
        })
      );
    case 'alphabetical_desc':
    case 'name_desc':
      return copy.sort((a, b) =>
        String(b.fullName || '').localeCompare(String(a.fullName || ''), undefined, {
          sensitivity: 'base',
        })
      );
    case 'latest_move_in':
      return copy.sort((a, b) =>
        String(b.joiningDate || '').localeCompare(String(a.joiningDate || ''))
      );
    case 'default':
    default:
      return copy;
  }
}

/**
 * Retrieves all saved tenants with active flat assignment and agreement expiry metadata.
 */
export async function getAllTenants({ status = 'All', sortBy = 'default', referenceDate } = {}) {
  const refStr = getTodayISODate(referenceDate);
  const params = [];
  let whereSql = '';

  if (status && String(status).toLowerCase() !== 'all') {
    whereSql = 'WHERE LOWER(t.status) = LOWER(?)';
    params.push(normalizeTenantStatusKey(status));
  }

  const rows = await executeQuery(
    `${TENANT_DIRECTORY_SELECT}
     ${whereSql}
     ORDER BY CASE
                WHEN LOWER(t.status) = 'active' THEN 0
                WHEN LOWER(t.status) = 'notice_period' THEN 1
                WHEN LOWER(t.status) = 'upcoming' THEN 2
                WHEN LOWER(t.status) = 'vacated' THEN 3
                ELSE 4
              END,
              datetime(t.created_at) DESC,
              t.full_name COLLATE NOCASE ASC;`,
    params
  );

  const mapped = rows.map((r) => mapTenantRow(r, refStr));
  return applyTenantSort(mapped, sortBy);
}

/**
 * Searches saved tenants by name, mobile, email, property, or flat, and filters by
 * tenant status, propertyId, flatId, and lease agreement expiry window.
 */
export async function searchTenants(queryOrOptions = '') {
  let queryText = '';
  let status = 'All';
  let propertyId = '';
  let flatId = '';
  let agreementExpiry = 'all';
  let sortBy = 'default';
  let referenceDate = null;

  if (typeof queryOrOptions === 'object' && queryOrOptions !== null) {
    queryText = queryOrOptions.query || '';
    status = queryOrOptions.status || 'All';
    propertyId = String(queryOrOptions.propertyId || '').trim();
    flatId = String(queryOrOptions.flatId || '').trim();
    agreementExpiry = String(queryOrOptions.agreementExpiry || 'all').trim().toLowerCase();
    sortBy = queryOrOptions.sortBy || 'default';
    referenceDate = queryOrOptions.referenceDate || null;
  } else {
    queryText = String(queryOrOptions || '');
  }

  const refStr = getTodayISODate(referenceDate);
  const trimmed = String(queryText || '').trim();
  const params = [];
  const clauses = [];

  if (status && String(status).toLowerCase() !== 'all') {
    clauses.push('LOWER(t.status) = LOWER(?)');
    params.push(normalizeTenantStatusKey(status));
  }

  if (trimmed) {
    const pattern = `%${escapeLikePattern(trimmed)}%`;
    clauses.push(
      `(t.full_name LIKE ? ESCAPE '\\'
        OR t.phone LIKE ? ESCAPE '\\'
        OR COALESCE(t.email, '') LIKE ? ESCAPE '\\'
        OR COALESCE(p.property_name, '') LIKE ? ESCAPE '\\'
        OR COALESCE(f.flat_number, '') LIKE ? ESCAPE '\\')`
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${TENANT_DIRECTORY_SELECT}
     ${whereSql}
     ORDER BY CASE
                WHEN LOWER(t.status) = 'active' THEN 0
                WHEN LOWER(t.status) = 'notice_period' THEN 1
                WHEN LOWER(t.status) = 'upcoming' THEN 2
                WHEN LOWER(t.status) = 'vacated' THEN 3
                ELSE 4
              END,
              datetime(t.created_at) DESC,
              t.full_name COLLATE NOCASE ASC;`,
    params
  );

  let mapped = rows.map((r) => mapTenantRow(r, refStr));

  if (propertyId) {
    mapped = mapped.filter(
      (t) => t.propertyId === propertyId || t.lastPropertyId === propertyId
    );
  }

  if (flatId) {
    mapped = mapped.filter(
      (t) => t.flatId === flatId || t.lastFlatId === flatId
    );
  }

  if (agreementExpiry && agreementExpiry !== 'all') {
    mapped = mapped.filter((t) => {
      if (agreementExpiry === 'expired') return t.leaseExpiryBucket === 'expired';
      if (agreementExpiry === 'within_30' || agreementExpiry === 'expiring_soon') {
        return t.leaseExpiryBucket === 'within_30';
      }
      if (agreementExpiry === 'within_60') {
        return (
          t.leaseExpiryBucket === 'within_30' ||
          t.leaseExpiryBucket === 'within_60'
        );
      }
      if (agreementExpiry === 'within_90') {
        return (
          t.leaseExpiryBucket === 'within_30' ||
          t.leaseExpiryBucket === 'within_60' ||
          t.leaseExpiryBucket === 'within_90'
        );
      }
      return true;
    });
  }

  return applyTenantSort(mapped, sortBy);
}

/**
 * Retrieves a single tenant profile by ID, or null if not found.
 */
export async function getTenantById(tenantId, dbOverride = null, options = {}) {
  if (!tenantId || typeof tenantId !== 'string' || !tenantId.trim()) {
    return null;
  }

  const refStr = getTodayISODate(options.referenceDate);
  const row = await queryFirst(
    `${TENANT_DIRECTORY_SELECT}
     WHERE t.id = ?
     LIMIT 1;`,
    [tenantId.trim()],
    dbOverride
  );
  return mapTenantRow(row, refStr);
}

/**
 * Updates tenant personal, photo, permanent address, emergency contact, notes, or lifecycle fields
 * on the existing tenant record without duplicating tenant rows.
 */
export async function updateTenant(tenantId, updates = {}, dbOverride = null) {
  const id = assertValidTenantId(tenantId);
  const nowIso = new Date().toISOString();

  const runWork = async (txn) => {
    const existing = await getTenantById(id, txn);
    if (!existing) {
      throw new Error('Tenant record not found.');
    }

    const normalized = normalizePersonalPayload(updates, existing, {
      referenceDate: updates.referenceDate,
    });

    if (
      (normalized.status === 'inactive' || normalized.status === 'vacated') &&
      existing.hasActiveAssignment &&
      !updates.__allowWithEndedAssignment
    ) {
      throw new Error(
        normalized.status === 'vacated'
          ? `Use Mark as Vacated to close "${existing.fullName}"'s flat assignment and record the move-out date cleanly.`
          : `Cannot mark "${existing.fullName}" inactive while an active flat assignment exists. End tenancy first.`
      );
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.TENANTS}
       SET full_name = ?,
           phone = ?,
           email = ?,
           permanent_address = ?,
           profile_photo_uri = ?,
           notes = ?,
           emergency_contact = ?,
           emergency_contact_name = ?,
           emergency_contact_relationship = ?,
           emergency_contact_phone = ?,
           emergency_contact_alt_phone = ?,
           joining_date = COALESCE(?, joining_date),
           notice_date = ?,
           expected_move_out_date = ?,
           move_out_date = ?,
           status = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        normalized.full_name,
        normalized.phone,
        normalized.email,
        normalized.permanent_address,
        normalized.profile_photo_uri,
        normalized.notes,
        normalized.emergency_contact,
        normalized.emergency_contact_name,
        normalized.emergency_contact_relationship,
        normalized.emergency_contact_phone,
        normalized.emergency_contact_alt_phone,
        normalized.joining_date,
        normalized.notice_date,
        normalized.expected_move_out_date,
        normalized.move_out_date,
        normalized.status,
        nowIso,
        id,
      ],
      txn
    );

    if (!updates.__skipActivityLog) {
      await recordTenantActivity(
        {
          tenantId: id,
          eventType: 'tenant_updated',
          title: 'Tenant Information Updated',
          description:
            normalized.status !== existing.rawStatus
              ? `Profile updated • Status changed to ${formatTenantStatusLabel(normalized.status)}.`
              : `Updated profile details for ${normalized.full_name}.`,
          eventDate: nowIso.slice(0, 10),
          dedupeKey: updates.activityDedupeKey || null,
        },
        txn
      );
    }
  };

  if (dbOverride) {
    await runWork(dbOverride);
    return getTenantById(id, dbOverride, { referenceDate: updates.referenceDate });
  }

  await runTransaction(runWork);
  return getTenantById(id, null, { referenceDate: updates.referenceDate });
}

/**
 * Updates personal details and (optionally) current active assignment terms atomically
 * without permitting unsafe property/flat reassignment.
 */
export async function updateTenantAndAssignment(tenantId, updates = {}) {
  const id = assertValidTenantId(tenantId);

  await runTransaction(async (txn) => {
    const existing = await getTenantById(id, txn);
    if (!existing) {
      throw new Error('Tenant record not found.');
    }

    const activeAssignment = await getActiveAssignmentByTenant(id, txn);
    await updateTenant(id, updates, txn);

    if (activeAssignment) {
      const hasAssignmentTermUpdates =
        updates.monthlyRent !== undefined ||
        updates.securityDeposit !== undefined ||
        updates.joiningDate !== undefined ||
        updates.propertyId !== undefined ||
        updates.flatId !== undefined;

      if (hasAssignmentTermUpdates) {
        await updateTenantAssignment(activeAssignment.id, updates, txn);
      }
    }
  });

  return getTenantById(id, null, { referenceDate: updates.referenceDate });
}

/**
 * Transitions a tenant into Notice Period, storing notice date and optional planned move-out date
 * while keeping their current unit active and rent billing intact until move-out.
 */
export async function startTenantNoticePeriod(
  tenantId,
  { noticeDate = getTodayISODate(), expectedMoveOutDate = '', notes } = {}
) {
  const id = assertValidTenantId(tenantId);
  const nDate = String(noticeDate || getTodayISODate()).trim();
  const expDate = String(expectedMoveOutDate || '').trim();

  if (!isValidISODate(nDate)) {
    throw new Error('Enter a valid notice date in YYYY-MM-DD format.');
  }
  if (expDate && !isValidISODate(expDate)) {
    throw new Error('Enter a valid expected move-out date in YYYY-MM-DD format.');
  }
  if (expDate && expDate < nDate) {
    throw new Error('Expected move-out date cannot be earlier than the notice date.');
  }

  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await getTenantById(id, txn);
    if (!existing) {
      throw new Error('Tenant record not found.');
    }
    if (existing.rawStatus === 'vacated' || existing.rawStatus === 'inactive') {
      throw new Error(
        `Cannot start notice period because "${existing.fullName}" is ${existing.status}.`
      );
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.TENANTS}
       SET status = 'notice_period',
           notice_date = ?,
           expected_move_out_date = ?,
           notes = COALESCE(?, notes),
           updated_at = ?
       WHERE id = ?;`,
      [nDate, expDate || null, notes !== undefined ? String(notes).trim() || null : null, nowIso, id],
      txn
    );

    await recordTenantActivity(
      {
        tenantId: id,
        eventType: 'notice_started',
        title: 'Notice Period Started',
        description: expDate
          ? `Notice recorded on ${nDate} • Expected move-out ${expDate}.`
          : `Notice period began on ${nDate}.`,
        eventDate: nDate,
        dedupeKey: `notice_started:${id}:${nDate}`,
      },
      txn
    );
  });

  return getTenantById(id);
}

/**
 * Transactionally marks a tenant as Vacated, closes any active flat assignment (marking the
 * flat Vacant), records the move-out date, and preserves ALL tenant, lease, payment,
 * deposit, and maintenance records permanently.
 */
export async function markTenantVacated(
  tenantId,
  { moveOutDate = getTodayISODate(), notes } = {}
) {
  const id = assertValidTenantId(tenantId);
  const resolvedMoveOut = String(moveOutDate || getTodayISODate()).trim();
  if (!isValidISODate(resolvedMoveOut)) {
    throw new Error('Enter a valid move-out date in YYYY-MM-DD format.');
  }

  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await getTenantById(id, txn);
    if (!existing) {
      throw new Error('Tenant record not found.');
    }

    const activeAssignment = await getActiveAssignmentByTenant(id, txn);
    if (activeAssignment) {
      await endTenantAssignment(
        activeAssignment.id,
        { endDate: resolvedMoveOut },
        txn
      );
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.TENANTS}
       SET status = 'vacated',
           move_out_date = ?,
           notes = COALESCE(?, notes),
           updated_at = ?
       WHERE id = ?;`,
      [
        resolvedMoveOut,
        notes !== undefined ? String(notes).trim() || null : null,
        nowIso,
        id,
      ],
      txn
    );

    await recordTenantActivity(
      {
        tenantId: id,
        eventType: 'tenant_vacated',
        title: 'Tenant Marked as Vacated',
        description: activeAssignment
          ? `Moved out of ${activeAssignment.propertyName} • Flat ${activeAssignment.flatNumber} on ${resolvedMoveOut}.`
          : `Marked vacated on ${resolvedMoveOut}.`,
        eventDate: resolvedMoveOut,
        dedupeKey: `tenant_vacated:${id}:${resolvedMoveOut}`,
      },
      txn
    );
  });

  return getTenantById(id);
}

/**
 * Safely deactivates a tenant, closing any active flat assignment transactionally
 * (marking the occupied flat vacant) while preserving all tenant, assignment, and financial history.
 */
export async function deactivateTenant(tenantId, { endDate } = {}) {
  const id = assertValidTenantId(tenantId);
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await getTenantById(id, txn);
    if (!existing) {
      throw new Error('Tenant record not found.');
    }

    const activeAssignment = await getActiveAssignmentByTenant(id, txn);
    if (activeAssignment) {
      await endTenantAssignment(activeAssignment.id, { endDate }, txn);
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.TENANTS} SET status = 'inactive', updated_at = ? WHERE id = ?;`,
      [nowIso, id],
      txn
    );

    await recordTenantActivity(
      {
        tenantId: id,
        eventType: 'status_changed',
        title: 'Tenant Marked Inactive',
        description: activeAssignment
          ? `Deactivated and vacated Flat ${activeAssignment.flatNumber} while preserving history.`
          : 'Tenant marked Inactive while preserving historical records.',
        eventDate: (endDate && isValidISODate(endDate) ? endDate : nowIso.slice(0, 10)),
        dedupeKey: `tenant_inactive:${id}:${nowIso.slice(0, 10)}`,
      },
      txn
    );
  });

  return getTenantById(id);
}

/**
 * Blocks permanent deletion whenever a tenant is linked to assignment, agreement, deposit,
 * payment, or maintenance records, directing callers to deactivation/archival instead.
 * Only permits permanent deletion when the tenant has zero linked records.
 */
export async function deleteTenantSafely(tenantId) {
  const id = assertValidTenantId(tenantId);
  let result = { deleted: false, tenantId: id };

  await runTransaction(async (txn) => {
    const existing = await getTenantById(id, txn);
    if (!existing) {
      throw new Error('Tenant record not found.');
    }

    const [
      assignmentsRow,
      agreementsRow,
      paymentsRow,
      transactionsRow,
      depositsRow,
      maintenanceRow,
    ] = await Promise.all([
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} WHERE tenant_id = ?;`,
        [id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.AGREEMENTS} WHERE tenant_id = ?;`,
        [id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.PAYMENTS} WHERE tenant_id = ?;`,
        [id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
         INNER JOIN ${TABLE_NAMES.PAYMENTS} p ON p.id = pt.payment_id
         WHERE p.tenant_id = ?;`,
        [id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.DEPOSITS} d
         INNER JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = d.agreement_id
         WHERE a.tenant_id = ?;`,
        [id],
        txn
      ),
      queryFirst(
        `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.MAINTENANCE} WHERE tenant_id = ?;`,
        [id],
        txn
      ),
    ]);

    const blockers = [];
    const assignmentCount = Number(assignmentsRow?.count) || 0;
    const agreementCount = Number(agreementsRow?.count) || 0;
    const paymentCount = Number(paymentsRow?.count) || 0;
    const txnCount = Number(transactionsRow?.count) || 0;
    const depositCount = Number(depositsRow?.count) || 0;
    const maintenanceCount = Number(maintenanceRow?.count) || 0;

    if (assignmentCount > 0) blockers.push(`${assignmentCount} flat assignment record(s)`);
    if (agreementCount > 0) blockers.push(`${agreementCount} rental agreement(s)`);
    if (paymentCount > 0) blockers.push(`${paymentCount} rent obligation record(s)`);
    if (txnCount > 0) blockers.push(`${txnCount} payment transaction(s)`);
    if (depositCount > 0) blockers.push(`${depositCount} security deposit record(s)`);
    if (maintenanceCount > 0) blockers.push(`${maintenanceCount} maintenance request(s)`);

    if (blockers.length > 0) {
      throw new Error(
        `Cannot permanently delete "${existing.fullName}" because historical records exist (${blockers.join(', ')}). Mark vacated or deactivate the tenant instead to preserve history.`
      );
    }

    await runStatement(
      `DELETE FROM ${TABLE_NAMES.TENANTS} WHERE id = ?;`,
      [id],
      txn
    );
    result = { deleted: true, tenantId: id };
  });

  return result;
}

/**
 * Computes portfolio-wide tenant lifecycle & lease expiry dashboard statistics from SQLite.
 */
export async function getTenantStatistics(referenceDate = getTodayISODate()) {
  const refStr = getTodayISODate(referenceDate);

  const [row, agreementRows] = await Promise.all([
    queryFirst(
      `SELECT
         COUNT(*) AS total_tenants,
         COALESCE(SUM(CASE WHEN LOWER(t.status) = 'active' THEN 1 ELSE 0 END), 0) AS active_tenants,
         COALESCE(SUM(CASE WHEN LOWER(t.status) = 'upcoming' THEN 1 ELSE 0 END), 0) AS upcoming_tenants,
         COALESCE(SUM(CASE WHEN LOWER(t.status) IN ('notice_period', 'notice period') THEN 1 ELSE 0 END), 0) AS notice_period_tenants,
         COALESCE(SUM(CASE WHEN LOWER(t.status) = 'vacated' THEN 1 ELSE 0 END), 0) AS vacated_tenants,
         COALESCE(SUM(CASE WHEN LOWER(t.status) = 'inactive' THEN 1 ELSE 0 END), 0) AS inactive_tenants,
         COUNT(DISTINCT CASE WHEN ta.id IS NOT NULL THEN t.id END) AS assigned_tenants
       FROM ${TABLE_NAMES.TENANTS} t
       LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
         ON ta.tenant_id = t.id AND LOWER(ta.status) = 'active';`
    ),
    executeQuery(
      `SELECT id, status, end_date
       FROM ${TABLE_NAMES.AGREEMENTS}
       WHERE LOWER(COALESCE(status, 'active')) != 'terminated';`
    ),
  ]);

  let agreementsExpiringSoon = 0;
  let agreementsExpiringWithin60 = 0;
  let agreementsExpiringWithin90 = 0;
  let expiredAgreements = 0;

  for (const ag of agreementRows) {
    const info = evaluateLeaseExpiry({ status: ag.status, endDate: ag.end_date }, refStr);
    if (info.expiryBucket === 'expired') expiredAgreements += 1;
    else if (info.expiryBucket === 'within_30') {
      agreementsExpiringSoon += 1;
      agreementsExpiringWithin60 += 1;
      agreementsExpiringWithin90 += 1;
    } else if (info.expiryBucket === 'within_60') {
      agreementsExpiringWithin60 += 1;
      agreementsExpiringWithin90 += 1;
    } else if (info.expiryBucket === 'within_90') {
      agreementsExpiringWithin90 += 1;
    }
  }

  const totalTenants = Number(row?.total_tenants) || 0;
  const activeTenants = Number(row?.active_tenants) || 0;
  const upcomingTenants = Number(row?.upcoming_tenants) || 0;
  const noticePeriodTenants = Number(row?.notice_period_tenants) || 0;
  const vacatedTenants = Number(row?.vacated_tenants) || 0;
  const inactiveTenants = Number(row?.inactive_tenants) || 0;
  const assignedTenants = Number(row?.assigned_tenants) || 0;

  return {
    totalTenants,
    activeTenants,
    upcomingTenants,
    noticePeriodTenants,
    vacatedTenants,
    inactiveTenants,
    assignedTenants,
    unassignedTenants: Math.max(0, totalTenants - assignedTenants),
    agreementsExpiringSoon,
    agreementsExpiringWithin60,
    agreementsExpiringWithin90,
    expiredAgreements,
  };
}

/**
 * Retrieves complete tenant profile, lifecycle state, rental history, lease expiry tracking,
 * attached local documents, accurate SQLite financial summary, maintenance summary,
 * and merged activity timeline.
 */
export async function getTenantRentalDetails(
  tenantId,
  { referenceDate = getTodayISODate() } = {}
) {
  const validId = assertValidTenantId(tenantId);
  const refStr = getTodayISODate(referenceDate);
  const tenant = await getTenantById(validId, null, { referenceDate: refStr });
  if (!tenant) {
    return null;
  }

  const [
    assignmentHistory,
    agreementRows,
    rentRecords,
    paymentHistory,
    depositRows,
    maintenanceSummary,
    documents,
    activityTimeline,
    photoStatus,
  ] = await Promise.all([
    getTenantAssignmentHistory(validId),
    executeQuery(
      `SELECT a.*, p.property_name, f.flat_number
       FROM ${TABLE_NAMES.AGREEMENTS} a
       LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = a.property_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
       WHERE a.tenant_id = ?
       ORDER BY date(a.start_date) DESC, datetime(a.created_at) DESC;`,
      [validId]
    ),
    getRentRecords({ tenantId: validId, referenceDate: refStr }),
    getPaymentHistory({ tenantId: validId }),
    executeQuery(
      `SELECT
         d.id AS deposit_id,
         d.agreement_id,
         d.original_amount,
         d.received_date,
         a.agreement_number,
         COALESCE(
           (
             SELECT SUM(dt.amount)
             FROM ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt
             WHERE dt.deposit_id = d.id AND dt.transaction_type = 'refund'
           ),
           0
         ) AS total_refunded
       FROM ${TABLE_NAMES.DEPOSITS} d
       INNER JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = d.agreement_id
       WHERE a.tenant_id = ?
       ORDER BY datetime(d.created_at) DESC;`,
      [validId]
    ),
    getTenantMaintenanceSummary(validId),
    getTenantDocuments(validId),
    getTenantActivityTimeline(validId),
    tenant.profilePhotoUri
      ? getPhotoAvailability(tenant.profilePhotoUri)
      : Promise.resolve({ exists: false }),
  ]);

  const activeAssignment =
    assignmentHistory.find((item) => item.rawStatus === 'active') || null;
  const latestAssignment = activeAssignment || assignmentHistory[0] || null;

  const mappedAgreements = agreementRows.map((row) => {
    const expiryInfo = evaluateLeaseExpiry(
      { status: row.status, endDate: row.end_date },
      refStr
    );
    return {
      id: row.id,
      agreementNumber: row.agreement_number || '',
      tenantAssignmentId: row.tenant_assignment_id || '',
      propertyId: row.property_id,
      propertyName: row.property_name || '',
      flatId: row.flat_id,
      flatNumber: row.flat_number || '',
      startDate: row.start_date,
      endDate: row.end_date,
      monthlyRent: Number(row.monthly_rent) || 0,
      securityDeposit: Number(row.security_deposit) || 0,
      renewalDate: row.renewal_date || '',
      documentUri: row.document_uri || '',
      documentName: row.document_name || '',
      status: expiryInfo.agreementStatus,
      daysRemaining: expiryInfo.daysRemaining,
      expiryBucket: expiryInfo.expiryBucket,
      expiryLabel: expiryInfo.expiryLabel,
      durationText: expiryInfo.durationText,
    };
  });

  const latestAgreement =
    mappedAgreements.find((a) => a.status === 'Active' || a.status === 'Expiring Soon') ||
    mappedAgreements[0] ||
    null;

  // Map assignment ID -> matching agreement for rich Rental History cards (Feature 4)
  const agreementByAssignmentId = new Map();
  for (const ag of mappedAgreements) {
    if (ag.tenantAssignmentId && !agreementByAssignmentId.has(ag.tenantAssignmentId)) {
      agreementByAssignmentId.set(ag.tenantAssignmentId, ag);
    }
  }

  const rentalHistory = assignmentHistory.map((asgn) => {
    const linkedAg =
      agreementByAssignmentId.get(asgn.id) ||
      mappedAgreements.find(
        (ag) =>
          ag.propertyId === asgn.propertyId &&
          ag.flatId === asgn.flatId &&
          ag.startDate >= asgn.joiningDate
      ) ||
      null;
    return {
      ...asgn,
      agreementId: linkedAg?.id || '',
      agreementNumber: linkedAg?.agreementNumber || '',
      agreementStartDate: linkedAg?.startDate || '',
      agreementEndDate: linkedAg?.endDate || '',
      agreementStatus: linkedAg?.status || '',
      moveInDate: asgn.joiningDate,
      moveOutDate: asgn.endDate || '',
    };
  });

  // Security deposit totals (kept strictly separate from collected rent)
  const totalSecurityDepositOriginal = depositRows.reduce(
    (sum, d) => sum + (Number(d.original_amount) || 0),
    0
  );
  const totalSecurityDepositRefunded = depositRows.reduce(
    (sum, d) => sum + (Number(d.total_refunded) || 0),
    0
  );
  const totalSecurityDepositHeld = Math.max(
    0,
    totalSecurityDepositOriginal - totalSecurityDepositRefunded
  );

  const latestDepositRow = depositRows[0] || null;
  let depositSummary = null;
  if (latestDepositRow) {
    const originalDeposit = Number(latestDepositRow.original_amount) || 0;
    const refundedAmount = Number(latestDepositRow.total_refunded) || 0;
    const remainingBalance = Math.max(0, originalDeposit - refundedAmount);
    const statusLabel =
      remainingBalance === 0
        ? 'Refunded'
        : refundedAmount > 0
        ? 'Partially Refunded'
        : 'Held';
    depositSummary = {
      depositId: latestDepositRow.deposit_id,
      agreementId: latestDepositRow.agreement_id,
      agreementNumber: latestDepositRow.agreement_number || '',
      originalDeposit,
      refundedAmount,
      remainingBalance,
      receivedDate: latestDepositRow.received_date || '',
      statusLabel,
      badgeStatus:
        statusLabel === 'Refunded'
          ? 'Completed'
          : statusLabel === 'Partially Refunded'
          ? 'Partially Paid'
          : 'Paid',
    };
  }

  const currentBillingMonth = refStr.slice(0, 7);
  const currentMonthRent =
    rentRecords.find((r) => r.billingMonth === currentBillingMonth) || null;
  const activeRentRecord =
    currentMonthRent ||
    rentRecords.find((r) => r.outstandingBalance > 0) ||
    rentRecords[0] ||
    null;

  // Compute collected rent strictly from actual payment transactions (never deposits!)
  const totalRentExpected = rentRecords.reduce(
    (sum, r) => sum + (Number(r.expectedAmount) || 0),
    0
  );
  const totalCollectedFromTx = paymentHistory.reduce(
    (sum, tx) => sum + (Number(tx.amount) || 0),
    0
  );
  const totalPaidOnRecords = rentRecords.reduce(
    (sum, r) => sum + (Number(r.paidAmount) || 0),
    0
  );
  const totalRentPaid =
    paymentHistory.length > 0 ? totalCollectedFromTx : totalPaidOnRecords;
  const totalRentOutstanding = rentRecords.reduce(
    (sum, r) => sum + (Number(r.outstandingBalance) || 0),
    0
  );
  const totalOverdueRent = rentRecords
    .filter((r) => r.isOverdue)
    .reduce((sum, r) => sum + (Number(r.outstandingBalance) || 0), 0);

  const latestPaymentDate = paymentHistory[0]?.paymentDate || '';
  const recentTransactions = paymentHistory.slice(0, 5);

  const effectiveDepositHeld =
    depositRows.length > 0
      ? totalSecurityDepositHeld
      : activeAssignment?.securityDeposit ??
        latestAssignment?.securityDeposit ??
        latestAgreement?.securityDeposit ??
        0;

  return {
    tenant: {
      ...tenant,
      profilePhotoAvailable: Boolean(photoStatus?.exists),
    },
    activeAssignment,
    latestAssignment,
    assignmentHistory,
    rentalHistory,
    agreement: latestAgreement,
    agreements: mappedAgreements,
    leaseSummary: {
      activeAgreement: latestAgreement,
      totalAgreements: mappedAgreements.length,
      expiredCount: mappedAgreements.filter((a) => a.expiryBucket === 'expired').length,
      expiringWithin30Count: mappedAgreements.filter((a) => a.expiryBucket === 'within_30').length,
      expiringWithin60Count: mappedAgreements.filter(
        (a) => a.expiryBucket === 'within_30' || a.expiryBucket === 'within_60'
      ).length,
      expiringWithin90Count: mappedAgreements.filter(
        (a) =>
          a.expiryBucket === 'within_30' ||
          a.expiryBucket === 'within_60' ||
          a.expiryBucket === 'within_90'
      ).length,
    },
    depositSummary,
    rentRecords,
    currentMonthRent,
    rentSummary: {
      currentRent: currentMonthRent,
      focusRent: activeRentRecord,
      currentBillingMonth,
      totalExpected: totalRentExpected,
      totalPaid: totalRentPaid,
      totalOutstanding: totalRentOutstanding,
      totalOverdue: totalOverdueRent,
      hasOverdue: rentRecords.some((r) => r.isOverdue),
      recordCount: rentRecords.length,
    },
    financialSummary: {
      totalRentExpected,
      totalRentCollected: totalRentPaid,
      totalOutstandingRent: totalRentOutstanding,
      totalOverdueRent,
      totalSecurityDeposit: effectiveDepositHeld,
      totalSecurityDepositOriginal,
      totalSecurityDepositRefunded,
      latestPaymentDate,
      recentTransactions,
      paymentHistoryCount: paymentHistory.length,
    },
    paymentHistory,
    maintenanceSummary,
    documents,
    activityTimeline,
    depositAmount:
      depositSummary?.remainingBalance ??
      activeAssignment?.securityDeposit ??
      latestAssignment?.securityDeposit ??
      latestAgreement?.securityDeposit ??
      0,
  };
}
