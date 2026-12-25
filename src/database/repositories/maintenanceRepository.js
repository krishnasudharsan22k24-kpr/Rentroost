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
  formatMaintenanceStatusLabel,
  isValidISODate,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PHOTO_TYPES,
  normalizeMaintenancePriority,
  normalizeMaintenanceStatus,
  PAYMENT_METHODS,
  validateMaintenanceExpenseForm,
  validateMaintenanceForm,
} from '../../utils/validators';
import { formatLocalDateISO } from '../../utils/rentStatus';
import {
  deleteStoredPhoto,
  getPhotoAvailability,
} from '../../utils/maintenancePhotoStorage';

function roundCurrency(value = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function assertValidId(id, label = 'ID') {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new Error(`A valid ${label} is required.`);
  }
  return id.trim();
}

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

const REQUEST_SELECT = `
  SELECT
    m.*,
    p.property_name,
    f.flat_number,
    f.floor_number,
    t.full_name AS tenant_name,
    t.phone AS tenant_phone,
    sp.name AS technician_name,
    sp.phone AS technician_phone,
    sp.service_category AS technician_category,
    COALESCE((
      SELECT SUM(me.amount)
      FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
      WHERE me.maintenance_request_id = m.id
    ), 0) AS expense_sum,
    (
      SELECT COUNT(*)
      FROM ${TABLE_NAMES.MAINTENANCE_ATTACHMENTS} ma
      WHERE ma.maintenance_request_id = m.id
    ) AS attachment_count
  FROM ${TABLE_NAMES.MAINTENANCE} m
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = m.property_id
  LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = m.flat_id
  LEFT JOIN ${TABLE_NAMES.TENANTS} t ON t.id = m.tenant_id
  LEFT JOIN ${TABLE_NAMES.SERVICE_PROVIDERS} sp ON sp.id = m.assigned_technician_id
`;

/**
 * Maps a maintenance SQLite row into normalized domain model.
 */
export function mapMaintenanceRow(row) {
  if (!row) return null;

  const statusCode = normalizeMaintenanceStatus(row.status);
  const statusLabel = formatMaintenanceStatusLabel(statusCode);
  const priority = normalizeMaintenancePriority(row.priority);
  const expenseSum = roundCurrency(row.expense_sum);
  const storedActual = roundCurrency(row.actual_cost);
  const actualCost = expenseSum > 0 ? expenseSum : storedActual;

  return {
    id: row.id,
    title: row.title || '',
    description: row.description || '',
    propertyId: row.property_id || '',
    propertyName: row.property_name || '',
    flatId: row.flat_id || '',
    flatNumber: row.flat_number || '',
    floorNumber: row.floor_number ?? null,
    tenantId: row.tenant_id || '',
    tenantName: row.tenant_name || '',
    tenantPhone: row.tenant_phone || '',
    category: row.category || 'General Maintenance',
    priority,
    status: statusCode,
    statusLabel,
    requestDate: row.request_date || '',
    expectedCompletionDate: row.expected_completion_date || '',
    completionDate: row.completion_date || '',
    assignedTechnicianId: row.assigned_technician_id || '',
    technicianName: row.technician_name || '',
    technicianPhone: row.technician_phone || '',
    technicianCategory: row.technician_category || '',
    assignedPerson: row.technician_name || row.assigned_person || '',
    estimatedCost: roundCurrency(row.estimated_cost),
    actualCost,
    completionNotes: row.completion_notes || '',
    notes: row.notes || '',
    attachmentCount: Number(row.attachment_count ?? 0) || 0,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Maps a maintenance_expenses SQLite row into UI model.
 */
export function mapMaintenanceExpenseRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    maintenanceRequestId: row.maintenance_request_id || '',
    requestTitle: row.request_title || '',
    propertyId: row.property_id || '',
    propertyName: row.property_name || '',
    flatId: row.flat_id || '',
    flatNumber: row.flat_number || '',
    amount: roundCurrency(row.amount),
    estimatedCost: roundCurrency(row.estimated_cost),
    description: row.description || '',
    paymentDate: row.payment_date || '',
    paymentMethod: row.payment_method || 'Cash',
    vendorName: row.vendor_name || '',
    notes: row.notes || '',
    createdAt: row.created_at || '',
  };
}

/**
 * Maps a maintenance_attachments SQLite row with local file availability check.
 */
export function mapMaintenanceAttachmentRow(row) {
  if (!row) return null;
  const availability = getPhotoAvailability(row.file_uri);
  return {
    id: row.id,
    maintenanceRequestId: row.maintenance_request_id || '',
    photoType: String(row.photo_type || 'reference').toLowerCase(),
    fileUri: row.file_uri || '',
    fileName: row.file_name || '',
    mimeType: row.mime_type || 'image/jpeg',
    fileSize: availability.size || Number(row.file_size) || 0,
    fileExists: availability.exists,
    caption: row.caption || '',
    createdAt: row.created_at || '',
  };
}

/**
 * Creates a maintenance request linked to validated SQLite property, flat, optional tenant,
 * category, priority, technician, and estimated cost.
 */
