import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { formatBillingMonthLabel, getBillingMonthKey, getLastSixMonths } from '../../utils/formatters';
import { computeRentStatus, getTodayISODate } from '../../utils/rentStatus';
import { isValidBillingMonth, isValidISODate } from '../../utils/validators';
import {
  cancelRentRecordNotifications,
  reconcileRentReminders,
} from '../../services/notificationService';

export { computeRentStatus, getTodayISODate };

const DEFAULT_RENT_DUE_DAY = 5;
const RENT_DUE_DAY_SETTING_KEY = 'rent_due_day';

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

export function getDaysInMonth(year, month) {
  return new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
}

export function resolveDueDateForMonth(year, month, dueDay = DEFAULT_RENT_DUE_DAY) {
  const safeDay = Math.max(1, Math.min(31, Math.floor(Number(dueDay) || DEFAULT_RENT_DUE_DAY)));
  const maxDay = getDaysInMonth(year, month);
  const clamped = Math.min(safeDay, maxDay);
  return `${getBillingMonthKey(year, month)}-${String(clamped).padStart(2, '0')}`;
}

export function parseDueDayValue(value, fallback = DEFAULT_RENT_DUE_DAY) {
  const digits = parseInt(String(value ?? '').replace(/[^\d]/g, ''), 10);
  if (!Number.isInteger(digits) || digits < 1 || digits > 31) {
    return fallback;
  }
  return digits;
}

const RENT_RECORD_SELECT = `
  SELECT
    pay.*,
    t.full_name AS tenant_name,
    t.phone AS tenant_phone,
    t.status AS tenant_status,
    p.property_name,
    f.flat_number,
    f.floor_number,
    a.agreement_number,
    a.status AS agreement_status,
    COALESCE((
      SELECT SUM(pt.amount)
      FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
      WHERE pt.payment_id = pay.id
    ), 0) AS tx_paid_total,
    (
      SELECT COUNT(*)
      FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
      WHERE pt.payment_id = pay.id
    ) AS transaction_count,
    (
      SELECT MAX(pt.payment_date)
      FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
      WHERE pt.payment_id = pay.id
    ) AS last_payment_date,
    (
      SELECT pt2.payment_method
      FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt2
      WHERE pt2.payment_id = pay.id
      ORDER BY date(pt2.payment_date) DESC, datetime(pt2.created_at) DESC
      LIMIT 1
    ) AS last_payment_method
  FROM ${TABLE_NAMES.PAYMENTS} pay
  INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = pay.tenant_id
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
  INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
  LEFT JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = pay.agreement_id
`;

/**
 * Maps a SQLite monthly rent obligation row (plus summed transactions) into UI model.
 */
