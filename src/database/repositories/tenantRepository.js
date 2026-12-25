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
  isValidISODate,
  validateTenantForm,
  validateTenantPersonalFields,
} from '../../utils/validators';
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
      SELECT lp.property_name
      FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} lta
      INNER JOIN ${TABLE_NAMES.PROPERTIES} lp ON lp.id = lta.property_id
      WHERE lta.tenant_id = t.id
      ORDER BY date(lta.joining_date) DESC, datetime(lta.created_at) DESC
      LIMIT 1
    ) AS last_property_name,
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
    ) AS last_end_date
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

function formatTenantStatusLabel(status = 'active') {
  return String(status || 'active').trim().toLowerCase() === 'inactive'
    ? 'Inactive'
    : 'Active';
}

function formatValidationMessage(errors = {}) {
  const firstError = Object.values(errors).find(Boolean);
  return firstError || 'Please complete all required tenant fields correctly.';
}

function normalizePersonalPayload(input = {}, fallback = {}) {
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
  const emergencyContact = String(
    pick('emergencyContact', 'emergency_contact', '')
  ).trim();
  const joiningDateRaw = pick('joiningDate', 'joining_date', '');
  const joiningDate = joiningDateRaw ? String(joiningDateRaw).trim() : '';
  const statusRaw = pick('status', 'status', 'Active');

  const personal = validateTenantPersonalFields({
    fullName,
    mobile: rawMobile,
    email,
    emergencyContact,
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

  return {
    full_name: fullName,
    phone: personal.normalizedMobile,
    email,
    emergency_contact: emergencyContact,
    joining_date: joiningDate || null,
    status:
      String(statusRaw || 'active').trim().toLowerCase() === 'inactive'
        ? 'inactive'
        : 'active',
  };
}

/**
 * Maps a joined tenants + active assignment SQLite row into the UI tenant profile model.
 */
export function mapTenantRow(row) {
  if (!row) return null;

  const hasActiveAssignment = Boolean(row.active_assignment_id);
  const status = formatTenantStatusLabel(row.status);

  return {
    id: row.id,
    fullName: row.full_name || '',
    mobile: row.phone || '',
    phone: row.phone || '',
    email: row.email || '',
    emergencyContact: row.emergency_contact || '',
    joiningDate: row.active_joining_date || row.joining_date || '',
    status,
    rawStatus: String(row.status || 'active').toLowerCase(),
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
    lastPropertyName: row.last_property_name || '',
    lastFlatNumber: row.last_flat_number || '',
    lastEndDate: row.last_end_date || '',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Validates and persists a new tenant profile in SQLite.
 */
export async function createTenant(tenantInput = {}, dbOverride = null) {
  const normalized = normalizePersonalPayload(tenantInput);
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

  return getTenantById(id, dbOverride);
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

  return getTenantById(createdTenantId);
}

/**
 * Retrieves all saved tenants with active flat assignment metadata.
 */
export async function getAllTenants({ status = 'All' } = {}) {
  const params = [];
  let whereSql = '';

  if (status && String(status).toLowerCase() !== 'all') {
    whereSql = 'WHERE LOWER(t.status) = LOWER(?)';
    params.push(String(status).trim());
  }

  const rows = await executeQuery(
    `${TENANT_DIRECTORY_SELECT}
     ${whereSql}
     ORDER BY CASE WHEN LOWER(t.status) = 'active' THEN 0 ELSE 1 END,
              datetime(t.created_at) DESC,
              t.full_name COLLATE NOCASE ASC;`,
    params
  );

  return rows.map(mapTenantRow);
}

/**
 * Searches saved tenants by name, mobile, assigned/recent property name, or flat number,
 * with optional Active/Inactive filter.
 */
export async function searchTenants(queryOrOptions = '') {
  let queryText = '';
  let status = 'All';

  if (typeof queryOrOptions === 'object' && queryOrOptions !== null) {
    queryText = queryOrOptions.query || '';
    status = queryOrOptions.status || 'All';
  } else {
    queryText = String(queryOrOptions || '');
  }

  const trimmed = String(queryText || '').trim();
  const params = [];
  const clauses = [];

  if (status && String(status).toLowerCase() !== 'all') {
    clauses.push('LOWER(t.status) = LOWER(?)');
    params.push(String(status).trim());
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
     ORDER BY CASE WHEN LOWER(t.status) = 'active' THEN 0 ELSE 1 END,
              datetime(t.created_at) DESC,
              t.full_name COLLATE NOCASE ASC;`,
    params
  );

  return rows.map(mapTenantRow);
}

/**
 * Retrieves a single tenant profile by ID, or null if not found.
 */
export async function getTenantById(tenantId, dbOverride = null) {
  if (!tenantId || typeof tenantId !== 'string' || !tenantId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${TENANT_DIRECTORY_SELECT}
     WHERE t.id = ?
     LIMIT 1;`,
    [tenantId.trim()],
    dbOverride
  );
  return mapTenantRow(row);
}

/**
 * Updates tenant personal details (preserving historical assignment and financial records).
 */
export async function updateTenant(tenantId, updates = {}, dbOverride = null) {
  const id = assertValidTenantId(tenantId);
  const nowIso = new Date().toISOString();

  const runWork = async (txn) => {
    const existing = await getTenantById(id, txn);
    if (!existing) {
      throw new Error('Tenant record not found.');
    }

    const normalized = normalizePersonalPayload(updates, existing);

    if (
      normalized.status === 'inactive' &&
      existing.hasActiveAssignment &&
      !updates.__allowWithEndedAssignment
    ) {
      throw new Error(
        `Cannot mark "${existing.fullName}" inactive while an active flat assignment exists. End tenancy first.`
      );
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.TENANTS}
       SET full_name = ?,
           phone = ?,
           email = ?,
           emergency_contact = ?,
           joining_date = COALESCE(?, joining_date),
           status = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        normalized.full_name,
        normalized.phone,
        normalized.email,
        normalized.emergency_contact,
        normalized.joining_date,
        normalized.status,
        nowIso,
        id,
      ],
      txn
    );
  };

  if (dbOverride) {
    await runWork(dbOverride);
    return getTenantById(id, dbOverride);
  }

  await runTransaction(runWork);
  return getTenantById(id);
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
  });

  return getTenantById(id);
}

