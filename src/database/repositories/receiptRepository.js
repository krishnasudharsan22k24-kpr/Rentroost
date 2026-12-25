import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { formatBillingMonthLabel } from '../../utils/formatters';
import {
  generateReceiptPdfFile,
  inspectReceiptPdfFile,
} from '../../utils/receiptPdf';

function roundCurrency(value = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function buildPropertyAddress(row = {}) {
  const parts = [row.address, row.city, row.state, row.pincode]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  return parts.join(', ') || 'Property Address Not Set';
}

const RECEIPT_SELECT = `
  SELECT
    r.*,
    t.full_name AS tenant_name,
    t.phone AS tenant_phone,
    p.property_name,
    p.address AS prop_address,
    p.city AS prop_city,
    p.state AS prop_state,
    p.pincode AS prop_pincode,
    f.flat_number,
    lp.business_name AS landlord_business_name
  FROM ${TABLE_NAMES.RECEIPTS} r
  INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = r.tenant_id
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = r.property_id
  INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = r.flat_id
  LEFT JOIN ${TABLE_NAMES.LANDLORD_PROFILE} lp
    ON lp.id = (
      SELECT l2.id FROM ${TABLE_NAMES.LANDLORD_PROFILE} l2
      ORDER BY datetime(l2.updated_at) DESC
      LIMIT 1
    )
`;

/**
 * Maps a SQLite receipts row into rich UI receipt model.
 */
export function mapReceiptRow(row) {
  if (!row) return null;

  const fileCheck = inspectReceiptPdfFile(row.pdf_file_path || '');
  const rawGenStatus = String(row.generation_status || 'pending').trim().toLowerCase();
  const isGenerated = rawGenStatus === 'generated' && fileCheck.exists;
  const effectiveStatus = isGenerated
    ? 'Generated'
    : rawGenStatus === 'generated' && !fileCheck.exists
    ? 'Missing PDF'
    : rawGenStatus === 'failed'
    ? 'Failed'
    : 'Pending';

  return {
    id: row.id,
    receiptNumber: row.receipt_number || '',
    paymentTransactionId: row.payment_transaction_id,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name || '',
    tenantPhone: row.tenant_phone || '',
    rentRecordId: row.rent_record_id,
    propertyId: row.property_id,
    propertyName: row.property_name || '',
    propertyAddress:
      row.property_address ||
      buildPropertyAddress({
        address: row.prop_address,
        city: row.prop_city,
        state: row.prop_state,
        pincode: row.prop_pincode,
      }),
    flatId: row.flat_id,
    flatNumber: row.flat_number || '',
    billingMonth: row.billing_month || '',
    monthLabel: formatBillingMonthLabel(row.billing_month || ''),
    monthlyRent: roundCurrency(row.monthly_rent),
    amountReceived: roundCurrency(row.amount_received),
    totalPaidAfterTransaction: roundCurrency(row.total_paid_after_transaction),
    outstandingAfterTransaction: roundCurrency(row.outstanding_after_transaction),
    paymentDate: row.payment_date || '',
    paymentMethod: row.payment_method || 'UPI',
    transactionReference: row.transaction_reference || '',
    landlordName: row.landlord_name || 'Property Owner',
    landlordBusinessName: row.landlord_business_name || '',
    landlordPhone: row.landlord_phone || '',
    landlordEmail: row.landlord_email || '',
    pdfFilePath: row.pdf_file_path || '',
    pdfExists: fileCheck.exists,
    pdfSize: fileCheck.size,
    generationStatus: effectiveStatus,
    rawGenerationStatus: rawGenStatus,
    generationError: row.generation_error || '',
    generatedAt: row.generated_at || '',
    generatedDate: (row.generated_at || row.created_at || '').slice(0, 10),
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Generates and stores a PDF file for an existing receipt row in SQLite.
 * Preserves receipt metadata and payment transactions even if PDF rendering fails.
 */
export async function generateAndStoreReceiptPdf(
  receiptId,
  { throwOnError = false } = {}
) {
  const existing = await getReceiptById(receiptId);
  if (!existing) {
    throw new Error('Receipt record could not be found in SQLite database.');
  }

  const nowIso = new Date().toISOString();
  try {
    const pdfResult = await generateReceiptPdfFile(existing);

    await runStatement(
      `UPDATE ${TABLE_NAMES.RECEIPTS}
       SET pdf_file_path = ?,
           generation_status = 'generated',
           generation_error = NULL,
           generated_at = ?,
           updated_at = ?
       WHERE id = ?;`,
      [pdfResult.uri, nowIso, nowIso, receiptId]
    );

    const updated = await getReceiptById(receiptId);
    return {
      receipt: updated,
      pdfGenerated: true,
      error: null,
    };
  } catch (error) {
    const errorMsg = error?.message || 'Unable to generate PDF receipt file.';
    await runStatement(
      `UPDATE ${TABLE_NAMES.RECEIPTS}
       SET generation_status = 'failed',
           generation_error = ?,
           updated_at = ?
       WHERE id = ?;`,
      [errorMsg, nowIso, receiptId]
    );

    if (throwOnError) {
      throw new Error(errorMsg);
    }

    const updated = await getReceiptById(receiptId);
    return {
      receipt: updated,
      pdfGenerated: false,
      error: errorMsg,
    };
  }
}

/**
 * Ensures a stored PDF exists for a receipt; if missing or pending/failed,
 * regenerates the PDF strictly from stored receipt/transaction data without duplicating payments.
 */
export async function ensureReceiptPdf(receiptId) {
  const existing = await getReceiptById(receiptId);
  if (!existing) {
    throw new Error('Receipt record could not be found in SQLite database.');
  }

  const check = inspectReceiptPdfFile(existing.pdfFilePath);
  if (check.exists && existing.rawGenerationStatus === 'generated') {
    return { receipt: existing, regenerated: false };
  }

  const result = await generateAndStoreReceiptPdf(receiptId, { throwOnError: true });
  return { receipt: result.receipt, regenerated: true };
}

/**
 * Retrieves a single receipt record by its ID.
 */
export async function getReceiptById(receiptId, dbOverride = null) {
  if (!receiptId || typeof receiptId !== 'string' || !receiptId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${RECEIPT_SELECT}
     WHERE r.id = ?
     LIMIT 1;`,
    [receiptId.trim()],
    dbOverride
  );
  return mapReceiptRow(row);
}

/**
 * Retrieves the unique receipt associated with a payment_transactions ID.
 */
export async function getReceiptByTransactionId(
  paymentTransactionId,
  dbOverride = null
) {
  if (
    !paymentTransactionId ||
    typeof paymentTransactionId !== 'string' ||
    !paymentTransactionId.trim()
  ) {
    return null;
  }

  const row = await queryFirst(
    `${RECEIPT_SELECT}
     WHERE r.payment_transaction_id = ?
     LIMIT 1;`,
    [paymentTransactionId.trim()],
    dbOverride
  );
  return mapReceiptRow(row);
}

/**
 * Retrieves all receipts linked to a monthly rent obligation in chronological order.
 */
export async function getReceiptsByRentRecordId(rentRecordId) {
  if (!rentRecordId || typeof rentRecordId !== 'string' || !rentRecordId.trim()) {
    return [];
  }

  const rows = await executeQuery(
    `${RECEIPT_SELECT}
     WHERE r.rent_record_id = ?
     ORDER BY date(r.payment_date) ASC, datetime(r.created_at) ASC;`,
    [rentRecordId.trim()]
  );
  return rows.map(mapReceiptRow);
}

/**
 * Retrieves receipt history searchable by tenant/property/receipt number and filterable by month/year/status.
 */
export async function getAllReceipts({
  query = '',
  billingMonth = '',
  month,
  year,
  tenantId = '',
  status = 'All',
} = {}) {
  let effectiveBillingMonth = String(billingMonth || '').trim();
  if (!effectiveBillingMonth && month && year) {
    effectiveBillingMonth = `${Number(year)}-${String(Number(month)).padStart(2, '0')}`;
  }

  const conditions = [];
  const params = [];

  if (effectiveBillingMonth) {
    conditions.push('r.billing_month = ?');
    params.push(effectiveBillingMonth);
  }
  if (tenantId) {
    conditions.push('r.tenant_id = ?');
    params.push(tenantId);
  }

  const trimmedQuery = String(query || '').trim();
  if (trimmedQuery) {
    const pattern = `%${escapeLikePattern(trimmedQuery)}%`;
    conditions.push(`(
      r.receipt_number LIKE ? ESCAPE '\\'
      OR t.full_name LIKE ? ESCAPE '\\'
      OR p.property_name LIKE ? ESCAPE '\\'
      OR f.flat_number LIKE ? ESCAPE '\\'
      OR r.billing_month LIKE ? ESCAPE '\\'
      OR COALESCE(r.transaction_reference, '') LIKE ? ESCAPE '\\'
    )`);
    params.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${RECEIPT_SELECT}
     ${whereSql}
     ORDER BY datetime(r.created_at) DESC, r.receipt_number DESC;`,
    params
  );

  const mapped = rows.map(mapReceiptRow);
  const statusLower = String(status || 'All').trim().toLowerCase();
  if (!statusLower || statusLower === 'all') {
    return mapped;
  }

  return mapped.filter((item) => item.generationStatus.toLowerCase() === statusLower);
}

/**
 * Ensures a receipt metadata row exists for an existing payment transaction (idempotent),
 * used when upgrading pre-existing transactions created before receipt storage existed.
 */
export async function ensureReceiptForTransaction(paymentTransactionId) {
  if (!paymentTransactionId || typeof paymentTransactionId !== 'string') {
    throw new Error('Valid payment transaction ID is required.');
  }

  const existing = await getReceiptByTransactionId(paymentTransactionId);
  if (existing) {
    return existing;
  }

  let createdReceiptId = '';

  await runTransaction(async (txn) => {
    const already = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.RECEIPTS} WHERE payment_transaction_id = ? LIMIT 1;`,
      [paymentTransactionId],
      txn
    );
    if (already) {
      createdReceiptId = already.id;
      return;
    }

    const txRow = await queryFirst(
      `SELECT
         pt.*,
         pay.tenant_id AS pay_tenant_id,
         pay.property_id,
         pay.flat_id,
         pay.billing_month,
         pay.rent_due,
         p.address AS prop_address,
         p.city AS prop_city,
         p.state AS prop_state,
         p.pincode AS prop_pincode
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
       WHERE pt.id = ?
       LIMIT 1;`,
      [paymentTransactionId],
      txn
    );
    if (!txRow) {
      throw new Error('Payment transaction could not be found.');
    }

    const [cumRow, landlordRow] = await Promise.all([
      queryFirst(
        `SELECT COALESCE(SUM(amount), 0) AS cumulative_paid
         FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS}
         WHERE payment_id = ?
           AND (
             date(payment_date) < date(?)
             OR (date(payment_date) = date(?) AND datetime(created_at) <= datetime(?))
           );`,
        [txRow.payment_id, txRow.payment_date, txRow.payment_date, txRow.created_at],
        txn
      ),
      queryFirst(
        `SELECT * FROM ${TABLE_NAMES.LANDLORD_PROFILE} ORDER BY datetime(updated_at) DESC LIMIT 1;`,
        [],
        txn
      ),
    ]);

    const monthlyRent = Math.max(0, roundCurrency(txRow.rent_due));
    const totalPaidAfter = Math.max(0, roundCurrency(cumRow?.cumulative_paid ?? txRow.amount));
    const outstandingAfter = Math.max(0, roundCurrency(monthlyRent - totalPaidAfter));
    const nowIso = new Date().toISOString();
    createdReceiptId = generateId('rcp');

    await insertRecord(
      TABLE_NAMES.RECEIPTS,
      {
        id: createdReceiptId,
        receipt_number: txRow.receipt_number || `RR-${txRow.payment_date.slice(0, 4)}-000001`,
        payment_transaction_id: txRow.id,
        tenant_id: txRow.tenant_id || txRow.pay_tenant_id,
        rent_record_id: txRow.payment_id,
        property_id: txRow.property_id,
        flat_id: txRow.flat_id,
        billing_month: txRow.billing_month,
        monthly_rent: monthlyRent,
        amount_received: roundCurrency(txRow.amount),
        total_paid_after_transaction: totalPaidAfter,
        outstanding_after_transaction: outstandingAfter,
        payment_date: txRow.payment_date,
        payment_method: txRow.payment_method || 'UPI',
        transaction_reference: txRow.transaction_reference || null,
        landlord_name: landlordRow?.full_name || landlordRow?.business_name || 'Property Owner',
        landlord_phone: landlordRow?.phone || null,
        landlord_email: landlordRow?.email || null,
        property_address: buildPropertyAddress({
          address: txRow.prop_address,
          city: txRow.prop_city,
          state: txRow.prop_state,
          pincode: txRow.prop_pincode,
        }),
        pdf_file_path: null,
        generation_status: 'pending',
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );
  });

  return getReceiptById(createdReceiptId);
}

/**
 * Lists distinct billing months available across saved receipts (plus current month).
 */
export async function getAvailableReceiptMonths() {
  const rows = await executeQuery(
    `SELECT DISTINCT billing_month FROM ${TABLE_NAMES.RECEIPTS} ORDER BY billing_month DESC;`
  );
  const currentKey = new Date().toISOString().slice(0, 7);
  const set = new Set([currentKey]);
  for (const r of rows) {
    if (r.billing_month) set.add(r.billing_month);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}
