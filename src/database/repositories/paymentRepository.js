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
  PAYMENT_METHODS,
  isValidBillingMonth,
  isValidISODate,
} from '../../utils/validators';
import {
  computeRentStatus,
  getRentRecordById,
  getTodayISODate,
} from './rentRepository';
import {
  generateAndStoreReceiptPdf,
  getReceiptByTransactionId,
} from './receiptRepository';
import {
  cancelRentRecordNotifications,
  notifyPartialPayment,
} from '../../services/notificationService';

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

function formatSimpleINR(value = 0) {
  const num = Math.round(Number(value) || 0);
  return `₹${num}`;
}

/**
 * Generates a unique, monotonic RentRoost receipt number (e.g., RR-2026-000001).
 * Never reuses a previously issued number across receipts or payment transactions.
 */
export async function generateNextReceiptNumber(dbOverride = null, yearInput) {
  const targetYear = Number(yearInput) || new Date().getFullYear();
  const prefix = `RR-${targetYear}-`;
  const settingKey = `last_receipt_seq_${targetYear}`;

  const [rcpRows, txRows, settingRow] = await Promise.all([
    executeQuery(
      `SELECT receipt_number FROM ${TABLE_NAMES.RECEIPTS} WHERE receipt_number LIKE ?;`,
      [`${prefix}%`],
      dbOverride
    ),
    executeQuery(
      `SELECT receipt_number FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} WHERE receipt_number LIKE ?;`,
      [`${prefix}%`],
      dbOverride
    ),
    queryFirst(
      `SELECT id, setting_value FROM ${TABLE_NAMES.SETTINGS} WHERE setting_key = ? LIMIT 1;`,
      [settingKey],
      dbOverride
    ),
  ]);

  let maxSeq = parseInt(String(settingRow?.setting_value || '0'), 10) || 0;
  for (const row of [...rcpRows, ...txRows]) {
    const val = String(row?.receipt_number || '');
    if (val.startsWith(prefix)) {
      const parsed = parseInt(val.slice(prefix.length), 10);
      if (Number.isInteger(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  let candidateNumber = '';
  let chosenSeq = maxSeq + 1;
  for (let offset = 1; offset <= 100; offset += 1) {
    const seq = maxSeq + offset;
    const candidate = `${prefix}${String(seq).padStart(6, '0')}`;
    const [clashRcp, clashTx] = await Promise.all([
      queryFirst(
        `SELECT id FROM ${TABLE_NAMES.RECEIPTS} WHERE receipt_number = ? LIMIT 1;`,
        [candidate],
        dbOverride
      ),
      queryFirst(
        `SELECT id FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} WHERE receipt_number = ? LIMIT 1;`,
        [candidate],
        dbOverride
      ),
    ]);
    if (!clashRcp && !clashTx) {
      candidateNumber = candidate;
      chosenSeq = seq;
      break;
    }
  }

  if (!candidateNumber) {
    candidateNumber = `${prefix}${Date.now().toString().slice(-6)}`;
  }

  const nowIso = new Date().toISOString();
  if (dbOverride) {
    if (settingRow) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.SETTINGS} SET setting_value = ?, updated_at = ? WHERE id = ?;`,
        [String(chosenSeq), nowIso, settingRow.id],
        dbOverride
      );
    } else {
      await insertRecord(
        TABLE_NAMES.SETTINGS,
        {
          id: generateId('set'),
          setting_key: settingKey,
          setting_value: String(chosenSeq),
          updated_at: nowIso,
        },
        dbOverride
      );
    }
  }

  return candidateNumber;
}

/**
 * Maps a joined payment_transactions SQLite row into UI transaction model.
 */
export function mapPaymentTransactionRow(row, referenceDateStr = getTodayISODate()) {
  if (!row) return null;

  const expectedAmount = Math.max(0, roundCurrency(row.rent_due));
  const rentPaidAmount = Math.max(0, roundCurrency(row.rent_paid_amount));
  const rentStatusInfo = computeRentStatus(
    {
      expectedAmount,
      paidAmount: rentPaidAmount,
      dueDate: row.due_date,
    },
    referenceDateStr
  );

  return {
    id: row.id,
    transactionId: row.id,
    paymentId: row.payment_id,
    rentRecordId: row.payment_id,
    tenantId: row.resolved_tenant_id || row.tenant_id || row.payment_tenant_id || '',
    tenantName: row.tenant_name || '',
    tenantPhone: row.tenant_phone || '',
    propertyId: row.property_id || '',
    propertyName: row.property_name || '',
    flatId: row.flat_id || '',
    flatNumber: row.flat_number || '',
    agreementId: row.agreement_id || '',
    agreementNumber: row.agreement_number || '',
    billingMonth: row.billing_month || '',
    monthLabel: formatBillingMonthLabel(row.billing_month || ''),
    amount: roundCurrency(row.amount),
    paymentDate: row.payment_date || '',
    paymentMethod: row.payment_method || 'UPI',
    transactionReference: row.transaction_reference || '',
    transactionRef: row.transaction_reference || '',
    receiptNumber: row.receipt_number || '',
    notes: row.description || '',
    description: row.description || '',
    expectedAmount,
    rentPaidAmount,
    rentOutstandingBalance: rentStatusInfo.outstandingBalance,
    dueDate: row.due_date || '',
    rentStatus: rentStatusInfo.status,
    rentBadgeLabel: rentStatusInfo.badgeLabel,
    status: 'Paid',
    createdAt: row.created_at || '',
  };
}

/**
 * Records a full or partial payment against an existing monthly rent record atomically.
 * Inserts an immutable payment_transactions row and updates cumulative paid_amount + status
 * without ever overwriting earlier partial payments or permitting excess over outstanding balance.
 */
export async function recordRentPayment(input = {}) {
  const rentRecordId = assertValidId(
    input.rentRecordId ?? input.paymentId ?? input.payment_id,
    'rent record ID'
  );

  const rawAmount = input.amount;
  const amount = roundCurrency(rawAmount);
  if (rawAmount === undefined || rawAmount === '' || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('Payment amount must be greater than ₹0.');
  }

  const paymentDate = String(
    input.paymentDate ?? input.payment_date ?? getTodayISODate()
  ).trim();
  if (!isValidISODate(paymentDate)) {
    throw new Error('Enter payment date in YYYY-MM-DD format.');
  }

  const paymentMethod = String(input.paymentMethod ?? input.payment_method ?? 'UPI').trim();
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new Error('Select a valid payment method (UPI, Cash, or Bank Transfer).');
  }

  const transactionReference = String(
    input.transactionReference ?? input.transactionRef ?? input.transaction_reference ?? ''
  ).trim();
  const notes = String(input.notes ?? input.description ?? '').trim();
  const refDate = isValidISODate(input.referenceDate)
    ? input.referenceDate
    : getTodayISODate();

  const txId = generateId('ptx');
  const receiptId = generateId('rcp');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const rentRow = await queryFirst(
      `SELECT
         pay.*,
         t.full_name AS tenant_name,
         p.address AS prop_address,
         p.city AS prop_city,
         p.state AS prop_state,
         p.pincode AS prop_pincode
       FROM ${TABLE_NAMES.PAYMENTS} pay
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = pay.tenant_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
       WHERE pay.id = ?
       LIMIT 1;`,
      [rentRecordId],
      txn
    );

    if (!rentRow) {
      throw new Error('Selected monthly rent record does not exist.');
    }

    const [sumRow, landlordRow] = await Promise.all([
      queryFirst(
        `SELECT COALESCE(SUM(amount), 0) AS total_paid
         FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS}
         WHERE payment_id = ?;`,
        [rentRecordId],
        txn
      ),
      queryFirst(
        `SELECT * FROM ${TABLE_NAMES.LANDLORD_PROFILE} ORDER BY datetime(updated_at) DESC LIMIT 1;`,
        [],
        txn
      ),
    ]);

    const expectedAmount = Math.max(0, roundCurrency(rentRow.rent_due));
    const currentPaid = Math.max(0, roundCurrency(sumRow?.total_paid ?? rentRow.paid_amount));
    const outstanding = Math.max(0, roundCurrency(expectedAmount - currentPaid));

    if (outstanding <= 0) {
      throw new Error(
        `Rent for "${rentRow.tenant_name}" (${formatBillingMonthLabel(
          rentRow.billing_month
        )}) is already fully paid.`
      );
    }

    if (amount > outstanding) {
      throw new Error(
        `Payment amount (${formatSimpleINR(amount)}) exceeds the outstanding balance (${formatSimpleINR(
          outstanding
        )}). Advance excess rent is not permitted.`
      );
    }

    const receiptNumber =
      String(input.receiptNumber || '').trim() ||
      (await generateNextReceiptNumber(txn, paymentDate.slice(0, 4)));

    await insertRecord(
      TABLE_NAMES.PAYMENT_TRANSACTIONS,
      {
        id: txId,
        payment_id: rentRecordId,
        tenant_id: rentRow.tenant_id,
        amount,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        transaction_reference: transactionReference || null,
        receipt_number: receiptNumber,
        description: notes,
        created_at: nowIso,
      },
      txn
    );

    const newPaidTotal = roundCurrency(currentPaid + amount);
    const updatedStatus = computeRentStatus(
      {
        expectedAmount,
        paidAmount: newPaidTotal,
        dueDate: rentRow.due_date,
      },
      refDate
    );

    await runStatement(
      `UPDATE ${TABLE_NAMES.PAYMENTS}
       SET paid_amount = ?,
           status = ?,
           updated_at = ?
       WHERE id = ?;`,
      [newPaidTotal, updatedStatus.dbStatus, nowIso, rentRecordId],
      txn
    );

    const addressParts = [
      rentRow.prop_address,
      rentRow.prop_city,
      rentRow.prop_state,
      rentRow.prop_pincode,
    ]
      .map((part) => String(part || '').trim())
      .filter(Boolean);

    await insertRecord(
      TABLE_NAMES.RECEIPTS,
      {
        id: receiptId,
        receipt_number: receiptNumber,
        payment_transaction_id: txId,
        tenant_id: rentRow.tenant_id,
        rent_record_id: rentRecordId,
        property_id: rentRow.property_id,
        flat_id: rentRow.flat_id,
        billing_month: rentRow.billing_month,
        monthly_rent: expectedAmount,
        amount_received: amount,
        total_paid_after_transaction: newPaidTotal,
        outstanding_after_transaction: updatedStatus.outstandingBalance,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        transaction_reference: transactionReference || null,
        landlord_name:
          landlordRow?.full_name || landlordRow?.business_name || 'Property Owner',
        landlord_phone: landlordRow?.business_phone || landlordRow?.phone || null,
        landlord_email: landlordRow?.business_email || landlordRow?.email || null,
        property_address: addressParts.join(', ') || 'Property Address Not Set',
        pdf_file_path: null,
        generation_status: 'pending',
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );
  });

  // Generate PDF after transaction commits so payment & receipt metadata are never lost if PDF fails
  let receiptGenResult = { receipt: null, pdfGenerated: false, error: null };
  if (input.autoGeneratePdf !== false) {
    try {
      receiptGenResult = await generateAndStoreReceiptPdf(receiptId);
    } catch (pdfErr) {
      receiptGenResult = {
        receipt: await getReceiptByTransactionId(txId),
        pdfGenerated: false,
        error: pdfErr?.message || 'PDF generation failed.',
      };
    }
  } else {
    receiptGenResult.receipt = await getReceiptByTransactionId(txId);
  }

  const [transaction, rentRecord] = await Promise.all([
    getPaymentTransactionById(txId, refDate),
    getRentRecordById(rentRecordId, refDate),
  ]);

  if (!input.skipNotificationSync) {
    try {
      if (rentRecord && rentRecord.outstandingBalance > 0) {
        await notifyPartialPayment({
          rentRecord,
          transaction,
          referenceNow: input.referenceNow,
        });
      } else {
        await cancelRentRecordNotifications(rentRecordId);
      }
    } catch {
      // Preserve saved payment and receipt even if OS notification dispatch fails
    }
  }

  return {
    transaction,
    rentRecord,
    receipt: receiptGenResult.receipt,
    pdfGenerated: Boolean(receiptGenResult.pdfGenerated),
    receiptError: receiptGenResult.error || null,
  };
}

const TRANSACTION_HISTORY_SELECT = `
  SELECT
    pt.*,
    COALESCE(pt.tenant_id, pay.tenant_id) AS resolved_tenant_id,
    pay.tenant_id AS payment_tenant_id,
    pay.agreement_id,
    pay.property_id,
    pay.flat_id,
    pay.billing_month,
    pay.rent_due,
    pay.paid_amount AS rent_paid_amount,
    pay.due_date,
    t.full_name AS tenant_name,
    t.phone AS tenant_phone,
    p.property_name,
    f.flat_number,
    a.agreement_number
  FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
  INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
  INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = COALESCE(pt.tenant_id, pay.tenant_id)
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
  INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
  LEFT JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = pay.agreement_id
`;

/**
 * Retrieves chronological payment transaction history filterable by tenant, month/year,
 * payment method, and text search.
 */
export async function getPaymentHistory({
  tenantId = '',
  billingMonth = '',
  month,
  year,
  paymentMethod = 'All',
  query = '',
  referenceDate = getTodayISODate(),
} = {}) {
  let effectiveBillingMonth = String(billingMonth || '').trim();
  if (!effectiveBillingMonth && month && year) {
    effectiveBillingMonth = `${Number(year)}-${String(Number(month)).padStart(2, '0')}`;
  }
  if (effectiveBillingMonth && !isValidBillingMonth(effectiveBillingMonth)) {
    throw new Error('Invalid billing month filter. Expected YYYY-MM.');
  }

  const conditions = [];
  const params = [];

  if (tenantId) {
    conditions.push('COALESCE(pt.tenant_id, pay.tenant_id) = ?');
    params.push(tenantId);
  }
  if (effectiveBillingMonth) {
    conditions.push('pay.billing_month = ?');
    params.push(effectiveBillingMonth);
  }

  const methodTrimmed = String(paymentMethod || 'All').trim();
  if (methodTrimmed && methodTrimmed.toLowerCase() !== 'all') {
    conditions.push('LOWER(COALESCE(pt.payment_method, \'\')) = LOWER(?)');
    params.push(methodTrimmed);
  }

  const trimmedQuery = String(query || '').trim();
  if (trimmedQuery) {
    const pattern = `%${escapeLikePattern(trimmedQuery)}%`;
    conditions.push(`(
      t.full_name LIKE ? ESCAPE '\\'
      OR p.property_name LIKE ? ESCAPE '\\'
      OR f.flat_number LIKE ? ESCAPE '\\'
      OR pay.billing_month LIKE ? ESCAPE '\\'
      OR COALESCE(pt.transaction_reference, '') LIKE ? ESCAPE '\\'
      OR COALESCE(pt.receipt_number, '') LIKE ? ESCAPE '\\'
      OR COALESCE(pt.payment_method, '') LIKE ? ESCAPE '\\'
    )`);
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${TRANSACTION_HISTORY_SELECT}
     ${whereSql}
     ORDER BY date(pt.payment_date) DESC, datetime(pt.created_at) DESC;`,
    params
  );

  return rows.map((row) => mapPaymentTransactionRow(row, referenceDate));
}

/**
 * Retrieves a single payment transaction by ID along with rent balance context.
 */
export async function getPaymentTransactionById(
  transactionId,
  referenceDate = getTodayISODate()
) {
  if (!transactionId || typeof transactionId !== 'string' || !transactionId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${TRANSACTION_HISTORY_SELECT}
     WHERE pt.id = ?
     LIMIT 1;`,
    [transactionId.trim()]
  );

  return mapPaymentTransactionRow(row, referenceDate);
}
