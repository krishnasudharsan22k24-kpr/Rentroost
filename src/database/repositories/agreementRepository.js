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
import { createDeposit } from './depositRepository';

const EXPIRING_SOON_WINDOW_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const AGREEMENT_SELECT = `
  SELECT
    a.*,
    t.full_name AS tenant_name,
    t.phone AS tenant_phone,
    t.status AS tenant_status,
    p.property_name AS property_name,
    f.flat_number AS flat_number,
    f.floor_number AS floor_number,
    ta.joining_date AS assignment_joining_date,
    ta.status AS assignment_status,
    d.id AS deposit_id,
    d.original_amount AS deposit_original_amount,
    COALESCE((
      SELECT SUM(CASE WHEN LOWER(dt.transaction_type) = 'refund' THEN dt.amount ELSE 0 END)
      FROM ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt
      WHERE dt.deposit_id = d.id
    ), 0) AS deposit_refunded_amount
  FROM ${TABLE_NAMES.AGREEMENTS} a
  INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = a.tenant_id
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = a.property_id
  INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
  LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta ON ta.id = a.tenant_assignment_id
  LEFT JOIN ${TABLE_NAMES.DEPOSITS} d ON d.agreement_id = a.id
`;

function assertValidId(id, label = 'ID') {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new Error(`A valid ${label} is required.`);
  }
  return id.trim();
}

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function getTodayISODate() {
  return new Date().toISOString().slice(0, 10);
}

function parseUTCDateMs(dateString = '') {
  const parts = String(dateString || '').trim().split('-');
  if (parts.length !== 3) return NaN;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  return Date.UTC(year, month - 1, day);
}

/**
 * Derives agreement status using real calendar dates (30-day Expiring Soon window)
 * while respecting manual termination above date rules.
 */
export function computeAgreementStatus(
  { status = 'active', endDate = '' } = {},
  referenceDateStr = getTodayISODate()
) {
  const rawLower = String(status || 'active').trim().toLowerCase();
  if (rawLower === 'terminated') {
    return { status: 'Terminated', daysRemaining: null };
  }

  const endStr = String(endDate || '').trim();
  const refStr = String(referenceDateStr || getTodayISODate()).trim();
  if (!isValidISODate(endStr) || !isValidISODate(refStr)) {
    return {
      status: rawLower === 'expired' ? 'Expired' : 'Active',
      daysRemaining: null,
    };
  }

  const diffDays = Math.round(
    (parseUTCDateMs(endStr) - parseUTCDateMs(refStr)) / MS_PER_DAY
  );

  if (diffDays < 0) {
    return { status: 'Expired', daysRemaining: diffDays };
  }
  if (diffDays <= EXPIRING_SOON_WINDOW_DAYS) {
    return { status: 'Expiring Soon', daysRemaining: diffDays };
  }
  return { status: 'Active', daysRemaining: diffDays };
}

/**
 * Generates the next unique sequential agreement number (e.g. RR-2026-001).
 */