export function mapRentRecordRow(row, referenceDateStr = getTodayISODate()) {
  if (!row) return null;

  const billingMonth = row.billing_month || '';
  const match = /^(\d{4})-(\d{2})$/.exec(billingMonth);
  const rentYear =
    row.rent_year !== null && row.rent_year !== undefined
      ? Number(row.rent_year)
      : match
      ? Number(match[1])
      : 0;
  const rentMonth =
    row.rent_month !== null && row.rent_month !== undefined
      ? Number(row.rent_month)
      : match
      ? Number(match[2])
      : 0;

  const expectedAmount = Math.max(0, roundCurrency(row.rent_due));
  const summedTx = roundCurrency(row.tx_paid_total);
  const storedPaid = roundCurrency(row.paid_amount);
  const paidAmount = Math.max(0, summedTx > 0 || Number(row.transaction_count) > 0 ? summedTx : storedPaid);

  const computed = computeRentStatus(
    {
      expectedAmount,
      paidAmount,
      dueDate: row.due_date,
    },
    referenceDateStr
  );

  return {
    id: row.id,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name || '',
    tenantPhone: row.tenant_phone || '',
    tenantStatus: row.tenant_status || 'active',
    agreementId: row.agreement_id,
    agreementNumber: row.agreement_number || '',
    propertyId: row.property_id,
    propertyName: row.property_name || '',
    flatId: row.flat_id,
    flatNumber: row.flat_number || '',
    floorNumber: Number(row.floor_number) || 0,
    billingMonth,
    monthLabel: formatBillingMonthLabel(billingMonth),
    rentMonth,
    rentYear,
    expectedAmount,
    rentDue: expectedAmount,
    paidAmount,
    amountPaid: paidAmount,
    outstandingBalance: computed.outstandingBalance,
    outstandingAmount: computed.outstandingBalance,
    dueDate: row.due_date || '',
    status: computed.status,
    dbStatus: computed.dbStatus,
    badgeLabel: computed.badgeLabel,
    badgeStatus: computed.badgeStatus,
    code: computed.code,
    isOverdue: computed.isOverdue,
    hasPartialPayment: computed.hasPartialPayment,
    transactionCount: Number(row.transaction_count) || 0,
    lastPaymentDate: row.last_payment_date || '',
    paymentDate: row.last_payment_date || '',
    lastPaymentMethod: row.last_payment_method || '',
    paymentMethod: row.last_payment_method || '',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Reads landlord's configured rent due day from SQLite settings (defaults to 5th).
 */
export async function getDefaultRentDueDay(dbOverride = null) {
  const row = await queryFirst(
    `SELECT setting_value FROM ${TABLE_NAMES.SETTINGS} WHERE setting_key = ? LIMIT 1;`,
    [RENT_DUE_DAY_SETTING_KEY],
    dbOverride
  );
  return parseDueDayValue(row?.setting_value, DEFAULT_RENT_DUE_DAY);
}

/**
 * Saves landlord's default monthly rent due day preference in SQLite settings.
 */
export async function setDefaultRentDueDay(dueDayInput) {
  const day = parseDueDayValue(dueDayInput, DEFAULT_RENT_DUE_DAY);
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await queryFirst(
      `SELECT id FROM ${TABLE_NAMES.SETTINGS} WHERE setting_key = ? LIMIT 1;`,
      [RENT_DUE_DAY_SETTING_KEY],
      txn
    );
    if (existing) {
      await runStatement(
        `UPDATE ${TABLE_NAMES.SETTINGS} SET setting_value = ?, updated_at = ? WHERE id = ?;`,
        [String(day), nowIso, existing.id],
        txn
      );
    } else {
      await insertRecord(
        TABLE_NAMES.SETTINGS,
        {
          id: generateId('set'),
          setting_key: RENT_DUE_DAY_SETTING_KEY,
          setting_value: String(day),
          updated_at: nowIso,
        },
        txn
      );
    }
  });

  return day;
}

/**
 * Generates monthly rent obligations from active rental agreements for active tenants.
 * Safely prevents duplicate generation for the same tenant, month, and year.
 */