export async function createMaintenanceRequest(input = {}) {
  const title = String(input.title || '').trim();
  const description = String(input.description || '').trim();
  const propertyId = assertValidId(input.propertyId, 'property ID');
  const flatId = input.flatId ? String(input.flatId).trim() : '';
  const tenantId = input.tenantId ? String(input.tenantId).trim() : '';
  const category = String(input.category || 'General Maintenance').trim();
  const priority = normalizeMaintenancePriority(input.priority || 'MEDIUM');
  const requestDate =
    String(input.requestDate || '').trim() || formatLocalDateISO(new Date());
  const expectedCompletionDate = String(
    input.expectedCompletionDate || ''
  ).trim();
  const assignedTechnicianId = input.assignedTechnicianId
    ? String(input.assignedTechnicianId).trim()
    : '';
  const estimatedCostRaw =
    input.estimatedCost === undefined || input.estimatedCost === null || input.estimatedCost === ''
      ? 0
      : Number(input.estimatedCost);
  const notes = String(input.notes || '').trim();

  const validation = validateMaintenanceForm({
    title,
    propertyId,
    flatId,
    allowBuildingLevel: !flatId,
    category,
    priority,
    description,
    requestDate,
    expectedCompletionDate,
    estimatedCost: estimatedCostRaw,
  });
  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors).find(Boolean);
    const err = new Error(firstMsg || 'Invalid maintenance request details.');
    err.validationErrors = validation.errors;
    throw err;
  }

  const requestId = generateId('mnt');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const property = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
      [propertyId],
      txn
    );
    if (!property) {
      throw new Error('Selected property does not exist in database.');
    }

    if (flatId) {
      const flat = await queryFirst(
        `SELECT id, property_id FROM ${TABLE_NAMES.FLATS} WHERE id = ? LIMIT 1;`,
        [flatId],
        txn
      );
      if (!flat) {
        throw new Error('Selected flat does not exist in database.');
      }
      if (flat.property_id !== propertyId) {
        throw new Error('Selected flat does not belong to the chosen property.');
      }
    }

    if (tenantId) {
      const tenant = await queryFirst(
        `SELECT id FROM ${TABLE_NAMES.TENANTS} WHERE id = ? LIMIT 1;`,
        [tenantId],
        txn
      );
      if (!tenant) {
        throw new Error('Selected tenant does not exist in database.');
      }
    }

    let resolvedAssignedPerson = String(input.assignedPerson || '').trim();
    if (assignedTechnicianId) {
      const provider = await queryFirst(
        `SELECT id, name FROM ${TABLE_NAMES.SERVICE_PROVIDERS} WHERE id = ? LIMIT 1;`,
        [assignedTechnicianId],
        txn
      );
      if (!provider) {
        throw new Error('Selected service provider does not exist.');
      }
      resolvedAssignedPerson = provider.name;
    }

    await insertRecord(
      TABLE_NAMES.MAINTENANCE,
      {
        id: requestId,
        property_id: propertyId,
        flat_id: flatId || null,
        tenant_id: tenantId || null,
        title,
        category,
        priority,
        description,
        request_date: requestDate,
        expected_completion_date: expectedCompletionDate || null,
        completion_date: null,
        assigned_technician_id: assignedTechnicianId || null,
        assigned_person: resolvedAssignedPerson || null,
        estimated_cost: roundCurrency(estimatedCostRaw),
        actual_cost: 0,
        completion_notes: '',
        notes,
        status: 'PENDING',
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );
  });

  if (Array.isArray(input.attachments) && input.attachments.length > 0) {
    for (const att of input.attachments) {
      if (att?.fileUri || att?.uri) {
        await addMaintenanceAttachment(requestId, {
          photoType: att.photoType || 'before',
          fileUri: att.fileUri || att.uri,
          fileName: att.fileName || '',
          mimeType: att.mimeType || 'image/jpeg',
          fileSize: att.fileSize || 0,
          caption: att.caption || '',
        });
      }
    }
  }

  return getMaintenanceRequestById(requestId);
}

/**
 * Retrieves maintenance requests filterable by status, priority, category, property,
 * flat, tenant, date range, and text query.
 */