export async function generateNextAgreementNumber(
  dbOverride = null,
  referenceDate = new Date()
) {
  const year =
    referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
      ? referenceDate.getFullYear()
      : new Date().getFullYear();
  const prefix = `RR-${year}-`;

  const rows = await executeQuery(
    `SELECT agreement_number FROM ${TABLE_NAMES.AGREEMENTS}
     WHERE agreement_number LIKE ?;`,
    [`${prefix}%`],
    dbOverride
  );

  let maxSeq = 0;
  for (const row of rows) {
    const val = String(row?.agreement_number || '');
    const suffix = val.slice(prefix.length);
    const num = parseInt(suffix, 10);
    if (Number.isFinite(num) && num > maxSeq) {
      maxSeq = num;
    }
  }

  let candidateSeq = maxSeq + 1;
  while (candidateSeq < maxSeq + 1000) {
    const candidate = `${prefix}${String(candidateSeq).padStart(3, '0')}`;
    const existing = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.AGREEMENTS}
       WHERE LOWER(TRIM(agreement_number)) = LOWER(?)
       LIMIT 1;`,
      [candidate],
      dbOverride
    );
    if (!existing) {
      return candidate;
    }
    candidateSeq += 1;
  }

  return `${prefix}${Date.now().toString().slice(-4)}`;
}

/**
 * Maps a joined SQLite agreement row into UI-friendly agreement model with live date status.
 */
export function mapAgreementRow(row, referenceDateStr = getTodayISODate()) {
  if (!row) return null;

  const computed = computeAgreementStatus(
    { status: row.status, endDate: row.end_date },
    referenceDateStr
  );

  const originalDeposit =
    row.deposit_id && row.deposit_original_amount !== null
      ? Math.max(0, Number(row.deposit_original_amount) || 0)
      : Math.max(0, Number(row.security_deposit) || 0);
  const refundedDeposit = row.deposit_id
    ? Math.max(0, Number(row.deposit_refunded_amount) || 0)
    : 0;
  const remainingDeposit = Math.max(0, originalDeposit - refundedDeposit);

  const documentUri = row.document_uri || '';
  const documentName =
    row.document_name ||
    (documentUri ? documentUri.split('/').pop() || 'Agreement.pdf' : '');

  return {
    id: row.id,
    agreementNumber: row.agreement_number || '',
    tenantId: row.tenant_id,
    tenantAssignmentId: row.tenant_assignment_id || '',
    tenantName: row.tenant_name || '',
    tenantPhone: row.tenant_phone || '',
    propertyId: row.property_id,
    propertyName: row.property_name || '',
    flatId: row.flat_id,
    flatNumber: row.flat_number || '',
    floorNumber: Number(row.floor_number) || 0,
    startDate: row.start_date || '',
    endDate: row.end_date || '',
    renewalDate: row.renewal_date || '',
    monthlyRent: Number(row.monthly_rent) || 0,
    securityDeposit: Number(row.security_deposit) || 0,
    documentUri,
    documentName,
    documentSize: row.document_size !== null && row.document_size !== undefined
      ? Number(row.document_size)
      : null,
    document: documentUri
      ? {
          uri: documentUri,
          name: documentName,
          size:
            row.document_size !== null && row.document_size !== undefined
              ? Number(row.document_size)
              : null,
        }
      : null,
    status: computed.status,
    rawStatus: String(row.status || 'active').toLowerCase(),
    daysRemaining: computed.daysRemaining,
    depositId: row.deposit_id || '',
    depositRecorded: Boolean(row.deposit_id),
    depositOriginalAmount: originalDeposit,
    depositRefundedAmount: refundedDeposit,
    depositRemainingBalance: remainingDeposit,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function validateAgreementCoreFields({
  startDate,
  endDate,
  renewalDate,
  monthlyRent,
  securityDeposit,
}) {
  const start = String(startDate || '').trim();
  const end = String(endDate || '').trim();
  const renewal = String(renewalDate || '').trim();

  if (!start || !isValidISODate(start)) {
    throw new Error('Enter a valid start date in YYYY-MM-DD format.');
  }
  if (!end || !isValidISODate(end)) {
    throw new Error('Enter a valid end date in YYYY-MM-DD format.');
  }
  if (end <= start) {
    throw new Error('Agreement end date must be after start date.');
  }
  if (renewal && !isValidISODate(renewal)) {
    throw new Error('Enter a valid renewal date in YYYY-MM-DD format.');
  }

  const rent = Number(monthlyRent);
  if (!Number.isFinite(rent) || rent <= 0) {
    throw new Error('Monthly rent must be greater than ₹0.');
  }

  const deposit =
    securityDeposit === undefined || securityDeposit === ''
      ? 0
      : Number(securityDeposit);
  if (!Number.isFinite(deposit) || deposit < 0) {
    throw new Error('Security deposit must be ₹0 or greater.');
  }

  return {
    start_date: start,
    end_date: end,
    renewal_date: renewal || null,
    monthly_rent: rent,
    security_deposit: deposit,
  };
}

async function resolveValidatedAssignment(
  txn,
  { tenantId, tenantAssignmentId, propertyId, flatId }
) {
  const [tenant, assignment] = await Promise.all([
    queryFirst(
      `SELECT id, full_name, status FROM ${TABLE_NAMES.TENANTS} WHERE id = ? LIMIT 1;`,
      [tenantId],
      txn
    ),
    tenantAssignmentId
      ? queryFirst(
          `SELECT * FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} WHERE id = ? LIMIT 1;`,
          [tenantAssignmentId],
          txn
        )
      : queryFirst(
          `SELECT * FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS}
           WHERE tenant_id = ? AND LOWER(status) = 'active'
           LIMIT 1;`,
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
      `Cannot create an agreement for "${tenant.full_name}" because the tenant is ${tenantStatusLower}.`
    );
  }
  if (!assignment || String(assignment.status || '').toLowerCase() !== 'active') {
    throw new Error(
      `"${tenant.full_name}" must have an active flat assignment before creating a rental agreement.`
    );
  }

  const resolvedPropertyId = propertyId || assignment.property_id;
  const resolvedFlatId = flatId || assignment.flat_id;

  const [property, flat] = await Promise.all([
    queryFirst(
      `SELECT id, property_name FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
      [resolvedPropertyId],
      txn
    ),
    queryFirst(
      `SELECT id, property_id, flat_number FROM ${TABLE_NAMES.FLATS} WHERE id = ? LIMIT 1;`,
      [resolvedFlatId],
      txn
    ),
  ]);

  if (!property) {
    throw new Error('Selected property does not exist.');
  }
  if (!flat) {
    throw new Error('Selected flat does not exist.');
  }
  if (flat.property_id !== resolvedPropertyId) {
    throw new Error(
      `Flat "${flat.flat_number}" does not belong to "${property.property_name}".`
    );
  }
  if (
    assignment.tenant_id !== tenantId ||
    assignment.property_id !== resolvedPropertyId ||
    assignment.flat_id !== resolvedFlatId
  ) {
    throw new Error(
      'Selected tenant assignment does not match the chosen tenant, property, and flat.'
    );
  }

  return { assignment, resolvedPropertyId, resolvedFlatId };
}