export async function generateMonthlyRent({
  month,
  year,
  billingMonth,
  dueDay,
  dueDate,
  referenceDate = getTodayISODate(),
  referenceNow,
  skipNotificationSync = false,
} = {}) {
  let targetMonth = Number(month);
  let targetYear = Number(year);

  if (billingMonth) {
    if (!isValidBillingMonth(billingMonth)) {
      throw new Error('Billing month must follow YYYY-MM format (e.g., 2026-12).');
    }
    const [y, m] = billingMonth.split('-');
    targetYear = Number(y);
    targetMonth = Number(m);
  } else {
    const now = new Date();
    if (!month && month !== 0) targetMonth = now.getMonth() + 1;
    if (!year && year !== 0) targetYear = now.getFullYear();
  }

  if (
    !Number.isInteger(targetMonth) ||
    targetMonth < 1 ||
    targetMonth > 12 ||
    !Number.isInteger(targetYear) ||
    targetYear < 1950 ||
    targetYear > 2100
  ) {
    throw new Error('Select a valid month (1-12) and year for rent generation.');
  }

  const normalizedBillingMonth = getBillingMonthKey(targetYear, targetMonth);
  const monthStart = `${normalizedBillingMonth}-01`;
  const monthEnd = `${normalizedBillingMonth}-${String(
    getDaysInMonth(targetYear, targetMonth)
  ).padStart(2, '0')}`;

  if (dueDate && !isValidISODate(String(dueDate).trim())) {
    throw new Error('Due date must be in YYYY-MM-DD format.');
  }

  const refDate = isValidISODate(referenceDate) ? referenceDate : getTodayISODate();
  const createdIds = [];
  const skipped = [];
  let eligibleCount = 0;

  await runTransaction(async (txn) => {
    const preferredDueDay =
      dueDay !== undefined && dueDay !== null && dueDay !== ''
        ? parseDueDayValue(dueDay, DEFAULT_RENT_DUE_DAY)
        : await getDefaultRentDueDay(txn);

    const effectiveDueDate = dueDate
      ? String(dueDate).trim()
      : resolveDueDateForMonth(targetYear, targetMonth, preferredDueDay);

    const candidateAgreements = await executeQuery(
      `SELECT
         a.*,
         t.full_name AS tenant_name,
         t.status AS tenant_status,
         ta.status AS assignment_status,
         p.property_name,
         f.flat_number
       FROM ${TABLE_NAMES.AGREEMENTS} a
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = a.tenant_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = a.property_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
       LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta ON ta.id = a.tenant_assignment_id
       WHERE LOWER(a.status) NOT IN ('terminated', 'expired')
         AND LOWER(t.status) IN ('active', 'notice_period')
         AND (a.tenant_assignment_id IS NULL OR LOWER(ta.status) = 'active')
         AND date(a.start_date) <= date(?)
         AND date(a.end_date) >= date(?)
       ORDER BY datetime(a.created_at) DESC, a.agreement_number ASC;`,
      [monthEnd, monthStart],
      txn
    );

    const seenTenantIds = new Set();
    const nowIso = new Date().toISOString();

    for (const agr of candidateAgreements) {
      if (seenTenantIds.has(agr.tenant_id)) {
        continue;
      }
      seenTenantIds.add(agr.tenant_id);

      const expectedRent = roundCurrency(agr.monthly_rent);
      if (expectedRent <= 0) {
        skipped.push({
          tenantId: agr.tenant_id,
          tenantName: agr.tenant_name,
          agreementNumber: agr.agreement_number || '',
          reason: 'Monthly rent in agreement is zero.',
        });
        continue;
      }

      eligibleCount += 1;

      const existing = await queryFirst(
        `SELECT id, billing_month
         FROM ${TABLE_NAMES.PAYMENTS}
         WHERE (tenant_id = ? AND billing_month = ?)
            OR (agreement_id = ? AND billing_month = ?)
         LIMIT 1;`,
        [agr.tenant_id, normalizedBillingMonth, agr.id, normalizedBillingMonth],
        txn
      );

      if (existing) {
        skipped.push({
          tenantId: agr.tenant_id,
          tenantName: agr.tenant_name,
          agreementNumber: agr.agreement_number || '',
          reason: `Rent already generated for ${formatBillingMonthLabel(normalizedBillingMonth)}.`,
        });
        continue;
      }

      const initialStatus = computeRentStatus(
        {
          expectedAmount: expectedRent,
          paidAmount: 0,
          dueDate: effectiveDueDate,
        },
        refDate
      );

      const rentId = generateId('rent');
      await insertRecord(
        TABLE_NAMES.PAYMENTS,
        {
          id: rentId,
          tenant_id: agr.tenant_id,
          agreement_id: agr.id,
          property_id: agr.property_id,
          flat_id: agr.flat_id,
          billing_month: normalizedBillingMonth,
          rent_month: targetMonth,
          rent_year: targetYear,
          rent_due: expectedRent,
          paid_amount: 0,
          due_date: effectiveDueDate,
          status: initialStatus.dbStatus,
          created_at: nowIso,
          updated_at: nowIso,
        },
        txn
      );

      createdIds.push(rentId);
    }
  });

  const createdRecords = [];
  for (const id of createdIds) {
    const rec = await getRentRecordById(id, refDate);
    if (rec) createdRecords.push(rec);
  }

  if (!skipNotificationSync && createdIds.length > 0) {
    try {
      for (const rentId of createdIds) {
        await reconcileRentReminders({
          rentRecordId: rentId,
          referenceNow,
        });
      }
    } catch {
      // Never fail rent generation if local notification scheduling is unavailable
    }
  }

  return {
    billingMonth: normalizedBillingMonth,
    monthLabel: formatBillingMonthLabel(normalizedBillingMonth),
    rentMonth: targetMonth,
    rentYear: targetYear,
    eligibleCount,
    generatedCount: createdRecords.length,
    skippedCount: skipped.length,
    records: createdRecords,
    skipped,
  };
}

