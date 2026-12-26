import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { isValidISODate } from '../../utils/validators';

const ASSIGNMENT_SELECT = `
  SELECT
    ta.*,
    t.full_name AS tenant_name,
    t.phone AS tenant_phone,
    t.status AS tenant_status,
    p.property_name AS property_name,
    f.flat_number AS flat_number,
    f.floor_number AS floor_number,
    f.status AS flat_status
  FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
  INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = ta.tenant_id
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = ta.property_id
  INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = ta.flat_id
`;

function assertValidId(id, label = 'ID') {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new Error(`A valid ${label} is required.`);
  }
  return id.trim();
}

function formatAssignmentStatus(status = 'active') {
  const lower = String(status || 'active').trim().toLowerCase();
  if (lower === 'completed') return 'Completed';
  if (lower === 'inactive') return 'Inactive';
  return 'Active';
}

function getTodayISODate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Maps a joined tenant_assignments row into UI-friendly camelCase fields.
 */
export function mapAssignmentRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name || '',
    tenantPhone: row.tenant_phone || '',
    tenantStatus:
      String(row.tenant_status || 'active').toLowerCase() === 'inactive'
        ? 'Inactive'
        : 'Active',
    propertyId: row.property_id,
    propertyName: row.property_name || '',
    flatId: row.flat_id,
    flatNumber: row.flat_number || '',
    floorNumber: Number(row.floor_number) || 0,
    flatStatus: row.flat_status || 'vacant',
    joiningDate: row.joining_date || '',
    monthlyRent: Number(row.monthly_rent) || 0,
    securityDeposit: Number(row.security_deposit) || 0,
    status: formatAssignmentStatus(row.status),
    rawStatus: String(row.status || 'active').toLowerCase(),
    endDate: row.end_date || '',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function validateAssignmentTerms({ joiningDate, monthlyRent, securityDeposit }) {
  const dateStr = String(joiningDate || '').trim();
  if (!dateStr || !isValidISODate(dateStr)) {
    throw new Error('Enter a valid joining date in YYYY-MM-DD format.');
  }

  const rent = Number(monthlyRent);
  if (!Number.isFinite(rent) || rent <= 0) {
    throw new Error('Monthly rent must be greater than ₹0.');
  }

  const deposit = securityDeposit === undefined || securityDeposit === '' ? 0 : Number(securityDeposit);
  if (!Number.isFinite(deposit) || deposit < 0) {
    throw new Error('Security deposit must be ₹0 or greater.');
  }

  return {
    joining_date: dateStr,
    monthly_rent: rent,
    security_deposit: deposit,
  };
}

/**
 * Transactionally assigns an active tenant to a vacant flat within the selected property,
 * marking the flat occupied and enforcing single-active-assignment guarantees.
 */