export async function getMaintenanceRequests({
  status = 'All',
  priority = 'All',
  category = 'All',
  propertyId = '',
  flatId = '',
  tenantId = '',
  startDate = '',
  endDate = '',
  query = '',
} = {}) {
  const conditions = [];
  const params = [];

  const statusTrim = String(status || 'All').trim();
  if (statusTrim && statusTrim.toLowerCase() !== 'all') {
    conditions.push('UPPER(m.status) = ?');
    params.push(normalizeMaintenanceStatus(statusTrim));
  }

  const priorityTrim = String(priority || 'All').trim();
  if (priorityTrim && priorityTrim.toLowerCase() !== 'all') {
    conditions.push('UPPER(m.priority) = ?');
    params.push(normalizeMaintenancePriority(priorityTrim));
  }

  if (category && category !== 'All') {
    conditions.push('LOWER(m.category) = LOWER(?)');
    params.push(String(category).trim());
  }
  if (propertyId) {
    conditions.push('m.property_id = ?');
    params.push(String(propertyId).trim());
  }
  if (flatId) {
    conditions.push('m.flat_id = ?');
    params.push(String(flatId).trim());
  }
  if (tenantId) {
    conditions.push('m.tenant_id = ?');
    params.push(String(tenantId).trim());
  }
  if (startDate && isValidISODate(startDate)) {
    conditions.push('date(m.request_date) >= date(?)');
    params.push(startDate);
  }
  if (endDate && isValidISODate(endDate)) {
    conditions.push('date(m.request_date) <= date(?)');
    params.push(endDate);
  }

  const q = String(query || '').trim();
  if (q) {
    const pattern = `%${escapeLikePattern(q)}%`;
    conditions.push(`(
      m.title LIKE ? ESCAPE '\\'
      OR m.description LIKE ? ESCAPE '\\'
      OR m.category LIKE ? ESCAPE '\\'
      OR p.property_name LIKE ? ESCAPE '\\'
      OR COALESCE(f.flat_number, '') LIKE ? ESCAPE '\\'
      OR COALESCE(t.full_name, '') LIKE ? ESCAPE '\\'
      OR COALESCE(sp.name, m.assigned_person, '') LIKE ? ESCAPE '\\'
    )`);
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${REQUEST_SELECT}
     ${whereSql}
     ORDER BY
       CASE UPPER(m.status)
         WHEN 'PENDING' THEN 0
         WHEN 'IN_PROGRESS' THEN 1
         WHEN 'COMPLETED' THEN 2
         WHEN 'CANCELLED' THEN 3
         ELSE 4
       END,
       CASE UPPER(m.priority)
         WHEN 'URGENT' THEN 0
         WHEN 'HIGH' THEN 1
         WHEN 'MEDIUM' THEN 2
         ELSE 3
       END,
       date(m.request_date) DESC,
       datetime(m.created_at) DESC;`,
    params
  );

  return rows.map(mapMaintenanceRow);
}

/**
 * Retrieves complete maintenance request details including linked expenses and photo attachments.
 */
export async function getMaintenanceRequestById(requestId, dbOverride = null) {
  const id = assertValidId(requestId, 'maintenance request ID');
  const row = await queryFirst(
    `${REQUEST_SELECT} WHERE m.id = ? LIMIT 1;`,
    [id],
    dbOverride
  );
  if (!row) return null;

  const base = mapMaintenanceRow(row);
  if (dbOverride) {
    return base;
  }

  const [expenses, attachments] = await Promise.all([
    getMaintenanceExpenses({ maintenanceRequestId: id }),
    getMaintenanceAttachments(id),
  ]);

  return {
    ...base,
    expenses,
    attachments,
  };
}

/**
 * Edits editable maintenance request fields cleanly in SQLite.
 */
export async function updateMaintenanceRequest(requestId, updates = {}) {
  const id = assertValidId(requestId, 'maintenance request ID');
  const existing = await getMaintenanceRequestById(id);
  if (!existing) {
    throw new Error('Maintenance request not found.');
  }

  const propertyId = updates.propertyId || existing.propertyId;
  const flatId =
    updates.flatId !== undefined ? updates.flatId || '' : existing.flatId;
  const tenantId =
    updates.tenantId !== undefined ? updates.tenantId || '' : existing.tenantId;
  const title =
    updates.title !== undefined ? String(updates.title).trim() : existing.title;
  const description =
    updates.description !== undefined
      ? String(updates.description).trim()
      : existing.description;
  const category =
    updates.category !== undefined
      ? String(updates.category).trim()
      : existing.category;
  const priority =
    updates.priority !== undefined
      ? normalizeMaintenancePriority(updates.priority)
      : existing.priority;
  const requestDate =
    updates.requestDate !== undefined
      ? String(updates.requestDate).trim()
      : existing.requestDate;
  const expectedCompletionDate =
    updates.expectedCompletionDate !== undefined
      ? String(updates.expectedCompletionDate || '').trim()
      : existing.expectedCompletionDate;
  const estimatedCost =
    updates.estimatedCost !== undefined && updates.estimatedCost !== ''
      ? Number(updates.estimatedCost)
      : existing.estimatedCost;
  const notes =
    updates.notes !== undefined ? String(updates.notes || '').trim() : existing.notes;
  const assignedTechnicianId =
    updates.assignedTechnicianId !== undefined
      ? updates.assignedTechnicianId || ''
      : existing.assignedTechnicianId;

  const validation = validateMaintenanceForm({
    title,
    propertyId,
    flatId,
    allowBuildingLevel: !flatId,
    category: MAINTENANCE_CATEGORIES.includes(category) ? category : 'Other',
    priority,
    description,
    requestDate,
    expectedCompletionDate,
    estimatedCost,
  });
  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors).find(Boolean);
    const err = new Error(firstMsg || 'Invalid maintenance request updates.');
    err.validationErrors = validation.errors;
    throw err;
  }

  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const property = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
      [propertyId],
      txn
    );
    if (!property) {
      throw new Error('Selected property does not exist.');
    }

    if (flatId) {
      const flat = await queryFirst(
        `SELECT id, property_id FROM ${TABLE_NAMES.FLATS} WHERE id = ? LIMIT 1;`,
        [flatId],
        txn
      );
      if (!flat || flat.property_id !== propertyId) {
        throw new Error('Selected flat must belong to the chosen property.');
      }
    }

    if (tenantId) {
      const tenant = await queryFirst(
        `SELECT id FROM ${TABLE_NAMES.TENANTS} WHERE id = ? LIMIT 1;`,
        [tenantId],
        txn
      );
      if (!tenant) {
        throw new Error('Selected tenant does not exist.');
      }
    }

    let resolvedAssignedPerson =
      updates.assignedPerson !== undefined
        ? String(updates.assignedPerson || '').trim()
        : existing.assignedPerson;

    if (assignedTechnicianId) {
      const sp = await queryFirst(
        `SELECT id, name FROM ${TABLE_NAMES.SERVICE_PROVIDERS} WHERE id = ? LIMIT 1;`,
        [assignedTechnicianId],
        txn
      );
      if (!sp) {
        throw new Error('Selected service provider does not exist.');
      }
      resolvedAssignedPerson = sp.name;
    } else if (updates.assignedTechnicianId === '') {
      resolvedAssignedPerson = updates.assignedPerson || '';
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE}
       SET property_id = ?,
           flat_id = ?,
           tenant_id = ?,
           title = ?,
           category = ?,
           priority = ?,
           description = ?,
           request_date = ?,
           expected_completion_date = ?,
           assigned_technician_id = ?,
           assigned_person = ?,
           estimated_cost = ?,
           notes = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        propertyId,
        flatId || null,
        tenantId || null,
        title,
        category,
        priority,
        description,
        requestDate,
        expectedCompletionDate || null,
        assignedTechnicianId || null,
        resolvedAssignedPerson || null,
        roundCurrency(estimatedCost),
        notes,
        nowIso,
        id,
      ],
      txn
    );
  });

  return getMaintenanceRequestById(id);
}

/**
 * Updates priority level (LOW | MEDIUM | HIGH | URGENT) for a maintenance request.
 */
export async function updateMaintenancePriority(requestId, nextPriority) {
  const id = assertValidId(requestId, 'maintenance request ID');
  const priority = normalizeMaintenancePriority(nextPriority);
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const row = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.MAINTENANCE} WHERE id = ? LIMIT 1;`,
      [id],
      txn
    );
    if (!row) {
      throw new Error('Maintenance request not found.');
    }
    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE} SET priority = ?, updated_at = ? WHERE id = ?;`,
      [priority, nowIso, id],
      txn
    );
  });

  return getMaintenanceRequestById(id);
}

/**
 * Assigns a stored technician / service provider to an existing maintenance request.
 */
export async function assignTechnicianToRequest(
  requestId,
  { technicianId = '', assignedDate = '', assignedPerson = '' } = {}
) {
  const id = assertValidId(requestId, 'maintenance request ID');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const req = await queryFirst(
      `SELECT id, status FROM ${TABLE_NAMES.MAINTENANCE} WHERE id = ? LIMIT 1;`,
      [id],
      txn
    );
    if (!req) {
      throw new Error('Maintenance request not found.');
    }

    let resolvedName = String(assignedPerson || '').trim();
    const resolvedTechId = technicianId ? String(technicianId).trim() : null;

    if (resolvedTechId) {
      const sp = await queryFirst(
        `SELECT id, name FROM ${TABLE_NAMES.SERVICE_PROVIDERS} WHERE id = ? LIMIT 1;`,
        [resolvedTechId],
        txn
      );
      if (!sp) {
        throw new Error('Selected technician does not exist.');
      }
      resolvedName = sp.name;
      if (assignedDate && isValidISODate(assignedDate)) {
        await runStatement(
          `UPDATE ${TABLE_NAMES.SERVICE_PROVIDERS} SET assigned_date = ?, updated_at = ? WHERE id = ?;`,
          [assignedDate, nowIso, resolvedTechId],
          txn
        );
      }
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE}
       SET assigned_technician_id = ?,
           assigned_person = ?,
           updated_at = ?
       WHERE id = ?;`,
      [resolvedTechId, resolvedName || null, nowIso, id],
      txn
    );
  });

  return getMaintenanceRequestById(id);
}