/**
 * Updates a monthly rent obligation's due date transactionally and reschedules reminders.
 */
export async function updateRentDueDate(rentRecordId, newDueDate, options = {}) {
  const id = assertValidId(rentRecordId, 'rent record ID');
  const trimmedDate = String(newDueDate || '').trim();
  if (!isValidISODate(trimmedDate)) {
    throw new Error('Due date must be in YYYY-MM-DD format.');
  }

  const refDate = isValidISODate(options.referenceDate)
    ? options.referenceDate
    : getTodayISODate();
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const row = await queryFirst(
      `SELECT pay.id, pay.rent_due, pay.paid_amount,
              COALESCE((
                SELECT SUM(pt.amount)
                FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
                WHERE pt.payment_id = pay.id
              ), 0) AS tx_paid_total
       FROM ${TABLE_NAMES.PAYMENTS} pay
       WHERE pay.id = ?
       LIMIT 1;`,
      [id],
      txn
    );

    if (!row) {
      throw new Error('Monthly rent record not found.');
    }

    const txTotal = roundCurrency(row.tx_paid_total);
    const paid = txTotal > 0 ? txTotal : roundCurrency(row.paid_amount);
    const computed = computeRentStatus(
      { expectedAmount: row.rent_due, paidAmount: paid, dueDate: trimmedDate },
      refDate
    );

    await runStatement(
      `UPDATE ${TABLE_NAMES.PAYMENTS}
       SET due_date = ?,
           status = ?,
           updated_at = ?
       WHERE id = ?;`,
      [trimmedDate, computed.dbStatus, nowIso, id],
      txn
    );
  });

  if (!options.skipNotificationSync) {
    try {
      await cancelRentRecordNotifications(id);
      await reconcileRentReminders({
        rentRecordId: id,
        referenceNow: options.referenceNow,
        triggerTodayImmediate: options.triggerTodayImmediate,
      });
    } catch {
      // Non-fatal if notification service cannot schedule
    }
  }

  return getRentRecordById(id, refDate);
}

/**
 * Retrieves monthly rent obligations with live Paid/Partial/Unpaid/Overdue calculation,
 * supporting month/year, tenant, property, status, overdue-only, and text search filters.
 */