async function assertNoOverlappingAgreement(
  txn,
  { flatId, tenantId, startDate, endDate, excludeAgreementId = '' }
) {
  const params = [flatId, tenantId, startDate, endDate];
  let excludeSql = '';
  if (excludeAgreementId) {
    excludeSql = 'AND id != ?';
    params.push(excludeAgreementId);
  }

  const conflict = await queryFirst(
    `SELECT id, agreement_number, start_date, end_date, status
     FROM ${TABLE_NAMES.AGREEMENTS}
     WHERE (flat_id = ? OR tenant_id = ?)
       AND LOWER(status) != 'terminated'
       AND NOT (date(end_date) < date(?) OR date(start_date) > date(?))
       ${excludeSql}
     LIMIT 1;`,
    params,
    txn
  );

  if (conflict) {
    throw new Error(
      `Agreement dates (${startDate} to ${endDate}) overlap with existing agreement "${conflict.agreement_number}" (${conflict.start_date} to ${conflict.end_date}).`
    );
  }
}

/**
 * Validates and persists a new rental agreement linked strictly to an active tenant assignment.
 */
export async function createAgreement(input = {}) {
  const tenantId = assertValidId(input.tenantId ?? input.tenant_id, 'tenant ID');
  const tenantAssignmentId = String(
    input.tenantAssignmentId ?? input.tenant_assignment_id ?? ''
  ).trim();
  const propertyId = String(input.propertyId ?? input.property_id ?? '').trim();
  const flatId = String(input.flatId ?? input.flat_id ?? '').trim();

  const terms = validateAgreementCoreFields({
    startDate: input.startDate ?? input.start_date,
    endDate: input.endDate ?? input.end_date,
    renewalDate: input.renewalDate ?? input.renewal_date,
    monthlyRent: input.monthlyRent ?? input.monthly_rent,
    securityDeposit: input.securityDeposit ?? input.security_deposit,
  });

  const documentUri = String(
    input.documentUri ?? input.document_uri ?? input.document?.uri ?? ''
  ).trim();
  const documentName = String(
    input.documentName ?? input.document_name ?? input.document?.name ?? ''
  ).trim();
  const rawDocSize =
    input.documentSize ?? input.document_size ?? input.document?.size ?? null;
  const documentSize =
    rawDocSize !== null && rawDocSize !== undefined && Number.isFinite(Number(rawDocSize))
      ? Number(rawDocSize)
      : null;

  const agreementId = generateId('agr');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const { assignment, resolvedPropertyId, resolvedFlatId } =
      await resolveValidatedAssignment(txn, {
        tenantId,
        tenantAssignmentId,
        propertyId,
        flatId,
      });

    let agreementNumber = String(
      input.agreementNumber ?? input.agreement_number ?? ''
    ).trim();
    if (!agreementNumber) {
      agreementNumber = await generateNextAgreementNumber(txn);
    }

    const dupNo = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.AGREEMENTS}
       WHERE LOWER(TRIM(agreement_number)) = LOWER(TRIM(?))
       LIMIT 1;`,
      [agreementNumber],
      txn
    );
    if (dupNo) {
      throw new Error(`Agreement number "${agreementNumber}" already exists.`);
    }

    await assertNoOverlappingAgreement(txn, {
      flatId: resolvedFlatId,
      tenantId,
      startDate: terms.start_date,
      endDate: terms.end_date,
    });

    await insertRecord(
      TABLE_NAMES.AGREEMENTS,
      {
        id: agreementId,
        agreement_number: agreementNumber,
        tenant_id: tenantId,
        tenant_assignment_id: assignment.id,
        property_id: resolvedPropertyId,
        flat_id: resolvedFlatId,
        ...terms,
        document_uri: documentUri || null,
        document_name: documentName || null,
        document_size: documentSize,
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );

    if (input.autoCreateDeposit) {
      await createDeposit(
        {
          agreementId,
          originalAmount: terms.security_deposit,
          receivedDate: terms.start_date,
          description: `Security deposit recorded with agreement ${agreementNumber}`,
        },
        txn
      );
    }
  });

  return getAgreementById(agreementId);
}

/**
 * Retrieves all rental agreements with date-driven computed status and optional status filter.
 */
export async function getAllAgreements(
  { status = 'All', referenceDate } = {}
) {
  const rows = await executeQuery(
    `${AGREEMENT_SELECT}
     ORDER BY datetime(a.created_at) DESC, date(a.start_date) DESC;`
  );

  const mapped = rows.map((row) => mapAgreementRow(row, referenceDate));
  const filterLower = String(status || 'All').trim().toLowerCase();
  if (!filterLower || filterLower === 'all') {
    return mapped;
  }

  return mapped.filter((item) => item.status.toLowerCase() === filterLower);
}

/**
 * Retrieves a single rental agreement by ID with tenant, unit, deposit, and PDF metadata.
 */
export async function getAgreementById(
  agreementId,
  dbOverride = null,
  referenceDate
) {
  if (!agreementId || typeof agreementId !== 'string' || !agreementId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${AGREEMENT_SELECT}
     WHERE a.id = ?
     LIMIT 1;`,
    [agreementId.trim()],
    dbOverride
  );
  return mapAgreementRow(row, referenceDate);
}