/**
 * Blocks permanent deletion whenever a tenant is linked to assignment, agreement, deposit,
 * payment, or payment_transaction records, directing callers to deactivation/archival instead.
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
        `Cannot permanently delete "${existing.fullName}" because historical records exist (${blockers.join(', ')}). Deactivate the tenant instead to preserve history.`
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
 * Computes portfolio-wide tenant statistics from SQLite.
 */
export async function getTenantStatistics() {
  const row = await queryFirst(
    `SELECT
       COUNT(*) AS total_tenants,
       COALESCE(SUM(CASE WHEN LOWER(t.status) = 'active' THEN 1 ELSE 0 END), 0) AS active_tenants,
       COALESCE(SUM(CASE WHEN LOWER(t.status) = 'inactive' THEN 1 ELSE 0 END), 0) AS inactive_tenants,
       COUNT(DISTINCT CASE WHEN ta.id IS NOT NULL THEN t.id END) AS assigned_tenants
     FROM ${TABLE_NAMES.TENANTS} t
     LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
       ON ta.tenant_id = t.id AND LOWER(ta.status) = 'active';`
  );

  const totalTenants = Number(row?.total_tenants) || 0;
  const activeTenants = Number(row?.active_tenants) || 0;
  const inactiveTenants = Number(row?.inactive_tenants) || 0;
  const assignedTenants = Number(row?.assigned_tenants) || 0;

  return {
    totalTenants,
    activeTenants,
    inactiveTenants,
    assignedTenants,
    unassignedTenants: Math.max(0, totalTenants - assignedTenants),
  };
}

/**
 * Retrieves full tenant profile, active assignment, assignment history, and any
 * linked agreement, payment, and deposit records from SQLite.
 */
export async function getTenantRentalDetails(tenantId) {
  const validId = assertValidTenantId(tenantId);
  const tenant = await getTenantById(validId);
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
      getRentRecords({ tenantId: validId }),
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
    ]);

  const activeAssignment =
    assignmentHistory.find((item) => item.rawStatus === 'active') || null;
  const latestAssignment = activeAssignment || assignmentHistory[0] || null;
  const mappedAgreements = agreementRows.map((row) => {
    const statusInfo = computeAgreementStatus({
      status: row.status,
      endDate: row.end_date,
    });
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
      status: statusInfo.status,
    };
  });
  const latestAgreement =
    mappedAgreements.find((a) => a.status === 'Active' || a.status === 'Expiring Soon') ||
    mappedAgreements[0] ||
    null;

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

  const currentBillingMonth = new Date().toISOString().slice(0, 7);
  const currentMonthRent =
    rentRecords.find((r) => r.billingMonth === currentBillingMonth) || null;
  const activeRentRecord =
    currentMonthRent ||
    rentRecords.find((r) => r.outstandingBalance > 0) ||
    rentRecords[0] ||
    null;

  const totalRentExpected = rentRecords.reduce(
    (sum, r) => sum + (Number(r.expectedAmount) || 0),
    0
  );
  const totalRentPaid = rentRecords.reduce(
    (sum, r) => sum + (Number(r.paidAmount) || 0),
    0
  );
  const totalRentOutstanding = rentRecords.reduce(
    (sum, r) => sum + (Number(r.outstandingBalance) || 0),
    0
  );

  return {
    tenant,
    activeAssignment,
    latestAssignment,
    assignmentHistory,
    agreement: latestAgreement,
    agreements: mappedAgreements,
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
      hasOverdue: rentRecords.some((r) => r.isOverdue),
      recordCount: rentRecords.length,
    },
    paymentHistory,
    maintenanceSummary,
    depositAmount:
      depositSummary?.remainingBalance ??
      activeAssignment?.securityDeposit ??
      latestAssignment?.securityDeposit ??
      latestAgreement?.securityDeposit ??
      0,
  };
}