export async function assignTenantToFlat(input = {}, dbOverride = null) {
  const tenantId = assertValidId(input.tenantId ?? input.tenant_id, 'tenant ID');
  const propertyId = assertValidId(input.propertyId ?? input.property_id, 'property ID');
  const flatId = assertValidId(input.flatId ?? input.flat_id, 'flat ID');
  const terms = validateAssignmentTerms({
    joiningDate: input.joiningDate ?? input.joining_date,
    monthlyRent: input.monthlyRent ?? input.monthly_rent,
    securityDeposit: input.securityDeposit ?? input.security_deposit,
  });

  const assignmentId = generateId('asgn');
  const nowIso = new Date().toISOString();

  const runWork = async (txn) => {
    const [tenant, property, flat, activeFlatAssignment, activeTenantAssignment] =
      await Promise.all([
        queryFirst(
          `SELECT id, full_name, status FROM ${TABLE_NAMES.TENANTS} WHERE id = ? LIMIT 1;`,
          [tenantId],
          txn
        ),
        queryFirst(
          `SELECT id, property_name FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
          [propertyId],
          txn
        ),
        queryFirst(
          `SELECT id, property_id, flat_number, status FROM ${TABLE_NAMES.FLATS} WHERE id = ? LIMIT 1;`,
          [flatId],
          txn
        ),
        queryFirst(
          `SELECT id FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} WHERE flat_id = ? AND LOWER(status) = 'active' LIMIT 1;`,
          [flatId],
          txn
        ),
        queryFirst(
          `SELECT id FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} WHERE tenant_id = ? AND LOWER(status) = 'active' LIMIT 1;`,
          [tenantId],
          txn
        ),
      ]);

    if (!tenant) {
      throw new Error('Selected tenant does not exist.');
    }
    const tenantStatusLower = String(tenant.status || 'active').toLowerCase();
    if (!['active', 'upcoming', 'notice_period'].includes(tenantStatusLower)) {
      throw new Error(
        `Cannot assign "${tenant.full_name}" because the tenant is currently ${tenantStatusLower}.`
      );
    }
    if (!property) {
      throw new Error('Selected property does not exist.');
    }
    if (!flat) {
      throw new Error('Selected flat does not exist.');
    }
    if (flat.property_id !== propertyId) {
      throw new Error(
        `Flat "${flat.flat_number}" does not belong to "${property.property_name}".`
      );
    }
    if (
      activeFlatAssignment ||
      !['vacant', 'reserved'].includes(String(flat.status || 'vacant').toLowerCase())
    ) {
      throw new Error(
        `Flat "${flat.flat_number}" is not vacant and cannot be assigned to another tenant.`
      );
    }
    if (activeTenantAssignment) {
      throw new Error(
        `"${tenant.full_name}" already has an active flat assignment. End the current tenancy first.`
      );
    }

    await insertRecord(
      TABLE_NAMES.TENANT_ASSIGNMENTS,
      {
        id: assignmentId,
        tenant_id: tenantId,
        property_id: propertyId,
        flat_id: flatId,
        ...terms,
        status: 'active',
        end_date: null,
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );

    const nextFlatStatus = tenantStatusLower === 'upcoming' ? 'reserved' : 'occupied';
    await runStatement(
      `UPDATE ${TABLE_NAMES.FLATS} SET status = ?, updated_at = ? WHERE id = ?;`,
      [nextFlatStatus, nowIso, flatId],
      txn
    );
  };

  if (dbOverride) {
    await runWork(dbOverride);
    return getAssignmentById(assignmentId, dbOverride);
  }

  await runTransaction(runWork);
  return getAssignmentById(assignmentId);
}

/**
 * Retrieves an assignment record by ID with tenant/property/flat metadata.
 */
export async function getAssignmentById(assignmentId, dbOverride = null) {
  if (!assignmentId || typeof assignmentId !== 'string' || !assignmentId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${ASSIGNMENT_SELECT} WHERE ta.id = ? LIMIT 1;`,
    [assignmentId.trim()],
    dbOverride
  );
  return mapAssignmentRow(row);
}

/**
 * Retrieves the currently active assignment for a tenant, or null if unassigned.
 */
export async function getActiveAssignmentByTenant(tenantId, dbOverride = null) {
  if (!tenantId || typeof tenantId !== 'string' || !tenantId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${ASSIGNMENT_SELECT}
     WHERE ta.tenant_id = ? AND LOWER(ta.status) = 'active'
     LIMIT 1;`,
    [tenantId.trim()],
    dbOverride
  );
  return mapAssignmentRow(row);
}

/**
 * Retrieves the currently active assignment occupying a flat, or null if vacant.
 */
export async function getActiveAssignmentByFlat(flatId, dbOverride = null) {
  if (!flatId || typeof flatId !== 'string' || !flatId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${ASSIGNMENT_SELECT}
     WHERE ta.flat_id = ? AND LOWER(ta.status) = 'active'
     LIMIT 1;`,
    [flatId.trim()],
    dbOverride
  );
  return mapAssignmentRow(row);
}

/**
 * Retrieves complete assignment history (active and completed) for a tenant.
 */
export async function getTenantAssignmentHistory(tenantId, dbOverride = null) {
  const validId = assertValidId(tenantId, 'tenant ID');
  const rows = await executeQuery(
    `${ASSIGNMENT_SELECT}
     WHERE ta.tenant_id = ?
     ORDER BY CASE WHEN LOWER(ta.status) = 'active' THEN 0 ELSE 1 END,
              date(ta.joining_date) DESC,
              datetime(ta.created_at) DESC;`,
    [validId],
    dbOverride
  );
  return rows.map(mapAssignmentRow);
}

/**
 * Updates financial terms or joining date on an active assignment without permitting
 * unsafe direct property/flat reassignment on existing assignment rows.
 */
export async function updateTenantAssignment(assignmentId, updates = {}, dbOverride = null) {
  const id = assertValidId(assignmentId, 'assignment ID');
  const nowIso = new Date().toISOString();

  const runWork = async (txn) => {
    const existing = await getAssignmentById(id, txn);
    if (!existing) {
      throw new Error('Tenant assignment record not found.');
    }
    if (existing.rawStatus !== 'active') {
      throw new Error('Historical completed assignments cannot be modified directly.');
    }

    const incomingProp = updates.propertyId ?? updates.property_id;
    const incomingFlat = updates.flatId ?? updates.flat_id;
    if (
      (incomingProp && incomingProp !== existing.propertyId) ||
      (incomingFlat && incomingFlat !== existing.flatId)
    ) {
      throw new Error(
        'Cannot change property or flat directly on an active assignment. End tenancy and create a new assignment instead.'
      );
    }

    const merged = validateAssignmentTerms({
      joiningDate: updates.joiningDate ?? updates.joining_date ?? existing.joiningDate,
      monthlyRent: updates.monthlyRent ?? updates.monthly_rent ?? existing.monthlyRent,
      securityDeposit:
        updates.securityDeposit ?? updates.security_deposit ?? existing.securityDeposit,
    });

    await runStatement(
      `UPDATE ${TABLE_NAMES.TENANT_ASSIGNMENTS}
       SET joining_date = ?,
           monthly_rent = ?,
           security_deposit = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        merged.joining_date,
        merged.monthly_rent,
        merged.security_deposit,
        nowIso,
        id,
      ],
      txn
    );
  };

  if (dbOverride) {
    await runWork(dbOverride);
    return getAssignmentById(id, dbOverride);
  }

  await runTransaction(runWork);
  return getAssignmentById(id);
}

/**
 * Transactionally ends an active tenant assignment, records the move-out end_date,
 * marks the assignment completed, and marks the flat vacant only if no other active
 * assignment holds that flat. Preserves tenant, assignment, and financial history.
 */
export async function endTenantAssignment(
  assignmentId,
  { endDate } = {},
  dbOverride = null
) {
  const id = assertValidId(assignmentId, 'assignment ID');
  const nowIso = new Date().toISOString();

  const runWork = async (txn) => {
    const existing = await getAssignmentById(id, txn);
    if (!existing) {
      throw new Error('Tenant assignment record not found.');
    }
    if (existing.rawStatus !== 'active') {
      throw new Error('This tenant assignment has already ended.');
    }

    let resolvedEndDate = endDate ? String(endDate).trim() : getTodayISODate();
    if (!endDate && resolvedEndDate < existing.joiningDate) {
      resolvedEndDate = existing.joiningDate;
    }

    if (!isValidISODate(resolvedEndDate)) {
      throw new Error('Enter a valid move-out end date in YYYY-MM-DD format.');
    }
    if (resolvedEndDate < existing.joiningDate) {
      throw new Error(
        `End date (${resolvedEndDate}) cannot be earlier than joining date (${existing.joiningDate}).`
      );
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.TENANT_ASSIGNMENTS}
       SET status = 'completed',
           end_date = ?,
           updated_at = ?
       WHERE id = ?;`,
      [resolvedEndDate, nowIso, id],
      txn
    );

    const remainingActiveForFlat = await queryFirst(
      `SELECT COUNT(*) AS count FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS}
       WHERE flat_id = ? AND LOWER(status) = 'active';`,
      [existing.flatId],
      txn
    );

    if ((Number(remainingActiveForFlat?.count) || 0) === 0) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.FLATS} SET status = 'vacant', updated_at = ? WHERE id = ?;`,
        [nowIso, existing.flatId],
        txn
      );
    }
  };

  if (dbOverride) {
    await runWork(dbOverride);
    return getAssignmentById(id, dbOverride);
  }

  await runTransaction(runWork);
  return getAssignmentById(id);
}

/**
 * Computes tenant assignment metrics globally or for a specific property from SQLite.
 */
export async function getPropertyTenantStatistics(propertyId = null) {
  const params = [];
  let whereSql = "WHERE LOWER(ta.status) = 'active'";

  if (propertyId && String(propertyId).trim()) {
    whereSql += ' AND ta.property_id = ?';
    params.push(String(propertyId).trim());
  }

  const row = await queryFirst(
    `SELECT
       COUNT(*) AS active_assignments_count,
       COUNT(DISTINCT ta.tenant_id) AS unique_active_tenants,
       COUNT(DISTINCT ta.flat_id) AS occupied_flats_count,
       COALESCE(SUM(COALESCE(ta.monthly_rent, 0)), 0) AS total_assigned_monthly_rent,
       COALESCE(SUM(COALESCE(ta.security_deposit, 0)), 0) AS total_held_deposits
     FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
     ${whereSql};`,
    params
  );

  return {
    activeAssignmentsCount: Number(row?.active_assignments_count) || 0,
    uniqueActiveTenants: Number(row?.unique_active_tenants) || 0,
    occupiedFlatsCount: Number(row?.occupied_flats_count) || 0,
    totalAssignedMonthlyRent: Number(row?.total_assigned_monthly_rent) || 0,
    totalHeldDeposits: Number(row?.total_held_deposits) || 0,
  };
}