/**
 * Retrieves all agreements linked to a specific tenant ID.
 */
export async function getAgreementsByTenantId(tenantId, referenceDate) {
  const id = assertValidId(tenantId, 'tenant ID');
  const rows = await executeQuery(
    `${AGREEMENT_SELECT}
     WHERE a.tenant_id = ?
     ORDER BY date(a.start_date) DESC, datetime(a.created_at) DESC;`,
    [id]
  );
  return rows.map((row) => mapAgreementRow(row, referenceDate));
}

/**
 * Retrieves all agreements linked to a specific property ID.
 */
export async function getAgreementsByPropertyId(propertyId, referenceDate) {
  const id = assertValidId(propertyId, 'property ID');
  const rows = await executeQuery(
    `${AGREEMENT_SELECT}
     WHERE a.property_id = ?
     ORDER BY date(a.start_date) DESC, datetime(a.created_at) DESC;`,
    [id]
  );
  return rows.map((row) => mapAgreementRow(row, referenceDate));
}

/**
 * Searches agreements by agreement number, tenant name, phone, property name, or flat number,
 * and filters by computed date-driven status.
 */
export async function searchAgreements(queryOrOptions = '') {
  let queryText = '';
  let status = 'All';
  let referenceDate;

  if (typeof queryOrOptions === 'object' && queryOrOptions !== null) {
    queryText = queryOrOptions.query || '';
    status = queryOrOptions.status || 'All';
    referenceDate = queryOrOptions.referenceDate;
  } else {
    queryText = String(queryOrOptions || '');
  }

  const trimmed = String(queryText || '').trim();
  const params = [];
  let whereSql = '';

  if (trimmed) {
    const pattern = `%${escapeLikePattern(trimmed)}%`;
    whereSql = `WHERE (
      COALESCE(a.agreement_number, '') LIKE ? ESCAPE '\\'
      OR t.full_name LIKE ? ESCAPE '\\'
      OR t.phone LIKE ? ESCAPE '\\'
      OR p.property_name LIKE ? ESCAPE '\\'
      OR f.flat_number LIKE ? ESCAPE '\\'
    )`;
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const rows = await executeQuery(
    `${AGREEMENT_SELECT}
     ${whereSql}
     ORDER BY datetime(a.created_at) DESC, date(a.start_date) DESC;`,
    params
  );

  const mapped = rows.map((row) => mapAgreementRow(row, referenceDate));
  const filterLower = String(status || 'All').trim().toLowerCase();
  if (!filterLower || filterLower === 'all') {
    return mapped;
  }

  return mapped.filter((item) => item.status.toLowerCase() === filterLower);
}

/**
 * Updates permitted fields of an active or expiring-soon rental agreement.
 * Prevents silently overwriting expired or terminated historical agreements.
 */
export async function updateAgreement(agreementId, updates = {}) {
  const id = assertValidId(agreementId, 'agreement ID');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await getAgreementById(id, txn);
    if (!existing) {
      throw new Error('Rental agreement record not found.');
    }

    if (existing.status === 'Terminated') {
      throw new Error(
        'Terminated rental agreements are preserved in history and cannot be edited.'
      );
    }
    if (existing.status === 'Expired') {
      throw new Error(
        'Expired agreements cannot be overwritten. Use Renew Agreement to issue a new lease term.'
      );
    }

    const incomingProp = updates.propertyId ?? updates.property_id;
    const incomingFlat = updates.flatId ?? updates.flat_id;
    const incomingTenant = updates.tenantId ?? updates.tenant_id;
    if (
      (incomingProp && incomingProp !== existing.propertyId) ||
      (incomingFlat && incomingFlat !== existing.flatId) ||
      (incomingTenant && incomingTenant !== existing.tenantId)
    ) {
      throw new Error(
        'Tenant, property, and flat links cannot be reassigned directly on an existing agreement.'
      );
    }

    const nextNumber = String(
      updates.agreementNumber ?? updates.agreement_number ?? existing.agreementNumber
    ).trim();
    if (!nextNumber) {
      throw new Error('Agreement number is required.');
    }

    const dupNo = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.AGREEMENTS}
       WHERE LOWER(TRIM(agreement_number)) = LOWER(TRIM(?)) AND id != ?
       LIMIT 1;`,
      [nextNumber, id],
      txn
    );
    if (dupNo) {
      throw new Error(`Agreement number "${nextNumber}" is already in use.`);
    }

    const terms = validateAgreementCoreFields({
      startDate: updates.startDate ?? updates.start_date ?? existing.startDate,
      endDate: updates.endDate ?? updates.end_date ?? existing.endDate,
      renewalDate:
        updates.renewalDate !== undefined
          ? updates.renewalDate
          : updates.renewal_date !== undefined
          ? updates.renewal_date
          : existing.renewalDate,
      monthlyRent: updates.monthlyRent ?? updates.monthly_rent ?? existing.monthlyRent,
      securityDeposit:
        updates.securityDeposit !== undefined
          ? updates.securityDeposit
          : updates.security_deposit !== undefined
          ? updates.security_deposit
          : existing.securityDeposit,
    });

    await assertNoOverlappingAgreement(txn, {
      flatId: existing.flatId,
      tenantId: existing.tenantId,
      startDate: terms.start_date,
      endDate: terms.end_date,
      excludeAgreementId: id,
    });

    const docUri =
      updates.documentUri !== undefined
        ? String(updates.documentUri || '').trim()
        : updates.document_uri !== undefined
        ? String(updates.document_uri || '').trim()
        : updates.document?.uri !== undefined
        ? String(updates.document.uri || '').trim()
        : existing.documentUri;

    const docName =
      updates.documentName !== undefined
        ? String(updates.documentName || '').trim()
        : updates.document_name !== undefined
        ? String(updates.document_name || '').trim()
        : updates.document?.name !== undefined
        ? String(updates.document.name || '').trim()
        : existing.documentName;

    const rawDocSize =
      updates.documentSize !== undefined
        ? updates.documentSize
        : updates.document_size !== undefined
        ? updates.document_size
        : updates.document?.size !== undefined
        ? updates.document.size
        : existing.documentSize;
    const docSize =
      rawDocSize !== null && rawDocSize !== undefined && Number.isFinite(Number(rawDocSize))
        ? Number(rawDocSize)
        : null;

    await runStatement(
      `UPDATE ${TABLE_NAMES.AGREEMENTS}
       SET agreement_number = ?,
           start_date = ?,
           end_date = ?,
           renewal_date = ?,
           monthly_rent = ?,
           security_deposit = ?,
           document_uri = ?,
           document_name = ?,
           document_size = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        nextNumber,
        terms.start_date,
        terms.end_date,
        terms.renewal_date,
        terms.monthly_rent,
        terms.security_deposit,
        docUri || null,
        docName || null,
        docSize,
        nowIso,
        id,
      ],
      txn
    );
  });

  return getAgreementById(id);
}