/**
 * Transitions a PENDING maintenance request into IN_PROGRESS workflow stage.
 */
export async function startMaintenanceRequest(requestId) {
  const id = assertValidId(requestId, 'maintenance request ID');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const row = await queryFirst(
      `SELECT id, status FROM ${TABLE_NAMES.MAINTENANCE} WHERE id = ? LIMIT 1;`,
      [id],
      txn
    );
    if (!row) {
      throw new Error('Maintenance request not found.');
    }
    const status = normalizeMaintenanceStatus(row.status);
    if (status === 'COMPLETED' || status === 'CANCELLED') {
      throw new Error(`Cannot move a ${status} request back to In Progress.`);
    }
    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE} SET status = 'IN_PROGRESS', updated_at = ? WHERE id = ?;`,
      [nowIso, id],
      txn
    );
  });

  return getMaintenanceRequestById(id);
}

/**
 * Completes a maintenance request, storing completion date, completion notes, and
 * optionally recording final actual repair cost inside a single atomic transaction.
 */
export async function completeMaintenanceRequest(requestId, input = {}) {
  const id = assertValidId(requestId, 'maintenance request ID');
  const completionDate =
    String(input.completionDate || '').trim() || formatLocalDateISO(new Date());
  if (!isValidISODate(completionDate)) {
    throw new Error('Completion date must be in YYYY-MM-DD format.');
  }

  const finalCostRaw =
    input.finalCost === undefined || input.finalCost === null || input.finalCost === ''
      ? null
      : Number(input.finalCost);
  if (finalCostRaw !== null && (!Number.isFinite(finalCostRaw) || finalCostRaw < 0)) {
    throw new Error('Final repair cost must be ₹0 or greater.');
  }

  const paymentMethod = String(input.paymentMethod || 'Cash').trim();
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new Error('Select a valid payment method (Cash, UPI, Bank Transfer, Other).');
  }

  const completionNotes = String(input.completionNotes || '').trim();
  const expenseDescription = String(input.expenseDescription || '').trim();
  const vendorNameInput = String(input.vendorName || '').trim();
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const req = await queryFirst(
      `SELECT m.*, sp.name AS tech_name
       FROM ${TABLE_NAMES.MAINTENANCE} m
       LEFT JOIN ${TABLE_NAMES.SERVICE_PROVIDERS} sp ON sp.id = m.assigned_technician_id
       WHERE m.id = ?
       LIMIT 1;`,
      [id],
      txn
    );
    if (!req) {
      throw new Error('Maintenance request not found.');
    }

    const currentStatus = normalizeMaintenanceStatus(req.status);
    if (currentStatus === 'CANCELLED') {
      throw new Error('Cancelled requests cannot be marked Completed.');
    }
    if (isValidISODate(req.request_date) && completionDate < req.request_date) {
      throw new Error('Completion date cannot be earlier than request date.');
    }

    const sumRow = await queryFirst(
      `SELECT COALESCE(SUM(amount), 0) AS total_spent
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES}
       WHERE maintenance_request_id = ?;`,
      [id],
      txn
    );
    let totalActual = roundCurrency(sumRow?.total_spent);

    if (finalCostRaw !== null && finalCostRaw > 0 && !input.skipAutoExpense) {
      const completionKey = `completion:${id}`;
      const existingCompletionExpense = await queryFirst(
        `SELECT id FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} WHERE dedupe_key = ? LIMIT 1;`,
        [completionKey],
        txn
      );

      if (!existingCompletionExpense && totalActual === 0) {
        const expId = generateId('mexp');
        await insertRecord(
          TABLE_NAMES.MAINTENANCE_EXPENSES,
          {
            id: expId,
            maintenance_request_id: id,
            property_id: req.property_id,
            flat_id: req.flat_id || null,
            amount: roundCurrency(finalCostRaw),
            estimated_cost: roundCurrency(req.estimated_cost),
            description: expenseDescription || `Repair completed: ${req.title}`,
            payment_date: completionDate,
            payment_method: paymentMethod,
            vendor_name: vendorNameInput || req.tech_name || req.assigned_person || '',
            notes: completionNotes,
            dedupe_key: completionKey,
            created_at: nowIso,
          },
          txn
        );
        totalActual = roundCurrency(finalCostRaw);
      }
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE}
       SET status = 'COMPLETED',
           completion_date = ?,
           actual_cost = ?,
           completion_notes = ?,
           updated_at = ?
       WHERE id = ?;`,
      [completionDate, totalActual, completionNotes, nowIso, id],
      txn
    );
  });

  return getMaintenanceRequestById(id);
}

