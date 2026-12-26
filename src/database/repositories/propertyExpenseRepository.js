import { initializeDatabase } from '../database';
import {
  executeQuery,
  generateId,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import {
  deleteStoredPropertyFile,
  inspectPropertyDocumentFile,
} from '../../utils/propertyDocumentStorage';
import {
  EXPENSE_CATEGORIES,
  isValidISODate,
  validateExpenseForm,
} from '../../utils/validators';
import { recordPropertyActivity } from './propertyActivityRepository';

function normalizeExpenseCategory(raw = 'Other') {
  const trimmed = String(raw || '').trim();
  const matched = EXPENSE_CATEGORIES.find(
    (item) => item.toLowerCase() === trimmed.toLowerCase()
  );
  return matched || trimmed || 'Other';
}

function buildPeriodBounds({ month, year, startDate, endDate } = {}) {
  if (startDate && endDate) {
    return {
      startDate: String(startDate).trim(),
      endDate: String(endDate).trim(),
    };
  }
  const parsedYear = Number(year);
  const parsedMonth = Number(month);
  if (Number.isInteger(parsedYear) && parsedYear >= 1950 && Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
    const mm = String(parsedMonth).padStart(2, '0');
    const lastDay = new Date(Date.UTC(parsedYear, parsedMonth, 0)).getUTCDate();
    return {
      startDate: `${parsedYear}-${mm}-01`,
      endDate: `${parsedYear}-${mm}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  if (Number.isInteger(parsedYear) && parsedYear >= 1950) {
    return {
      startDate: `${parsedYear}-01-01`,
      endDate: `${parsedYear}-12-31`,
    };
  }
  return { startDate: null, endDate: null };
}

export function mapExpenseRow(row) {
  if (!row) return null;
  const attachmentUri = row.attachment_uri || '';
  const fileCheck = inspectPropertyDocumentFile(attachmentUri);
  return {
    id: row.id,
    propertyId: row.property_id || '',
    propertyName: row.property_name || 'Unassigned Property',
    flatId: row.flat_id || '',
    flatNumber: row.flat_number || '',
    blockWing: row.flat_block_wing || '',
    maintenanceId: row.maintenance_id || null,
    maintenanceRequestId: row.maintenance_request_id || row.maintenance_id || null,
    title: row.title || row.description || 'Property Expense',
    category: normalizeExpenseCategory(row.category || 'Other'),
    amount: Number(row.amount) || 0,
    expenseDate: row.expense_date || row.payment_date || '',
    paymentMethod: row.payment_method || 'Cash',
    description: row.description || '',
    notes: row.notes ?? row.description ?? '',
    attachmentUri,
    attachmentExists: Boolean(attachmentUri && fileCheck.exists),
    vendorName: row.vendor_name || '',
    dedupeKey: row.dedupe_key || '',
    sourceType: row.source_type || 'property_expense',
    isMaintenanceLinked: row.source_type === 'maintenance_expense' || Boolean(row.maintenance_id),
    isEditable: row.source_type !== 'maintenance_expense',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || row.created_at || '',
  };
}

/**
 * Records a standalone property/flat expense inside SQLite.
 * Guarded by optional dedupeKey and linked cleanly to properties and optional flats.
 */
export async function createPropertyExpense(payload = {}) {
  await initializeDatabase();

  let resolvedPropertyId = String(payload.propertyId || '').trim();
  let propertyRow = null;

  if (resolvedPropertyId) {
    propertyRow = await queryFirst(
      `SELECT id, property_name FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
      [resolvedPropertyId]
    );
  } else if (payload.propertyName) {
    propertyRow = await queryFirst(
      `SELECT id, property_name FROM ${TABLE_NAMES.PROPERTIES}
       WHERE lower(trim(property_name)) = lower(trim(?)) LIMIT 1;`,
      [String(payload.propertyName).trim()]
    );
    resolvedPropertyId = propertyRow?.id || '';
  }

  if (!propertyRow) {
    throw new Error('Selected property could not be found in database.');
  }

  const normalizedCategory = normalizeExpenseCategory(payload.category || 'Other');
  const validation = validateExpenseForm({
    ...payload,
    propertyId: propertyRow.id,
    propertyName: propertyRow.property_name,
    category: normalizedCategory,
  });
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid expense details.';
    throw new Error(firstError);
  }

  let flatRow = null;
  const requestedFlatId = String(payload.flatId || '').trim();
  if (requestedFlatId) {
    flatRow = await queryFirst(
      `SELECT id, property_id, flat_number FROM ${TABLE_NAMES.FLATS} WHERE id = ? LIMIT 1;`,
      [requestedFlatId]
    );
    if (!flatRow || flatRow.property_id !== propertyRow.id) {
      throw new Error('Selected flat does not belong to the chosen property.');
    }
  }

  const dedupeKey = String(payload.dedupeKey || '').trim() || null;
  const nowIso = new Date().toISOString();
  const id = generateId('exp');
  const title = String(payload.title).trim();
  const amount = Math.round(Number(payload.amount) * 100) / 100;
  const expenseDate = String(payload.expenseDate).trim();
  const paymentMethod = String(payload.paymentMethod || 'Cash').trim() || 'Cash';
  const description = String(payload.description ?? payload.notes ?? '').trim();
  const attachmentUri = String(payload.attachmentUri || '').trim() || null;

  let createdOrExistingId = id;
  let alreadyExisted = false;

  await runTransaction(async (txn) => {
    if (dedupeKey) {
      const existing = await queryFirst(
        `SELECT id FROM ${TABLE_NAMES.EXPENSES} WHERE dedupe_key = ? LIMIT 1;`,
        [dedupeKey],
        txn
      );
      if (existing) {
        createdOrExistingId = existing.id;
        alreadyExisted = true;
        return;
      }
    }

    await runStatement(
      `INSERT INTO ${TABLE_NAMES.EXPENSES} (
        id, property_id, flat_id, maintenance_id, title, category, amount,
        expense_date, payment_method, description, attachment_uri, dedupe_key, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        propertyRow.id,
        flatRow?.id || null,
        title,
        normalizedCategory,
        amount,
        expenseDate,
        paymentMethod,
        description,
        attachmentUri,
        dedupeKey,
        nowIso,
        nowIso,
      ],
      txn
    );
  });

  if (!alreadyExisted) {
    await recordPropertyActivity({
      propertyId: propertyRow.id,
      eventType: 'expense_recorded',
      title: `Expense Recorded: ${title}`,
      description: `${normalizedCategory} • ₹${Math.round(amount)} via ${paymentMethod}${
        flatRow ? ` • Flat ${flatRow.flat_number}` : ''
      }.`,
      eventDate: expenseDate,
      dedupeKey: `expense_recorded:${createdOrExistingId}`,
      metadata: { expenseId: createdOrExistingId, amount, category: normalizedCategory },
    });
  }

  return getExpenseById(createdOrExistingId);
}

/**
 * Updates an existing standalone property expense in SQLite without duplicating records.
 */
export async function updatePropertyExpense(expenseId, updates = {}) {
  if (!expenseId) {
    throw new Error('Expense ID is required.');
  }
  await initializeDatabase();

  const existing = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.EXPENSES} WHERE id = ? LIMIT 1;`,
    [expenseId]
  );
  if (!existing) {
    throw new Error('Expense record could not be found.');
  }

  let resolvedPropertyId = String(updates.propertyId ?? existing.property_id ?? '').trim();
  const propertyRow = await queryFirst(
    `SELECT id, property_name FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
    [resolvedPropertyId]
  );
  if (!propertyRow) {
    throw new Error('Selected property could not be found.');
  }

  const normalizedCategory = normalizeExpenseCategory(
    updates.category ?? existing.category ?? 'Other'
  );
  const nextTitle = updates.title !== undefined ? String(updates.title).trim() : existing.title;
  const nextAmount =
    updates.amount !== undefined ? updates.amount : existing.amount;
  const nextDate =
    updates.expenseDate !== undefined
      ? String(updates.expenseDate).trim()
      : existing.expense_date;
  const nextMethod =
    updates.paymentMethod !== undefined
      ? String(updates.paymentMethod || 'Cash').trim()
      : existing.payment_method || 'Cash';
  const nextDesc =
    updates.description !== undefined || updates.notes !== undefined
      ? String(updates.description ?? updates.notes ?? '').trim()
      : existing.description || '';
  const nextAttachment =
    updates.attachmentUri !== undefined
      ? String(updates.attachmentUri || '').trim() || null
      : existing.attachment_uri;

  let nextFlatId =
    updates.flatId !== undefined
      ? String(updates.flatId || '').trim() || null
      : existing.flat_id || null;

  if (nextFlatId) {
    const flatRow = await queryFirst(
      `SELECT id, property_id FROM ${TABLE_NAMES.FLATS} WHERE id = ? LIMIT 1;`,
      [nextFlatId]
    );
    if (!flatRow || flatRow.property_id !== propertyRow.id) {
      throw new Error('Selected flat does not belong to the chosen property.');
    }
  }

  const validation = validateExpenseForm({
    title: nextTitle,
    category: normalizedCategory,
    propertyId: propertyRow.id,
    propertyName: propertyRow.property_name,
    expenseDate: nextDate,
    amount: nextAmount,
    paymentMethod: nextMethod,
  });
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid expense details.';
    throw new Error(firstError);
  }

  const nowIso = new Date().toISOString();
  const roundedAmount = Math.round(Number(nextAmount) * 100) / 100;

  await runTransaction(async (txn) => {
    await runStatement(
      `UPDATE ${TABLE_NAMES.EXPENSES}
       SET property_id = ?, flat_id = ?, title = ?, category = ?, amount = ?,
           expense_date = ?, payment_method = ?, description = ?, attachment_uri = ?, updated_at = ?
       WHERE id = ?;`,
      [
        propertyRow.id,
        nextFlatId,
        nextTitle,
        normalizedCategory,
        roundedAmount,
        nextDate,
        nextMethod,
        nextDesc,
        nextAttachment,
        nowIso,
        expenseId,
      ],
      txn
    );
  });

  if (existing.attachment_uri && existing.attachment_uri !== nextAttachment) {
    await deleteStoredPropertyFile(existing.attachment_uri);
  }

  await recordPropertyActivity({
    propertyId: propertyRow.id,
    eventType: 'expense_updated',
    title: `Expense Updated: ${nextTitle}`,
    description: `${normalizedCategory} • ₹${Math.round(roundedAmount)} on ${nextDate}.`,
    eventDate: nextDate,
    dedupeKey: `expense_updated:${expenseId}:${nowIso}`,
    metadata: { expenseId, amount: roundedAmount },
  });

  return getExpenseById(expenseId);
}

/**
 * Deletes a standalone property expense and any managed local receipt copy.
 */
export async function deletePropertyExpense(
  expenseId,
  { deleteLocalAttachment = true } = {}
) {
  if (!expenseId) {
    throw new Error('Expense ID is required.');
  }
  await initializeDatabase();

  const existing = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.EXPENSES} WHERE id = ? LIMIT 1;`,
    [expenseId]
  );
  if (!existing) {
    throw new Error('Expense record not found (maintenance disbursements are managed in Maintenance).');
  }

  await runTransaction(async (txn) => {
    await runStatement(`DELETE FROM ${TABLE_NAMES.EXPENSES} WHERE id = ?;`, [expenseId], txn);
  });

  if (deleteLocalAttachment && existing.attachment_uri) {
    await deleteStoredPropertyFile(existing.attachment_uri);
  }

  if (existing.property_id) {
    await recordPropertyActivity({
      propertyId: existing.property_id,
      eventType: 'expense_removed',
      title: `Expense Deleted: ${existing.title}`,
      description: `${existing.category || 'Expense'} • ₹${Math.round(Number(existing.amount) || 0)} removed.`,
      eventDate: new Date().toISOString().slice(0, 10),
      dedupeKey: `expense_removed:${expenseId}`,
    });
  }

  return { deleted: true, id: expenseId };
}

/**
 * Fetches a single property expense (or maintenance disbursement fallback) by ID.
 */
export async function getExpenseById(expenseId) {
  if (!expenseId) return null;
  await initializeDatabase();

  const row = await queryFirst(
    `SELECT e.*, p.property_name AS property_name, f.flat_number AS flat_number,
            f.block_wing AS flat_block_wing, 'property_expense' AS source_type
     FROM ${TABLE_NAMES.EXPENSES} e
     LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = e.property_id
     LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = e.flat_id
     WHERE e.id = ? LIMIT 1;`,
    [expenseId]
  );
  if (row) return mapExpenseRow(row);

  const maintRow = await queryFirst(
    `SELECT me.*, p.property_name AS property_name, f.flat_number AS flat_number,
            f.block_wing AS flat_block_wing, m.title AS title,
            COALESCE(m.category, 'Maintenance') AS category,
            me.payment_date AS expense_date,
            me.maintenance_request_id AS maintenance_id,
            'maintenance_expense' AS source_type
     FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
     LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = me.property_id
     LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = me.flat_id
     LEFT JOIN ${TABLE_NAMES.MAINTENANCE} m ON m.id = me.maintenance_request_id
     WHERE me.id = ? LIMIT 1;`,
    [expenseId]
  );
  return mapExpenseRow(maintRow);
}

/**
 * Retrieves property expenses combining standalone expenses and (optionally) maintenance_expenses
 * without EVER double-counting maintenance disbursements.
 */
export async function getPropertyExpenses({
  propertyId,
  flatId,
  category,
  month,
  year,
  startDate,
  endDate,
  search = '',
  includeMaintenance = true,
} = {}) {
  await initializeDatabase();

  const bounds = buildPeriodBounds({ month, year, startDate, endDate });
  const expWhere = [
    `(e.maintenance_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       WHERE me.maintenance_request_id = e.maintenance_id
     ))`,
  ];
  const expParams = [];

  if (propertyId) {
    expWhere.push('e.property_id = ?');
    expParams.push(propertyId);
  }
  if (flatId) {
    expWhere.push('e.flat_id = ?');
    expParams.push(flatId);
  }
  if (category && category !== 'All') {
    expWhere.push('lower(COALESCE(e.category, ?)) = lower(?)');
    expParams.push('Other', category);
  }
  if (bounds.startDate && isValidISODate(bounds.startDate)) {
    expWhere.push('e.expense_date >= ?');
    expParams.push(bounds.startDate);
  }
  if (bounds.endDate && isValidISODate(bounds.endDate)) {
    expWhere.push('e.expense_date <= ?');
    expParams.push(bounds.endDate);
  }

  const standaloneRows = await executeQuery(
    `SELECT e.*, p.property_name AS property_name, f.flat_number AS flat_number,
            f.block_wing AS flat_block_wing, 'property_expense' AS source_type
     FROM ${TABLE_NAMES.EXPENSES} e
     LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = e.property_id
     LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = e.flat_id
     WHERE ${expWhere.join(' AND ')}
     ORDER BY e.expense_date DESC, e.created_at DESC;`,
    expParams
  );

  let combined = standaloneRows.map(mapExpenseRow);

  if (includeMaintenance) {
    const maintWhere = ['1 = 1'];
    const maintParams = [];

    if (propertyId) {
      maintWhere.push('me.property_id = ?');
      maintParams.push(propertyId);
    }
    if (flatId) {
      maintWhere.push('me.flat_id = ?');
      maintParams.push(flatId);
    }
    if (category && category !== 'All') {
      maintWhere.push("lower(COALESCE(m.category, 'Maintenance')) = lower(?)");
      maintParams.push(category);
    }
    if (bounds.startDate && isValidISODate(bounds.startDate)) {
      maintWhere.push('me.payment_date >= ?');
      maintParams.push(bounds.startDate);
    }
    if (bounds.endDate && isValidISODate(bounds.endDate)) {
      maintWhere.push('me.payment_date <= ?');
      maintParams.push(bounds.endDate);
    }

    const maintRows = await executeQuery(
      `SELECT me.*, p.property_name AS property_name, f.flat_number AS flat_number,
              f.block_wing AS flat_block_wing,
              COALESCE(m.title, me.description) AS title,
              COALESCE(m.category, 'Maintenance') AS category,
              me.payment_date AS expense_date,
              me.maintenance_request_id AS maintenance_id,
              'maintenance_expense' AS source_type
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = me.property_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = me.flat_id
       LEFT JOIN ${TABLE_NAMES.MAINTENANCE} m ON m.id = me.maintenance_request_id
       WHERE ${maintWhere.join(' AND ')}
       ORDER BY me.payment_date DESC, me.created_at DESC;`,
      maintParams
    );

    combined = [...combined, ...maintRows.map(mapExpenseRow)];
  }

  const trimmedSearch = String(search || '').trim().toLowerCase();
  if (trimmedSearch) {
    combined = combined.filter((item) => {
      const hay = [
        item.title,
        item.category,
        item.propertyName,
        item.flatNumber,
        item.description,
        item.paymentMethod,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(trimmedSearch);
    });
  }

  return combined.sort((a, b) => {
    const dateCmp = String(b.expenseDate || '').localeCompare(String(a.expenseDate || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

/**
 * Returns non-duplicated property expense totals + category & monthly breakdown
 * combining standalone expenses and maintenance_expenses for any property/period.
 */
export async function getPropertyExpenseSummary({
  propertyId,
  month,
  year,
  startDate,
  endDate,
} = {}) {
  const items = await getPropertyExpenses({
    propertyId,
    month,
    year,
    startDate,
    endDate,
    includeMaintenance: true,
  });

  let totalExpenses = 0;
  let standaloneExpenses = 0;
  let maintenanceExpenses = 0;
  const categoryMap = new Map();
  const monthMap = new Map();

  for (const item of items) {
    const amt = Number(item.amount) || 0;
    totalExpenses += amt;
    if (item.isMaintenanceLinked) {
      maintenanceExpenses += amt;
    } else {
      standaloneExpenses += amt;
    }

    const catKey = item.category || 'Other';
    const curCat = categoryMap.get(catKey) || { category: catKey, totalAmount: 0, count: 0 };
    curCat.totalAmount = Math.round((curCat.totalAmount + amt) * 100) / 100;
    curCat.count += 1;
    categoryMap.set(catKey, curCat);

    const monthKey = String(item.expenseDate || '').slice(0, 7);
    if (monthKey) {
      const curMonth = monthMap.get(monthKey) || { month: monthKey, totalAmount: 0, count: 0 };
      curMonth.totalAmount = Math.round((curMonth.totalAmount + amt) * 100) / 100;
      curMonth.count += 1;
      monthMap.set(monthKey, curMonth);
    }
  }

  return {
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    standaloneExpenses: Math.round(standaloneExpenses * 100) / 100,
    maintenanceExpenses: Math.round(maintenanceExpenses * 100) / 100,
    count: items.length,
    categoryBreakdown: Array.from(categoryMap.values()).sort(
      (a, b) => b.totalAmount - a.totalAmount
    ),
    monthlyBreakdown: Array.from(monthMap.values()).sort((a, b) =>
      b.month.localeCompare(a.month)
    ),
  };
}