/**
 * Manually terminates an agreement while preserving all historical agreement, tenant, and deposit data.
 */
export async function terminateAgreement(agreementId) {
  const id = assertValidId(agreementId, 'agreement ID');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await getAgreementById(id, txn);
    if (!existing) {
      throw new Error('Rental agreement record not found.');
    }
    if (existing.status === 'Terminated') {
      throw new Error('This rental agreement is already terminated.');
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.AGREEMENTS}
       SET status = 'terminated',
           updated_at = ?
       WHERE id = ?;`,
      [nowIso, id],
      txn
    );

    if (existing.flatId) {
      const [otherActiveAsgn, otherActiveAgr] = await Promise.all([
        queryFirst(
          `SELECT id FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS}
           WHERE flat_id = ? AND LOWER(status) = 'active' LIMIT 1;`,
          [existing.flatId],
          txn
        ),
        queryFirst(
          `SELECT id FROM ${TABLE_NAMES.AGREEMENTS}
           WHERE flat_id = ? AND id != ?
             AND LOWER(COALESCE(status, 'active')) IN ('active', 'expiring soon', 'expiring_soon')
             AND date(end_date) >= date('now', 'localtime')
           LIMIT 1;`,
          [existing.flatId, id],
          txn
        ),
      ]);
      if (!otherActiveAsgn && !otherActiveAgr) {
        await runStatement(
          `UPDATE ${TABLE_NAMES.FLATS}
           SET status = 'vacant', updated_at = ?
           WHERE id = ? AND LOWER(COALESCE(status, 'vacant')) IN ('occupied', 'reserved');`,
          [nowIso, existing.flatId],
          txn
        );
      }
    }
  });

  return getAgreementById(id);
}

/**
 * Renews an agreement by creating a new agreement record with updated dates and rent,
 * linking it to the tenant's active assignment, preventing overlapping active agreements,
 * and preserving the previous agreement intact in history.
 */
export async function renewAgreement(previousAgreementId, renewalInput = {}) {
  const prevId = assertValidId(previousAgreementId, 'previous agreement ID');
  const newAgreementId = generateId('agr');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const prev = await getAgreementById(prevId, txn);
    if (!prev) {
      throw new Error('Original rental agreement not found.');
    }

    const { assignment } = await resolveValidatedAssignment(txn, {
      tenantId: prev.tenantId,
      tenantAssignmentId: prev.tenantAssignmentId || undefined,
      propertyId: prev.propertyId,
      flatId: prev.flatId,
    });

    const terms = validateAgreementCoreFields({
      startDate: renewalInput.startDate ?? renewalInput.start_date,
      endDate: renewalInput.endDate ?? renewalInput.end_date,
      renewalDate: renewalInput.renewalDate ?? renewalInput.renewal_date,
      monthlyRent:
        renewalInput.monthlyRent ?? renewalInput.monthly_rent ?? prev.monthlyRent,
      securityDeposit:
        renewalInput.securityDeposit ??
        renewalInput.security_deposit ??
        prev.securityDeposit,
    });

    let newNumber = String(
      renewalInput.agreementNumber ?? renewalInput.agreement_number ?? ''
    ).trim();
    if (!newNumber) {
      newNumber = await generateNextAgreementNumber(txn);
    }

    const dupNo = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.AGREEMENTS}
       WHERE LOWER(TRIM(agreement_number)) = LOWER(TRIM(?))
       LIMIT 1;`,
      [newNumber],
      txn
    );
    if (dupNo) {
      throw new Error(`Agreement number "${newNumber}" already exists.`);
    }

    // Check against all OTHER agreements so conflicting external agreements are blocked
    await assertNoOverlappingAgreement(txn, {
      flatId: prev.flatId,
      tenantId: prev.tenantId,
      startDate: terms.start_date,
      endDate: terms.end_date,
      excludeAgreementId: prevId,
    });

    // Preserve previous agreement's historical dates & rent verbatim; update status cleanly
    const prevNeedsTermination =
      prev.status !== 'Expired' &&
      prev.status !== 'Terminated' &&
      terms.start_date <= prev.endDate;
    const nextPrevRawStatus = prevNeedsTermination
      ? 'terminated'
      : prev.status === 'Expired'
      ? 'expired'
      : prev.rawStatus;

    await runStatement(
      `UPDATE ${TABLE_NAMES.AGREEMENTS}
       SET status = ?,
           renewal_date = COALESCE(renewal_date, ?),
           updated_at = ?
       WHERE id = ?;`,
      [nextPrevRawStatus, terms.start_date, nowIso, prevId],
      txn
    );

    const docUri = String(
      renewalInput.documentUri ??
        renewalInput.document_uri ??
        renewalInput.document?.uri ??
        ''
    ).trim();
    const docName = String(
      renewalInput.documentName ??
        renewalInput.document_name ??
        renewalInput.document?.name ??
        ''
    ).trim();
    const rawDocSize =
      renewalInput.documentSize ??
      renewalInput.document_size ??
      renewalInput.document?.size ??
      null;
    const docSize =
      rawDocSize !== null && rawDocSize !== undefined && Number.isFinite(Number(rawDocSize))
        ? Number(rawDocSize)
        : null;

    await insertRecord(
      TABLE_NAMES.AGREEMENTS,
      {
        id: newAgreementId,
        agreement_number: newNumber,
        tenant_id: prev.tenantId,
        tenant_assignment_id: assignment.id,
        property_id: prev.propertyId,
        flat_id: prev.flatId,
        ...terms,
        document_uri: docUri || null,
        document_name: docName || null,
        document_size: docSize,
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );

    if (terms.monthly_rent !== assignment.monthly_rent) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.TENANT_ASSIGNMENTS}
         SET monthly_rent = ?,
             updated_at = ?
         WHERE id = ?;`,
        [terms.monthly_rent, nowIso, assignment.id],
        txn
      );
    }
  });

  return getAgreementById(newAgreementId);
}

/**
 * Computes agreement counts by real date-calculated status from SQLite.
 */
export async function getAgreementStatistics(referenceDate) {
  const all = await getAllAgreements({ referenceDate });

  return all.reduce(
    (acc, item) => {
      acc.totalAgreements += 1;
      if (item.status === 'Active') {
        acc.activeAgreements += 1;
        acc.activeContractRent += item.monthlyRent;
      } else if (item.status === 'Expiring Soon') {
        acc.expiringSoonAgreements += 1;
        acc.activeContractRent += item.monthlyRent;
      } else if (item.status === 'Expired') {
        acc.expiredAgreements += 1;
      } else if (item.status === 'Terminated') {
        acc.terminatedAgreements += 1;
      }
      return acc;
    },
    {
      totalAgreements: 0,
      activeAgreements: 0,
      expiringSoonAgreements: 0,
      expiredAgreements: 0,
      terminatedAgreements: 0,
      activeContractRent: 0,
    }
  );
}