/**
 * Cancels a maintenance request without deleting it, preserving complete request & expense history.
 */
export async function cancelMaintenanceRequest(requestId, reason = '') {
  const id = assertValidId(requestId, 'maintenance request ID');
  const noteTrim = String(reason || '').trim();
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const req = await queryFirst(
      `SELECT id, status, completion_notes FROM ${TABLE_NAMES.MAINTENANCE} WHERE id = ? LIMIT 1;`,
      [id],
      txn
    );
    if (!req) {
      throw new Error('Maintenance request not found.');
    }
    const status = normalizeMaintenanceStatus(req.status);
    if (status === 'COMPLETED') {
      throw new Error('Completed requests cannot be cancelled.');
    }
    if (status === 'CANCELLED') {
      throw new Error('This maintenance request is already cancelled.');
    }

    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE}
       SET status = 'CANCELLED',
           completion_notes = COALESCE(NULLIF(?, ''), completion_notes),
           updated_at = ?
       WHERE id = ?;`,
      [noteTrim, nowIso, id],
      txn
    );
  });

  return getMaintenanceRequestById(id);
}

/**
 * Records an actual maintenance expense disbursement against a request, preventing duplicates
 * and keeping maintenance.actual_cost synced to SUM(maintenance_expenses.amount).
 */
export async function recordMaintenanceExpense(input = {}) {
  const maintenanceRequestId = assertValidId(
    input.maintenanceRequestId || input.requestId,
    'maintenance request ID'
  );
  const description = String(input.description || '').trim();
  const paymentDate =
    String(input.paymentDate || '').trim() || formatLocalDateISO(new Date());
  const paymentMethod = String(input.paymentMethod || 'Cash').trim();
  const vendorName = String(input.vendorName || '').trim();
  const notes = String(input.notes || '').trim();
  const amountNum = roundCurrency(input.amount);

  const validation = validateMaintenanceExpenseForm({
    description,
    amount: input.amount,
    paymentDate,
    paymentMethod,
  });
  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors).find(Boolean);
    const err = new Error(firstMsg || 'Invalid maintenance expense details.');
    err.validationErrors = validation.errors;
    throw err;
  }

  const dedupeKey =
    String(input.dedupeKey || '').trim() ||
    `${maintenanceRequestId}|${amountNum}|${paymentDate}|${paymentMethod}|${description.toLowerCase()}|${vendorName.toLowerCase()}`;

  const expenseId = generateId('mexp');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const req = await queryFirst(
      `SELECT id, property_id, flat_id, estimated_cost, assigned_person
       FROM ${TABLE_NAMES.MAINTENANCE}
       WHERE id = ?
       LIMIT 1;`,
      [maintenanceRequestId],
      txn
    );
    if (!req) {
      throw new Error('Selected maintenance request does not exist.');
    }

    const dup = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} WHERE dedupe_key = ? LIMIT 1;`,
      [dedupeKey],
      txn
    );
    if (dup) {
      throw new Error(
        'Duplicate maintenance expense prevented: an identical expense for this repair and date already exists.'
      );
    }

    await insertRecord(
      TABLE_NAMES.MAINTENANCE_EXPENSES,
      {
        id: expenseId,
        maintenance_request_id: maintenanceRequestId,
        property_id: req.property_id,
        flat_id: req.flat_id || null,
        amount: amountNum,
        estimated_cost: roundCurrency(
          input.estimatedCost !== undefined ? input.estimatedCost : req.estimated_cost
        ),
        description,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        vendor_name: vendorName || req.assigned_person || '',
        notes,
        dedupe_key: dedupeKey,
        created_at: nowIso,
      },
      txn
    );

    const sumRow = await queryFirst(
      `SELECT COALESCE(SUM(amount), 0) AS total_spent
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES}
       WHERE maintenance_request_id = ?;`,
      [maintenanceRequestId],
      txn
    );

    await runStatement(
      `UPDATE ${TABLE_NAMES.MAINTENANCE}
       SET actual_cost = ?, updated_at = ?
       WHERE id = ?;`,
      [roundCurrency(sumRow?.total_spent), nowIso, maintenanceRequestId],
      txn
    );
  });

  const saved = await queryFirst(
    `SELECT me.*, m.title AS request_title, p.property_name, f.flat_number
     FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
     INNER JOIN ${TABLE_NAMES.MAINTENANCE} m ON m.id = me.maintenance_request_id
     INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = me.property_id
     LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = me.flat_id
     WHERE me.id = ?
     LIMIT 1;`,
    [expenseId]
  );

  return mapMaintenanceExpenseRow(saved);
}