export async function getRentRecords({
  month,
  year,
  billingMonth,
  status = 'All',
  tenantId = '',
  propertyId = '',
  query = '',
  overdueOnly = false,
  unpaidOnly = false,
  referenceDate = getTodayISODate(),
} = {}) {
  let effectiveBillingMonth = String(billingMonth || '').trim();
  if (!effectiveBillingMonth && month && year) {
    effectiveBillingMonth = getBillingMonthKey(year, month);
  }
  if (effectiveBillingMonth && !isValidBillingMonth(effectiveBillingMonth)) {
    throw new Error('Invalid billing month filter. Expected YYYY-MM.');
  }

  const conditions = [];
  const params = [];

  if (effectiveBillingMonth) {
    conditions.push('pay.billing_month = ?');
    params.push(effectiveBillingMonth);
  }
  if (tenantId) {
    conditions.push('pay.tenant_id = ?');
    params.push(tenantId);
  }
  if (propertyId) {
    conditions.push('pay.property_id = ?');
    params.push(propertyId);
  }

  const trimmedQuery = String(query || '').trim();
  if (trimmedQuery) {
    const pattern = `%${escapeLikePattern(trimmedQuery)}%`;
    conditions.push(`(
      t.full_name LIKE ? ESCAPE '\\'
      OR p.property_name LIKE ? ESCAPE '\\'
      OR f.flat_number LIKE ? ESCAPE '\\'
      OR pay.billing_month LIKE ? ESCAPE '\\'
      OR COALESCE(a.agreement_number, '') LIKE ? ESCAPE '\\'
    )`);
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await executeQuery(
    `${RENT_RECORD_SELECT}
     ${whereSql}
     ORDER BY pay.billing_month DESC, date(pay.due_date) ASC, t.full_name COLLATE NOCASE ASC;`,
    params
  );

  const mapped = rows.map((row) => mapRentRecordRow(row, referenceDate));

  let filtered = mapped;
  if (overdueOnly) {
    filtered = filtered.filter((item) => item.isOverdue);
  }
  if (unpaidOnly) {
    filtered = filtered.filter((item) => item.outstandingBalance > 0);
  }

  const statusLower = String(status || 'All').trim().toLowerCase();
  if (!statusLower || statusLower === 'all') {
    return filtered;
  }

  return filtered.filter((item) => {
    if (statusLower === 'paid') return item.outstandingBalance <= 0;
    if (statusLower === 'partial' || statusLower === 'partially paid') {
      return item.paidAmount > 0 && item.outstandingBalance > 0;
    }
    if (statusLower === 'unpaid' || statusLower === 'pending') {
      return item.paidAmount <= 0 && item.outstandingBalance > 0 && !item.isOverdue;
    }
    if (statusLower === 'overdue') {
      return item.isOverdue;
    }
    return item.status.toLowerCase() === statusLower;
  });
}

/**
 * Retrieves a single monthly rent obligation alongside all recorded partial/full transactions.
 */
export async function getRentRecordById(
  rentRecordId,
  referenceDate = getTodayISODate(),
  dbOverride = null
) {
  if (!rentRecordId || typeof rentRecordId !== 'string' || !rentRecordId.trim()) {
    return null;
  }

  const id = rentRecordId.trim();
  const row = await queryFirst(
    `${RENT_RECORD_SELECT}
     WHERE pay.id = ?
     LIMIT 1;`,
    [id],
    dbOverride
  );
  if (!row) return null;

  const txRows = await executeQuery(
    `SELECT pt.*
     FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
     WHERE pt.payment_id = ?
     ORDER BY date(pt.payment_date) ASC, datetime(pt.created_at) ASC;`,
    [id],
    dbOverride
  );

  const mapped = mapRentRecordRow(row, referenceDate);
  mapped.transactions = txRows.map((tx) => ({
    id: tx.id,
    paymentId: tx.payment_id,
    rentRecordId: tx.payment_id,
    tenantId: tx.tenant_id || mapped.tenantId,
    amount: roundCurrency(tx.amount),
    paymentDate: tx.payment_date || '',
    paymentMethod: tx.payment_method || 'Cash',
    transactionReference: tx.transaction_reference || '',
    transactionRef: tx.transaction_reference || '',
    receiptNumber: tx.receipt_number || '',
    notes: tx.description || '',
    description: tx.description || '',
    createdAt: tx.created_at || '',
  }));

  return mapped;
}

/**
 * Retrieves overdue monthly rent obligations (due date passed and outstanding balance > 0).
 */
export async function getOverdueRentRecords({
  month,
  year,
  billingMonth,
  referenceDate = getTodayISODate(),
} = {}) {
  return getRentRecords({
    month,
    year,
    billingMonth,
    overdueOnly: true,
    referenceDate,
  });
}

/**
 * Computes real SQLite Rent Dashboard KPIs for the selected billing month (or all months if omitted).
 */
export async function getRentDashboardSummary({
  month,
  year,
  billingMonth,
  referenceDate = getTodayISODate(),
} = {}) {
  let effectiveBillingMonth = String(billingMonth || '').trim();
  if (!effectiveBillingMonth && month && year) {
    effectiveBillingMonth = getBillingMonthKey(year, month);
  }

  const records = await getRentRecords({
    billingMonth: effectiveBillingMonth || undefined,
    referenceDate,
  });

  const summary = records.reduce(
    (acc, item) => {
      acc.totalRecords += 1;
      acc.expectedRent = roundCurrency(acc.expectedRent + item.expectedAmount);
      acc.collectedRent = roundCurrency(acc.collectedRent + item.paidAmount);
      acc.outstandingRent = roundCurrency(acc.outstandingRent + item.outstandingBalance);

      if (item.outstandingBalance <= 0) {
        acc.fullyPaidCount += 1;
      } else {
        if (item.isOverdue) {
          acc.overdueCount += 1;
          acc.overdueRent = roundCurrency(acc.overdueRent + item.outstandingBalance);
        }
        if (item.paidAmount > 0) {
          acc.partiallyPaidCount += 1;
        } else {
          acc.unpaidCount += 1;
        }
      }
      return acc;
    },
    {
      billingMonth: effectiveBillingMonth,
      monthLabel: effectiveBillingMonth
        ? formatBillingMonthLabel(effectiveBillingMonth)
        : 'All Months',
      totalRecords: 0,
      expectedRent: 0,
      collectedRent: 0,
      outstandingRent: 0,
      pendingRent: 0,
      overdueRent: 0,
      fullyPaidCount: 0,
      partiallyPaidCount: 0,
      unpaidCount: 0,
      overdueCount: 0,
    }
  );

  summary.pendingRent = summary.outstandingRent;
  return summary;
}

/**
 * Lists distinct billing months currently stored in payments (plus current month).
 */
export async function getAvailableRentMonths() {
  const rows = await executeQuery(
    `SELECT DISTINCT billing_month FROM ${TABLE_NAMES.PAYMENTS} ORDER BY billing_month DESC;`
  );
  const currentKey = new Date().toISOString().slice(0, 7);
  const set = new Set([currentKey]);
  for (const r of rows) {
    if (r.billing_month) set.add(r.billing_month);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

/**
 * Aggregates live SQLite data for Home Dashboard: current month summary, upcoming/unpaid dues,
 * recent transactions, and 6-month actual rent collection chart.
 */
export async function getRentStatistics({
  referenceDate = getTodayISODate(),
} = {}) {
  const refDate = isValidISODate(referenceDate) ? referenceDate : getTodayISODate();
  const [refY, refM] = refDate.split('-');
  const currentBillingMonth = `${refY}-${refM}`;
  const chartBaseDate = new Date(Date.UTC(Number(refY), Number(refM) - 1, 1));

  const [monthSummary, unpaidDueRecords, recentTxRows, sixMonthRows] = await Promise.all([
    getRentDashboardSummary({ billingMonth: currentBillingMonth, referenceDate: refDate }),
    getRentRecords({ unpaidOnly: true, referenceDate: refDate }),
    executeQuery(
      `SELECT
         pt.*,
         pay.billing_month,
         pay.status AS rent_status,
         pay.rent_due,
         pay.paid_amount AS rent_paid_amount,
         pay.due_date,
         t.full_name AS tenant_name,
         p.property_name,
         f.flat_number
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = COALESCE(pt.tenant_id, pay.tenant_id)
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
       ORDER BY date(pt.payment_date) DESC, datetime(pt.created_at) DESC
       LIMIT 5;`
    ),
    executeQuery(
      `SELECT
         substr(pt.payment_date, 1, 7) AS tx_month,
         COALESCE(SUM(pt.amount), 0) AS collected_total
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       GROUP BY substr(pt.payment_date, 1, 7);`
    ),
  ]);

  const upcomingPayments = unpaidDueRecords
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      rentRecordId: item.id,
      tenantName: item.tenantName,
      propertyName: item.propertyName,
      flatNumber: item.flatNumber,
      amount: item.outstandingBalance,
      dueDate: item.dueDate,
      billingMonth: item.billingMonth,
      status: item.status,
      badgeLabel: item.badgeLabel,
    }));

  const recentTransactions = recentTxRows.map((tx) => ({
    id: tx.id,
    transactionId: tx.id,
    paymentId: tx.payment_id,
    rentRecordId: tx.payment_id,
    tenantName: tx.tenant_name || '',
    propertyName: tx.property_name || '',
    flatNumber: tx.flat_number || '',
    billingMonth: tx.billing_month || '',
    amount: roundCurrency(tx.amount),
    paymentDate: tx.payment_date || '',
    paymentMethod: tx.payment_method || 'UPI',
    receiptNumber: tx.receipt_number || '',
    status: 'Paid',
  }));

  const monthlyTotalsMap = new Map(
    sixMonthRows.map((r) => [r.tx_month, roundCurrency(r.collected_total)])
  );
  const monthlyCollections = getLastSixMonths(chartBaseDate).map((bucket) => ({
    ...bucket,
    amount: monthlyTotalsMap.get(bucket.key) || 0,
  }));

  return {
    billingMonth: currentBillingMonth,
    monthSummary,
    upcomingPayments,
    recentTransactions,
    monthlyCollections,
  };
}