/**
 * Retrieves recorded maintenance expenses filtered by request, property, flat, or date range.
 */
export async function getMaintenanceExpenses({
  maintenanceRequestId = '',
  propertyId = '',
  flatId = '',
  startDate = '',
  endDate = '',
} = {}) {
  const conditions = [];
  const params = [];

  if (maintenanceRequestId) {
    conditions.push('me.maintenance_request_id = ?');
    params.push(String(maintenanceRequestId).trim());
  }
  if (propertyId) {
    conditions.push('me.property_id = ?');
    params.push(String(propertyId).trim());
  }
  if (flatId) {
    conditions.push('me.flat_id = ?');
    params.push(String(flatId).trim());
  }
  if (startDate && isValidISODate(startDate)) {
    conditions.push('date(me.payment_date) >= date(?)');
    params.push(startDate);
  }
  if (endDate && isValidISODate(endDate)) {
    conditions.push('date(me.payment_date) <= date(?)');
    params.push(endDate);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeQuery(
    `SELECT
       me.*,
       m.title AS request_title,
       p.property_name,
       f.flat_number
     FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
     INNER JOIN ${TABLE_NAMES.MAINTENANCE} m ON m.id = me.maintenance_request_id
     INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = me.property_id
     LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = me.flat_id
     ${whereSql}
     ORDER BY date(me.payment_date) DESC, datetime(me.created_at) DESC;`,
    params
  );

  return rows.map(mapMaintenanceExpenseRow);
}

/**
 * Computes actual maintenance expense analytics strictly from maintenance_expenses
 * (never counting estimated_cost, rent payments, or security deposits).
 */
export async function getMaintenanceExpenseSummary({
  month,
  year,
  referenceDate = formatLocalDateISO(new Date()),
} = {}) {
  const refStr = isValidISODate(referenceDate)
    ? referenceDate
    : formatLocalDateISO(new Date());
  const targetYear = String(year || refStr.slice(0, 4)).padStart(4, '0');
  const targetMonthNum = Number(month || refStr.slice(5, 7));
  const targetMonthKey = `${targetYear}-${String(targetMonthNum).padStart(2, '0')}`;

  const [totalsRow, propertyRows, flatRows] = await Promise.all([
    queryFirst(
      `SELECT
         COALESCE(SUM(amount), 0) AS total_expenses,
         COALESCE(SUM(CASE WHEN substr(payment_date, 1, 7) = ? THEN amount ELSE 0 END), 0) AS month_expenses,
         COALESCE(SUM(CASE WHEN substr(payment_date, 1, 4) = ? THEN amount ELSE 0 END), 0) AS year_expenses,
         COUNT(*) AS expense_count
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES};`,
      [targetMonthKey, targetYear]
    ),
    executeQuery(
      `SELECT
         p.id AS property_id,
         p.property_name,
         COALESCE(SUM(me.amount), 0) AS total_amount,
         COUNT(me.id) AS expense_count
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = me.property_id
       GROUP BY p.id
       ORDER BY total_amount DESC, LOWER(p.property_name) ASC;`
    ),
    executeQuery(
      `SELECT
         f.id AS flat_id,
         f.flat_number,
         p.id AS property_id,
         p.property_name,
         COALESCE(SUM(me.amount), 0) AS total_amount,
         COUNT(me.id) AS expense_count
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = me.flat_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = me.property_id
       WHERE me.flat_id IS NOT NULL
       GROUP BY f.id
       ORDER BY total_amount DESC, LOWER(p.property_name) ASC, LOWER(f.flat_number) ASC;`
    ),
  ]);

  return {
    billingMonth: targetMonthKey,
    year: targetYear,
    totalExpenses: roundCurrency(totalsRow?.total_expenses),
    currentMonthExpenses: roundCurrency(totalsRow?.month_expenses),
    currentYearExpenses: roundCurrency(totalsRow?.year_expenses),
    expenseCount: Number(totalsRow?.expense_count ?? 0) || 0,
    propertyWiseExpenses: propertyRows.map((r) => ({
      propertyId: r.property_id,
      propertyName: r.property_name || '',
      totalAmount: roundCurrency(r.total_amount),
      expenseCount: Number(r.expense_count ?? 0) || 0,
    })),
    flatWiseExpenses: flatRows.map((r) => ({
      flatId: r.flat_id,
      flatNumber: r.flat_number || '',
      propertyId: r.property_id,
      propertyName: r.property_name || '',
      totalAmount: roundCurrency(r.total_amount),
      expenseCount: Number(r.expense_count ?? 0) || 0,
    })),
  };
}

/**
 * Computes maintenance dashboard KPI metrics from SQLite.
 */
export async function getMaintenanceDashboardStats({
  month,
  year,
  referenceDate = formatLocalDateISO(new Date()),
} = {}) {
  const [countsRow, expenseSummary] = await Promise.all([
    queryFirst(
      `SELECT
         COUNT(*) AS total_requests,
         COALESCE(SUM(CASE WHEN UPPER(status) = 'PENDING' THEN 1 ELSE 0 END), 0) AS pending_count,
         COALESCE(SUM(CASE WHEN UPPER(status) IN ('IN_PROGRESS', 'IN PROGRESS') THEN 1 ELSE 0 END), 0) AS in_progress_count,
         COALESCE(SUM(CASE WHEN UPPER(status) = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed_count,
         COALESCE(SUM(CASE WHEN UPPER(status) = 'CANCELLED' THEN 1 ELSE 0 END), 0) AS cancelled_count,
         COALESCE(SUM(CASE WHEN UPPER(priority) = 'URGENT' AND UPPER(status) IN ('PENDING', 'IN_PROGRESS', 'IN PROGRESS') THEN 1 ELSE 0 END), 0) AS urgent_open_count,
         COALESCE(SUM(CASE WHEN UPPER(priority) = 'URGENT' THEN 1 ELSE 0 END), 0) AS urgent_total_count
       FROM ${TABLE_NAMES.MAINTENANCE};`
    ),
    getMaintenanceExpenseSummary({ month, year, referenceDate }),
  ]);

  return {
    totalRequests: Number(countsRow?.total_requests ?? 0) || 0,
    pendingCount: Number(countsRow?.pending_count ?? 0) || 0,
    inProgressCount: Number(countsRow?.in_progress_count ?? 0) || 0,
    completedCount: Number(countsRow?.completed_count ?? 0) || 0,
    cancelledCount: Number(countsRow?.cancelled_count ?? 0) || 0,
    urgentCount: Number(countsRow?.urgent_open_count ?? 0) || 0,
    urgentTotalCount: Number(countsRow?.urgent_total_count ?? 0) || 0,
    totalExpenses: expenseSummary.totalExpenses,
    currentMonthExpenses: expenseSummary.currentMonthExpenses,
    currentYearExpenses: expenseSummary.currentYearExpenses,
    expenseSummary,
  };
}

/**
 * Attaches a before, after, or reference photograph URI cleanly to a maintenance request.
 */
export async function addMaintenanceAttachment(requestId, input = {}) {
  const maintenanceRequestId = assertValidId(requestId, 'maintenance request ID');
  const rawType = String(input.photoType || 'reference').trim().toLowerCase();
  const photoType = MAINTENANCE_PHOTO_TYPES.includes(rawType) ? rawType : 'reference';
  const fileUri = String(input.fileUri || input.uri || '').trim();
  if (!fileUri) {
    throw new Error('A valid photograph file path is required.');
  }

  const req = await queryFirst(
    `SELECT id FROM ${TABLE_NAMES.MAINTENANCE} WHERE id = ? LIMIT 1;`,
    [maintenanceRequestId]
  );
  if (!req) {
    throw new Error('Maintenance request not found.');
  }

  const attachmentId = generateId('matt');
  const nowIso = new Date().toISOString();

  await insertRecord(TABLE_NAMES.MAINTENANCE_ATTACHMENTS, {
    id: attachmentId,
    maintenance_request_id: maintenanceRequestId,
    photo_type: photoType,
    file_uri: fileUri,
    file_name: String(input.fileName || '').trim(),
    mime_type: String(input.mimeType || 'image/jpeg').trim(),
    file_size: Math.max(0, Number(input.fileSize) || 0),
    caption: String(input.caption || '').trim(),
    created_at: nowIso,
  });

  const saved = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.MAINTENANCE_ATTACHMENTS} WHERE id = ? LIMIT 1;`,
    [attachmentId]
  );
  return mapMaintenanceAttachmentRow(saved);
}

/**
 * Lists photo attachments for a maintenance request ordered newest first.
 */
export async function getMaintenanceAttachments(requestId) {
  const id = assertValidId(requestId, 'maintenance request ID');
  const rows = await executeQuery(
    `SELECT *
     FROM ${TABLE_NAMES.MAINTENANCE_ATTACHMENTS}
     WHERE maintenance_request_id = ?
     ORDER BY CASE lower(photo_type) WHEN 'before' THEN 0 WHEN 'after' THEN 1 ELSE 2 END,
              datetime(created_at) DESC;`,
    [id]
  );
  return rows.map(mapMaintenanceAttachmentRow);
}

/**
 * Removes an attachment record and cleans up the local file safely.
 */
export async function removeMaintenanceAttachment(attachmentId) {
  const id = assertValidId(attachmentId, 'attachment ID');
  const existing = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.MAINTENANCE_ATTACHMENTS} WHERE id = ? LIMIT 1;`,
    [id]
  );
  if (!existing) {
    throw new Error('Attachment not found.');
  }

  await runTransaction(async (txn) => {
    await runStatement(
      `DELETE FROM ${TABLE_NAMES.MAINTENANCE_ATTACHMENTS} WHERE id = ?;`,
      [id],
      txn
    );
  });

  await deleteStoredPhoto(existing.file_uri);
  return { deleted: true, id };
}

/**
 * Summarizes maintenance activity for Tenant Details screen.
 */
export async function getTenantMaintenanceSummary(tenantId) {
  const id = assertValidId(tenantId, 'tenant ID');
  const requests = await getMaintenanceRequests({ tenantId: id });
  const pendingCount = requests.filter(
    (r) => r.status === 'PENDING' || r.status === 'IN_PROGRESS'
  ).length;
  const completedCount = requests.filter((r) => r.status === 'COMPLETED').length;
  const totalActualExpenses = roundCurrency(
    requests.reduce((sum, r) => sum + (Number(r.actualCost) || 0), 0)
  );

  return {
    tenantId: id,
    totalRequests: requests.length,
    pendingCount,
    completedCount,
    totalActualExpenses,
    requests,
  };
}

/**
 * Summarizes maintenance & actual expenses for Property Details and Flat Management screens.
 */
export async function getPropertyMaintenanceSummary(propertyId) {
  const id = assertValidId(propertyId, 'property ID');
  const [requests, expenseRow, flatAggRows] = await Promise.all([
    getMaintenanceRequests({ propertyId: id }),
    queryFirst(
      `SELECT COALESCE(SUM(amount), 0) AS total_spent
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES}
       WHERE property_id = ?;`,
      [id]
    ),
    executeQuery(
      `SELECT
         m.flat_id,
         COUNT(*) AS total_requests,
         COALESCE(SUM(CASE WHEN UPPER(m.status) IN ('PENDING', 'IN_PROGRESS', 'IN PROGRESS') THEN 1 ELSE 0 END), 0) AS pending_count,
         COALESCE(SUM(CASE WHEN UPPER(m.status) = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed_count,
         COALESCE((
           SELECT SUM(me.amount)
           FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
           WHERE me.flat_id = m.flat_id
         ), 0) AS total_spent
       FROM ${TABLE_NAMES.MAINTENANCE} m
       WHERE m.property_id = ? AND m.flat_id IS NOT NULL
       GROUP BY m.flat_id;`,
      [id]
    ),
  ]);

  const flatSummaryMap = {};
  for (const row of flatAggRows) {
    flatSummaryMap[row.flat_id] = {
      flatId: row.flat_id,
      totalRequests: Number(row.total_requests ?? 0) || 0,
      pendingCount: Number(row.pending_count ?? 0) || 0,
      completedCount: Number(row.completed_count ?? 0) || 0,
      totalActualExpenses: roundCurrency(row.total_spent),
    };
  }

  return {
    propertyId: id,
    totalRequests: requests.length,
    pendingCount: requests.filter(
      (r) => r.status === 'PENDING' || r.status === 'IN_PROGRESS'
    ).length,
    completedCount: requests.filter((r) => r.status === 'COMPLETED').length,
    urgentCount: requests.filter(
      (r) =>
        r.priority === 'URGENT' &&
        (r.status === 'PENDING' || r.status === 'IN_PROGRESS')
    ).length,
    totalActualExpenses: roundCurrency(expenseRow?.total_spent),
    requests,
    flatSummaryMap,
  };
}

/**
 * Summarizes maintenance & actual expenses for a single flat.
 */
export async function getFlatMaintenanceSummary(flatId) {
  const id = assertValidId(flatId, 'flat ID');
  const [requests, expenseRow] = await Promise.all([
    getMaintenanceRequests({ flatId: id }),
    queryFirst(
      `SELECT COALESCE(SUM(amount), 0) AS total_spent
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES}
       WHERE flat_id = ?;`,
      [id]
    ),
  ]);

  return {
    flatId: id,
    totalRequests: requests.length,
    pendingCount: requests.filter(
      (r) => r.status === 'PENDING' || r.status === 'IN_PROGRESS'
    ).length,
    completedCount: requests.filter((r) => r.status === 'COMPLETED').length,
    totalActualExpenses: roundCurrency(expenseRow?.total_spent),
    requests,
  };
}
