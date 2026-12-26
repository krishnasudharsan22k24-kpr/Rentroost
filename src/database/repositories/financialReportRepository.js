import { executeQuery, queryFirst } from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { formatBillingMonthLabel } from '../../utils/formatters';
import { computeRentStatus, formatLocalDateISO } from '../../utils/rentStatus';
import { isValidISODate } from '../../utils/validators';
import { getAllDeposits } from './depositRepository';

export const REPORT_PERIOD_PRESETS = [
  'THIS_MONTH',
  'PREVIOUS_MONTH',
  'THIS_YEAR',
  'PREVIOUS_YEAR',
  'CUSTOM',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function roundCurrency(value = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function getDaysInLocalMonth(year, month) {
  return new Date(Number(year), Number(month), 0).getDate();
}

function parseYearMonth(isoDate) {
  const [y, m] = String(isoDate || formatLocalDateISO(new Date()))
    .split('-')
    .map((v) => Number(v));
  return { year: y, month: m };
}

/**
 * Resolves consistent local calendar [startDate, endDate] bounds for financial reports.
 * Handles month lengths (28/29/30/31), leap years, and year boundaries without UTC drift.
 */
export function resolveReportPeriod({
  period = 'THIS_MONTH',
  month,
  year,
  startDate = '',
  endDate = '',
  referenceDate = formatLocalDateISO(new Date()),
} = {}) {
  const refStr = isValidISODate(referenceDate)
    ? referenceDate
    : formatLocalDateISO(new Date());
  const { year: refYear, month: refMonth } = parseYearMonth(refStr);
  const preset = String(period || 'THIS_MONTH').trim().toUpperCase();

  if (preset === 'CUSTOM') {
    const startTrim = String(startDate || '').trim();
    const endTrim = String(endDate || '').trim();
    if (!isValidISODate(startTrim) || !isValidISODate(endTrim)) {
      throw new Error('Custom start and end dates must use YYYY-MM-DD format.');
    }
    if (endTrim < startTrim) {
      throw new Error('End date cannot be earlier than start date.');
    }
    return {
      period: 'CUSTOM',
      label: `${startTrim} to ${endTrim}`,
      startDate: startTrim,
      endDate: endTrim,
      targetYear: Number(startTrim.slice(0, 4)),
      targetMonth: Number(startTrim.slice(5, 7)),
    };
  }

  if (preset === 'THIS_YEAR' || preset === 'YEAR') {
    const targetY = Number(year) || refYear;
    return {
      period: 'THIS_YEAR',
      label: `FY ${targetY}`,
      startDate: `${targetY}-01-01`,
      endDate: `${targetY}-12-31`,
      targetYear: targetY,
      targetMonth: null,
    };
  }

  if (preset === 'PREVIOUS_YEAR') {
    const targetY = (Number(year) || refYear) - 1;
    return {
      period: 'PREVIOUS_YEAR',
      label: `FY ${targetY}`,
      startDate: `${targetY}-01-01`,
      endDate: `${targetY}-12-31`,
      targetYear: targetY,
      targetMonth: null,
    };
  }

  if (preset === 'PREVIOUS_MONTH') {
    const prevDate = new Date(refYear, refMonth - 2, 1);
    const y = prevDate.getFullYear();
    const m = prevDate.getMonth() + 1;
    const mm = String(m).padStart(2, '0');
    const lastDay = String(getDaysInLocalMonth(y, m)).padStart(2, '0');
    return {
      period: 'PREVIOUS_MONTH',
      label: formatBillingMonthLabel(`${y}-${mm}`),
      startDate: `${y}-${mm}-01`,
      endDate: `${y}-${mm}-${lastDay}`,
      targetYear: y,
      targetMonth: m,
    };
  }

  // THIS_MONTH (or explicit month + year override)
  const targetY = Number(year) || refYear;
  const targetM =
    month !== undefined && month !== null && month !== ''
      ? Math.max(1, Math.min(12, Number(month) || refMonth))
      : refMonth;
  const mm = String(targetM).padStart(2, '0');
  const lastDay = String(getDaysInLocalMonth(targetY, targetM)).padStart(2, '0');

  return {
    period: 'THIS_MONTH',
    label: formatBillingMonthLabel(`${targetY}-${mm}`),
    startDate: `${targetY}-${mm}-01`,
    endDate: `${targetY}-${mm}-${lastDay}`,
    targetYear: targetY,
    targetMonth: targetM,
  };
}

function enumerateMonthKeys(startDate, endDate) {
  const sY = Number(startDate.slice(0, 4));
  const sM = Number(startDate.slice(5, 7));
  const eY = Number(endDate.slice(0, 4));
  const eM = Number(endDate.slice(5, 7));

  const keys = [];
  let cursor = new Date(sY, sM - 1, 1);
  const limit = new Date(eY, eM - 1, 1);

  while (cursor <= limit && keys.length < 36) {
    const y = cursor.getFullYear();
    const m = cursor.getMonth() + 1;
    const mm = String(m).padStart(2, '0');
    keys.push({
      billingMonth: `${y}-${mm}`,
      label: SHORT_MONTHS[m - 1],
      fullLabel: `${SHORT_MONTHS[m - 1]} ${y}`,
      year: y,
      month: m,
    });
    cursor = new Date(y, m, 1);
  }
  return keys;
}

/**
 * Computes exact SQLite-backed Financial Summary for any reporting period & optional property/flat scope.
 * Strictly separates earned rental income (from payment_transactions), expected/outstanding rent,
 * actual maintenance expenses (excluding estimated costs), and security deposits held as liabilities.
 */
export async function getFinancialSummary(options = {}) {
  const periodInfo = resolveReportPeriod(options);
  const { startDate, endDate } = periodInfo;
  const propertyId = String(options.propertyId || '').trim();
  const flatId = String(options.flatId || '').trim();
  const refDate = isValidISODate(options.referenceDate)
    ? options.referenceDate
    : formatLocalDateISO(new Date());

  const payConditions = [
    'date(pay.due_date) >= date(?)',
    'date(pay.due_date) <= date(?)',
    "UPPER(COALESCE(pay.status, '')) != 'CANCELLED'",
  ];
  const payParams = [startDate, endDate];
  if (propertyId) {
    payConditions.push('pay.property_id = ?');
    payParams.push(propertyId);
  }
  if (flatId) {
    payConditions.push('pay.flat_id = ?');
    payParams.push(flatId);
  }

  const txConditions = [
    'date(pt.payment_date) >= date(?)',
    'date(pt.payment_date) <= date(?)',
    "UPPER(COALESCE(pay.status, '')) != 'CANCELLED'",
  ];
  const txParams = [startDate, endDate];
  if (propertyId) {
    txConditions.push('pay.property_id = ?');
    txParams.push(propertyId);
  }
  if (flatId) {
    txConditions.push('pay.flat_id = ?');
    txParams.push(flatId);
  }

  const expConditions = [
    'date(me.payment_date) >= date(?)',
    'date(me.payment_date) <= date(?)',
  ];
  const expParams = [startDate, endDate];
  if (propertyId) {
    expConditions.push('me.property_id = ?');
    expParams.push(propertyId);
  }
  if (flatId) {
    expConditions.push('me.flat_id = ?');
    expParams.push(flatId);
  }

  const standaloneExpConditions = [
    'date(e.expense_date) >= date(?)',
    'date(e.expense_date) <= date(?)',
    `(e.maintenance_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me2
      WHERE me2.maintenance_request_id = e.maintenance_id
    ))`,
  ];
  const standaloneExpParams = [startDate, endDate];
  if (propertyId) {
    standaloneExpConditions.push('e.property_id = ?');
    standaloneExpParams.push(propertyId);
  }
  if (flatId) {
    standaloneExpConditions.push('e.flat_id = ?');
    standaloneExpParams.push(flatId);
  }

  const [
    rentRows,
    collectedAgg,
    expenseAgg,
    expenseCatRows,
    standaloneExpenseAgg,
    standaloneExpenseCatRows,
    allDeposits,
    periodDepositTxRows,
  ] = await Promise.all([
    executeQuery(
      `SELECT
         pay.*,
         t.full_name AS tenant_name,
         p.property_name,
         f.flat_number,
         COALESCE((
           SELECT SUM(pt.amount)
           FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
           WHERE pt.payment_id = pay.id
         ), 0) AS tx_paid_total
       FROM ${TABLE_NAMES.PAYMENTS} pay
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = pay.tenant_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
       WHERE ${payConditions.join(' AND ')}
       ORDER BY date(pay.due_date) ASC, t.full_name COLLATE NOCASE ASC;`,
      payParams
    ),
    queryFirst(
      `SELECT
         COALESCE(SUM(pt.amount), 0) AS total_collected,
         COUNT(DISTINCT pt.id) AS payment_count
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
       WHERE ${txConditions.join(' AND ')};`,
      txParams
    ),
    queryFirst(
      `SELECT
         COALESCE(SUM(me.amount), 0) AS total_expenses,
         COUNT(DISTINCT me.id) AS expense_count
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       WHERE ${expConditions.join(' AND ')};`,
      expParams
    ),
    executeQuery(
      `SELECT
         COALESCE(NULLIF(TRIM(m.category), ''), 'General Maintenance') AS category,
         COALESCE(SUM(me.amount), 0) AS total_amount,
         COUNT(DISTINCT me.id) AS expense_count
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       INNER JOIN ${TABLE_NAMES.MAINTENANCE} m ON m.id = me.maintenance_request_id
       WHERE ${expConditions.join(' AND ')}
       GROUP BY COALESCE(NULLIF(TRIM(m.category), ''), 'General Maintenance')
       ORDER BY total_amount DESC, category ASC;`,
      expParams
    ),
    queryFirst(
      `SELECT
         COALESCE(SUM(e.amount), 0) AS total_expenses,
         COUNT(DISTINCT e.id) AS expense_count
       FROM ${TABLE_NAMES.EXPENSES} e
       WHERE ${standaloneExpConditions.join(' AND ')};`,
      standaloneExpParams
    ),
    executeQuery(
      `SELECT
         COALESCE(NULLIF(TRIM(e.category), ''), 'Other') AS category,
         COALESCE(SUM(e.amount), 0) AS total_amount,
         COUNT(DISTINCT e.id) AS expense_count
       FROM ${TABLE_NAMES.EXPENSES} e
       WHERE ${standaloneExpConditions.join(' AND ')}
       GROUP BY COALESCE(NULLIF(TRIM(e.category), ''), 'Other')
       ORDER BY total_amount DESC, category ASC;`,
      standaloneExpParams
    ),
    getAllDeposits(),
    executeQuery(
      `SELECT
         dt.transaction_type,
         COALESCE(SUM(dt.amount), 0) AS total_amount
       FROM ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt
       INNER JOIN ${TABLE_NAMES.DEPOSITS} d ON d.id = dt.deposit_id
       INNER JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = d.agreement_id
       WHERE date(dt.transaction_date) >= date(?)
         AND date(dt.transaction_date) <= date(?)
         ${propertyId ? 'AND a.property_id = ?' : ''}
         ${flatId ? 'AND a.flat_id = ?' : ''}
       GROUP BY LOWER(dt.transaction_type);`,
      [
        startDate,
        endDate,
        ...(propertyId ? [propertyId] : []),
        ...(flatId ? [flatId] : []),
      ]
    ),
  ]);

  let expectedRent = 0;
  let outstandingRent = 0;
  let fullyPaidCount = 0;
  let partiallyPaidCount = 0;
  let unpaidCount = 0;
  let overdueCount = 0;

  const mappedRentRecords = rentRows.map((row) => {
    const expected = Math.max(0, roundCurrency(row.rent_due));
    const txPaid = roundCurrency(row.tx_paid_total);
    const paid = txPaid > 0 ? txPaid : roundCurrency(row.paid_amount);
    const computed = computeRentStatus(
      { expectedAmount: expected, paidAmount: paid, dueDate: row.due_date },
      refDate
    );

    expectedRent = roundCurrency(expectedRent + expected);
    outstandingRent = roundCurrency(outstandingRent + computed.outstandingBalance);

    if (computed.outstandingBalance <= 0) {
      fullyPaidCount += 1;
    } else if (paid > 0) {
      partiallyPaidCount += 1;
    } else {
      unpaidCount += 1;
    }
    if (computed.isOverdue) {
      overdueCount += 1;
    }

    return {
      id: row.id,
      tenantId: row.tenant_id,
      tenantName: row.tenant_name || '',
      propertyId: row.property_id,
      propertyName: row.property_name || '',
      flatId: row.flat_id,
      flatNumber: row.flat_number || '',
      billingMonth: row.billing_month || '',
      monthLabel: formatBillingMonthLabel(row.billing_month || ''),
      dueDate: row.due_date || '',
      expectedAmount: expected,
      paidAmount: paid,
      outstandingBalance: computed.outstandingBalance,
      status: computed.status,
      isOverdue: computed.isOverdue,
    };
  });

  const rentCollected = roundCurrency(collectedAgg?.total_collected);
  const rentPaymentsCount = Number(collectedAgg?.payment_count ?? 0) || 0;
  const maintenanceExpensesOnly = roundCurrency(expenseAgg?.total_expenses);
  const standaloneExpensesOnly = roundCurrency(standaloneExpenseAgg?.total_expenses);
  const maintenanceExpenses = roundCurrency(
    maintenanceExpensesOnly + standaloneExpensesOnly
  );
  const maintenanceExpenseCount =
    (Number(expenseAgg?.expense_count ?? 0) || 0) +
    (Number(standaloneExpenseAgg?.expense_count ?? 0) || 0);
  const netRentalIncome = roundCurrency(rentCollected - maintenanceExpenses);

  const mergedCategoryMap = new Map();
  for (const c of [...expenseCatRows, ...standaloneExpenseCatRows]) {
    const key = c.category || 'Other';
    const prev = mergedCategoryMap.get(key) || {
      category: key,
      totalAmount: 0,
      expenseCount: 0,
    };
    prev.totalAmount = roundCurrency(prev.totalAmount + roundCurrency(c.total_amount));
    prev.expenseCount += Number(c.expense_count ?? 0) || 0;
    mergedCategoryMap.set(key, prev);
  }
  const mergedExpenseCategories = Array.from(mergedCategoryMap.values()).sort(
    (a, b) => b.totalAmount - a.totalAmount || a.category.localeCompare(b.category)
  );

  const scopedDeposits = allDeposits.filter((dep) => {
    if (propertyId && dep.propertyId !== propertyId) return false;
    if (flatId && dep.flatId !== flatId) return false;
    return true;
  });

  const depositsSummary = scopedDeposits.reduce(
    (acc, dep) => {
      acc.totalCollected = roundCurrency(acc.totalCollected + dep.totalReceived);
      acc.currentlyHeld = roundCurrency(acc.currentlyHeld + dep.remainingBalance);
      acc.refundedTotal = roundCurrency(acc.refundedTotal + dep.totalRefunded);
      const leaseEnded = ['Expired', 'Terminated'].includes(dep.agreementStatus);
      if (dep.remainingBalance > 0 && leaseEnded) {
        acc.pendingRefundsAmount = roundCurrency(
          acc.pendingRefundsAmount + dep.remainingBalance
        );
        acc.pendingRefundsCount += 1;
      }
      return acc;
    },
    {
      totalCollected: 0,
      currentlyHeld: 0,
      refundedTotal: 0,
      pendingRefundsAmount: 0,
      pendingRefundsCount: 0,
    }
  );

  let depositsCollectedInPeriod = 0;
  let depositsRefundedInPeriod = 0;
  for (const row of periodDepositTxRows) {
    const t = String(row.transaction_type || '').toLowerCase();
    if (t === 'received') {
      depositsCollectedInPeriod = roundCurrency(row.total_amount);
    } else if (t === 'refund') {
      depositsRefundedInPeriod = roundCurrency(row.total_amount);
    }
  }

  return {
    periodInfo,
    expectedRent,
    rentCollected,
    outstandingRent,
    maintenanceExpenses,
    totalExpenses: maintenanceExpenses,
    maintenanceExpensesOnly,
    standaloneExpenses: standaloneExpensesOnly,
    netRentalIncome,
    rentPaymentsCount,
    rentRecordsCount: mappedRentRecords.length,
    fullyPaidCount,
    partiallyPaidCount,
    unpaidCount,
    overdueCount,
    maintenanceExpenseCount,
    expenseCategories: mergedExpenseCategories,
    securityDeposits: {
      ...depositsSummary,
      collectedInPeriod: depositsCollectedInPeriod,
      refundedInPeriod: depositsRefundedInPeriod,
      tenantWiseDeposits: scopedDeposits,
    },
    rentRecords: mappedRentRecords,
    outstandingRecords: mappedRentRecords.filter((r) => r.outstandingBalance > 0),
  };
}

/**
 * Generates chronological monthly breakdown (expected rent, actual collections, outstanding rent,
 * maintenance expenses, net rental income, separate deposits) for a month list or full calendar year.
 */
export async function getMonthlyTrendAnalytics({
  startDate,
  endDate,
  year,
  propertyId = '',
  flatId = '',
} = {}) {
  let effectiveStart = startDate;
  let effectiveEnd = endDate;

  if (year && (!effectiveStart || !effectiveEnd)) {
    effectiveStart = `${year}-01-01`;
    effectiveEnd = `${year}-12-31`;
  } else if (!effectiveStart || !effectiveEnd) {
    const now = new Date();
    const startCursor = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const sY = startCursor.getFullYear();
    const sM = String(startCursor.getMonth() + 1).padStart(2, '0');
    const eY = now.getFullYear();
    const eM = String(now.getMonth() + 1).padStart(2, '0');
    const lastDay = String(getDaysInLocalMonth(eY, Number(eM))).padStart(2, '0');
    effectiveStart = `${sY}-${sM}-01`;
    effectiveEnd = `${eY}-${eM}-${lastDay}`;
  }

  const buckets = enumerateMonthKeys(effectiveStart, effectiveEnd);
  const propClausePay = propertyId ? 'AND pay.property_id = ?' : '';
  const flatClausePay = flatId ? 'AND pay.flat_id = ?' : '';
  const propClauseExp = propertyId ? 'AND me.property_id = ?' : '';
  const flatClauseExp = flatId ? 'AND me.flat_id = ?' : '';
  const propClauseStdExp = propertyId ? 'AND e.property_id = ?' : '';
  const flatClauseStdExp = flatId ? 'AND e.flat_id = ?' : '';
  const scopeParams = [
    ...(propertyId ? [propertyId] : []),
    ...(flatId ? [flatId] : []),
  ];

  const [
    rentMonthlyRows,
    collectedMonthlyRows,
    expenseMonthlyRows,
    standaloneExpenseMonthlyRows,
    depositMonthlyRows,
  ] = await Promise.all([
      executeQuery(
        `SELECT
           substr(pay.due_date, 1, 7) AS ym,
           COALESCE(SUM(pay.rent_due), 0) AS expected_total,
           COALESCE(SUM(
             CASE
               WHEN (pay.rent_due - COALESCE((
                 SELECT SUM(pt.amount)
                 FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
                 WHERE pt.payment_id = pay.id
               ), pay.paid_amount, 0)) > 0
               THEN (pay.rent_due - COALESCE((
                 SELECT SUM(pt.amount)
                 FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
                 WHERE pt.payment_id = pay.id
               ), pay.paid_amount, 0))
               ELSE 0
             END
           ), 0) AS outstanding_total
         FROM ${TABLE_NAMES.PAYMENTS} pay
         WHERE date(pay.due_date) >= date(?)
           AND date(pay.due_date) <= date(?)
           AND UPPER(COALESCE(pay.status, '')) != 'CANCELLED'
           ${propClausePay}
           ${flatClausePay}
         GROUP BY substr(pay.due_date, 1, 7);`,
        [effectiveStart, effectiveEnd, ...scopeParams]
      ),
      executeQuery(
        `SELECT
           substr(pt.payment_date, 1, 7) AS ym,
           COALESCE(SUM(pt.amount), 0) AS collected_total
         FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
         INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
         WHERE date(pt.payment_date) >= date(?)
           AND date(pt.payment_date) <= date(?)
           AND UPPER(COALESCE(pay.status, '')) != 'CANCELLED'
           ${propClausePay}
           ${flatClausePay}
         GROUP BY substr(pt.payment_date, 1, 7);`,
        [effectiveStart, effectiveEnd, ...scopeParams]
      ),
      executeQuery(
        `SELECT
           substr(me.payment_date, 1, 7) AS ym,
           COALESCE(SUM(me.amount), 0) AS expense_total
         FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
         WHERE date(me.payment_date) >= date(?)
           AND date(me.payment_date) <= date(?)
           ${propClauseExp}
           ${flatClauseExp}
         GROUP BY substr(me.payment_date, 1, 7);`,
        [effectiveStart, effectiveEnd, ...scopeParams]
      ),
      executeQuery(
        `SELECT
           substr(e.expense_date, 1, 7) AS ym,
           COALESCE(SUM(e.amount), 0) AS expense_total
         FROM ${TABLE_NAMES.EXPENSES} e
         WHERE (e.maintenance_id IS NULL OR NOT EXISTS (
             SELECT 1 FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me2
             WHERE me2.maintenance_request_id = e.maintenance_id
           ))
           AND date(e.expense_date) >= date(?)
           AND date(e.expense_date) <= date(?)
           ${propClauseStdExp}
           ${flatClauseStdExp}
         GROUP BY substr(e.expense_date, 1, 7);`,
        [effectiveStart, effectiveEnd, ...scopeParams]
      ),
      executeQuery(
        `SELECT
           substr(dt.transaction_date, 1, 7) AS ym,
           COALESCE(SUM(dt.amount), 0) AS deposit_received
         FROM ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt
         INNER JOIN ${TABLE_NAMES.DEPOSITS} d ON d.id = dt.deposit_id
         INNER JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = d.agreement_id
         WHERE LOWER(dt.transaction_type) = 'received'
           AND date(dt.transaction_date) >= date(?)
           AND date(dt.transaction_date) <= date(?)
           ${propertyId ? 'AND a.property_id = ?' : ''}
           ${flatId ? 'AND a.flat_id = ?' : ''}
         GROUP BY substr(dt.transaction_date, 1, 7);`,
        [effectiveStart, effectiveEnd, ...scopeParams]
      ),
    ]);

  const rentMap = new Map(rentMonthlyRows.map((r) => [r.ym, r]));
  const collectedMap = new Map(collectedMonthlyRows.map((r) => [r.ym, r]));
  const expMap = new Map(expenseMonthlyRows.map((r) => [r.ym, r]));
  const stdExpMap = new Map(standaloneExpenseMonthlyRows.map((r) => [r.ym, r]));
  const depMap = new Map(depositMonthlyRows.map((r) => [r.ym, r]));

  return buckets.map((bucket) => {
    const r = rentMap.get(bucket.billingMonth);
    const c = collectedMap.get(bucket.billingMonth);
    const e = expMap.get(bucket.billingMonth);
    const se = stdExpMap.get(bucket.billingMonth);
    const d = depMap.get(bucket.billingMonth);

    const expectedRent = roundCurrency(r?.expected_total);
    const outstandingRent = roundCurrency(r?.outstanding_total);
    const rentCollected = roundCurrency(c?.collected_total);
    const maintenanceExpenses = roundCurrency(
      roundCurrency(e?.expense_total) + roundCurrency(se?.expense_total)
    );
    const netRentalIncome = roundCurrency(rentCollected - maintenanceExpenses);
    const depositsCollectedSeparately = roundCurrency(d?.deposit_received);

    return {
      ...bucket,
      expectedRent,
      rentCollected,
      outstandingRent,
      maintenanceExpenses,
      totalExpenses: maintenanceExpenses,
      netRentalIncome,
      depositsCollectedSeparately,
    };
  });
}

/**
 * Generates an annual financial report with January–December monthly breakdown for a target year.
 */
export async function getYearlyFinancialReport({
  year,
  propertyId = '',
  flatId = '',
  referenceDate = formatLocalDateISO(new Date()),
} = {}) {
  const refStr = isValidISODate(referenceDate)
    ? referenceDate
    : formatLocalDateISO(new Date());
  const targetYear = Number(year) || Number(refStr.slice(0, 4));
  const startDate = `${targetYear}-01-01`;
  const endDate = `${targetYear}-12-31`;

  const [summary, monthlyBreakdown, yearRows] = await Promise.all([
    getFinancialSummary({
      period: 'CUSTOM',
      startDate,
      endDate,
      propertyId,
      flatId,
      referenceDate: refStr,
    }),
    getMonthlyTrendAnalytics({
      year: targetYear,
      propertyId,
      flatId,
    }),
    executeQuery(`
      SELECT DISTINCT substr(payment_date, 1, 4) AS y FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS}
      UNION
      SELECT DISTINCT substr(due_date, 1, 4) AS y FROM ${TABLE_NAMES.PAYMENTS}
      UNION
      SELECT DISTINCT substr(payment_date, 1, 4) AS y FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES}
      UNION
      SELECT DISTINCT substr(expense_date, 1, 4) AS y FROM ${TABLE_NAMES.EXPENSES}
    `),
  ]);

  const currentY = Number(refStr.slice(0, 4));
  const yearSet = new Set([String(currentY), String(currentY - 1), String(targetYear)]);
  for (const r of yearRows) {
    if (r?.y && /^\d{4}$/.test(r.y)) {
      yearSet.add(r.y);
    }
  }
  const availableYears = Array.from(yearSet).sort((a, b) => Number(b) - Number(a));

  return {
    year: targetYear,
    availableYears,
    annualExpectedRent: summary.expectedRent,
    annualRentCollected: summary.rentCollected,
    annualOutstandingRent: summary.outstandingRent,
    annualMaintenanceExpenses: summary.maintenanceExpenses,
    annualNetRentalIncome: summary.netRentalIncome,
    securityDepositsHeld: summary.securityDeposits.currentlyHeld,
    rentPaymentsCount: summary.rentPaymentsCount,
    maintenanceExpenseCount: summary.maintenanceExpenseCount,
    monthlyBreakdown,
  };
}

/**
 * Generates Property-wise Financial Performance analytics for a reporting period.
 */
export async function getPropertyFinancialAnalytics(options = {}) {
  const { startDate, endDate } = resolveReportPeriod(options);
  const deposits = await getAllDeposits();

  const [
    propRows,
    rentAggRows,
    collectedAggRows,
    expenseAggRows,
    standaloneExpenseAggRows,
  ] = await Promise.all([
    executeQuery(
      `SELECT
         p.*,
         COUNT(DISTINCT f.id) AS added_flats,
         COALESCE(SUM(CASE WHEN ta.id IS NOT NULL THEN 1 ELSE 0 END), 0) AS occupied_flats,
         COALESCE(SUM(CASE WHEN ta.id IS NULL AND LOWER(COALESCE(f.status, 'vacant')) IN ('vacant', 'occupied') THEN 1 ELSE 0 END), 0) AS vacant_flats
       FROM ${TABLE_NAMES.PROPERTIES} p
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.property_id = p.id
       LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta ON ta.flat_id = f.id AND LOWER(ta.status) = 'active'
       GROUP BY p.id
       ORDER BY LOWER(p.property_name) ASC;`
    ),
    executeQuery(
      `SELECT
         pay.property_id,
         COALESCE(SUM(pay.rent_due), 0) AS expected_rent,
         COALESCE(SUM(
           CASE
             WHEN (pay.rent_due - COALESCE((
               SELECT SUM(pt.amount)
               FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
               WHERE pt.payment_id = pay.id
             ), pay.paid_amount, 0)) > 0
             THEN (pay.rent_due - COALESCE((
               SELECT SUM(pt.amount)
               FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
               WHERE pt.payment_id = pay.id
             ), pay.paid_amount, 0))
             ELSE 0
           END
         ), 0) AS outstanding_rent
       FROM ${TABLE_NAMES.PAYMENTS} pay
       WHERE date(pay.due_date) >= date(?)
         AND date(pay.due_date) <= date(?)
         AND UPPER(COALESCE(pay.status, '')) != 'CANCELLED'
       GROUP BY pay.property_id;`,
      [startDate, endDate]
    ),
    executeQuery(
      `SELECT
         pay.property_id,
         COALESCE(SUM(pt.amount), 0) AS collected_rent,
         COUNT(DISTINCT pt.id) AS payment_count
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
       WHERE date(pt.payment_date) >= date(?)
         AND date(pt.payment_date) <= date(?)
         AND UPPER(COALESCE(pay.status, '')) != 'CANCELLED'
       GROUP BY pay.property_id;`,
      [startDate, endDate]
    ),
    executeQuery(
      `SELECT
         me.property_id,
         COALESCE(SUM(me.amount), 0) AS maintenance_expenses
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       WHERE date(me.payment_date) >= date(?)
         AND date(me.payment_date) <= date(?)
       GROUP BY me.property_id;`,
      [startDate, endDate]
    ),
    executeQuery(
      `SELECT
         e.property_id,
         COALESCE(SUM(e.amount), 0) AS standalone_expenses
       FROM ${TABLE_NAMES.EXPENSES} e
       WHERE (e.maintenance_id IS NULL OR NOT EXISTS (
           SELECT 1 FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me2
           WHERE me2.maintenance_request_id = e.maintenance_id
         ))
         AND date(e.expense_date) >= date(?)
         AND date(e.expense_date) <= date(?)
       GROUP BY e.property_id;`,
      [startDate, endDate]
    ),
  ]);

  const rentMap = new Map(rentAggRows.map((r) => [r.property_id, r]));
  const collectedMap = new Map(collectedAggRows.map((r) => [r.property_id, r]));
  const expMap = new Map(expenseAggRows.map((r) => [r.property_id, r]));

  const depositMap = new Map();
  for (const dep of deposits) {
    depositMap.set(
      dep.propertyId,
      roundCurrency((depositMap.get(dep.propertyId) || 0) + dep.remainingBalance)
    );
  }

  return propRows.map((prop) => {
    const rentAgg = rentMap.get(prop.id);
    const colAgg = collectedMap.get(prop.id);
    const expAgg = expMap.get(prop.id);

    const addedFlats = Number(prop.added_flats ?? 0) || 0;
    const configuredFlats = Number(prop.total_flats ?? 0) || 0;
    const totalFlats = addedFlats > 0 ? addedFlats : configuredFlats;
    const occupiedFlats = Number(prop.occupied_flats ?? 0) || 0;
    const vacantFlats = Number(prop.vacant_flats ?? 0) || Math.max(0, totalFlats - occupiedFlats);

    const expectedRent = roundCurrency(rentAgg?.expected_rent);
    const outstandingRent = roundCurrency(rentAgg?.outstanding_rent);
    const rentCollected = roundCurrency(colAgg?.collected_rent);
    const maintOnly = roundCurrency(expAgg?.maintenance_expenses);
    const stdAgg = standaloneExpenseAggRows.find((r) => r.property_id === prop.id);
    const stdOnly = roundCurrency(stdAgg?.standalone_expenses);
    const maintenanceExpenses = roundCurrency(maintOnly + stdOnly);
    const netRentalIncome = roundCurrency(rentCollected - maintenanceExpenses);

    return {
      propertyId: prop.id,
      propertyName: prop.property_name || '',
      propertyType: prop.property_type || 'Property',
      totalFlats,
      occupiedFlats,
      vacantFlats,
      expectedRent,
      rentCollected,
      outstandingRent,
      maintenanceExpenses,
      totalExpenses: maintenanceExpenses,
      standaloneExpenses: stdOnly,
      netRentalIncome,
      paymentCount: Number(colAgg?.payment_count ?? 0) || 0,
      depositsHeldSeparately: depositMap.get(prop.id) || 0,
    };
  });
}

/**
 * Generates Flat-wise Financial Analytics with tenant association, rent history, and expenses.
 */
export async function getFlatFinancialAnalytics(options = {}) {
  const { startDate, endDate } = resolveReportPeriod(options);
  const propertyId = String(options.propertyId || '').trim();
  const propClause = propertyId ? 'WHERE f.property_id = ?' : '';
  const propParams = propertyId ? [propertyId] : [];

  const [
    flatRows,
    rentAggRows,
    collectedAggRows,
    expenseAggRows,
    standaloneFlatExpenseAggRows,
    recentTxRows,
  ] = await Promise.all([
      executeQuery(
        `SELECT
           f.*,
           p.property_name,
           ta.tenant_id AS active_tenant_id,
           ta.monthly_rent AS assigned_monthly_rent,
           t.full_name AS current_tenant_name
         FROM ${TABLE_NAMES.FLATS} f
         INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = f.property_id
         LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta ON ta.flat_id = f.id AND LOWER(ta.status) = 'active'
         LEFT JOIN ${TABLE_NAMES.TENANTS} t ON t.id = ta.tenant_id
         ${propClause}
         ORDER BY LOWER(p.property_name) ASC, LOWER(f.flat_number) ASC;`,
        propParams
      ),
      executeQuery(
        `SELECT
           pay.flat_id,
           COALESCE(SUM(pay.rent_due), 0) AS expected_rent,
           COALESCE(SUM(
             CASE
               WHEN (pay.rent_due - COALESCE((
                 SELECT SUM(pt.amount)
                 FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
                 WHERE pt.payment_id = pay.id
               ), pay.paid_amount, 0)) > 0
               THEN (pay.rent_due - COALESCE((
                 SELECT SUM(pt.amount)
                 FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
                 WHERE pt.payment_id = pay.id
               ), pay.paid_amount, 0))
               ELSE 0
             END
           ), 0) AS outstanding_rent
         FROM ${TABLE_NAMES.PAYMENTS} pay
         WHERE date(pay.due_date) >= date(?)
           AND date(pay.due_date) <= date(?)
           AND UPPER(COALESCE(pay.status, '')) != 'CANCELLED'
           ${propertyId ? 'AND pay.property_id = ?' : ''}
         GROUP BY pay.flat_id;`,
        [startDate, endDate, ...propParams]
      ),
      executeQuery(
        `SELECT
           pay.flat_id,
           COALESCE(SUM(pt.amount), 0) AS collected_rent,
           COUNT(DISTINCT pt.id) AS payment_count
         FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
         INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
         WHERE date(pt.payment_date) >= date(?)
           AND date(pt.payment_date) <= date(?)
           AND UPPER(COALESCE(pay.status, '')) != 'CANCELLED'
           ${propertyId ? 'AND pay.property_id = ?' : ''}
         GROUP BY pay.flat_id;`,
        [startDate, endDate, ...propParams]
      ),
      executeQuery(
        `SELECT
           me.flat_id,
           COALESCE(SUM(me.amount), 0) AS maintenance_expenses
         FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
         WHERE me.flat_id IS NOT NULL
           AND date(me.payment_date) >= date(?)
           AND date(me.payment_date) <= date(?)
           ${propertyId ? 'AND me.property_id = ?' : ''}
         GROUP BY me.flat_id;`,
        [startDate, endDate, ...propParams]
      ),
      executeQuery(
        `SELECT
           e.flat_id,
           COALESCE(SUM(e.amount), 0) AS standalone_expenses
         FROM ${TABLE_NAMES.EXPENSES} e
         WHERE e.flat_id IS NOT NULL
           AND (e.maintenance_id IS NULL OR NOT EXISTS (
             SELECT 1 FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me2
             WHERE me2.maintenance_request_id = e.maintenance_id
           ))
           AND date(e.expense_date) >= date(?)
           AND date(e.expense_date) <= date(?)
           ${propertyId ? 'AND e.property_id = ?' : ''}
         GROUP BY e.flat_id;`,
        [startDate, endDate, ...propParams]
      ),
      executeQuery(
        `SELECT
           pt.id,
           pt.payment_id,
           pt.amount,
           pt.payment_date,
           pt.payment_method,
           pt.receipt_number,
           pay.flat_id,
           pay.billing_month,
           t.full_name AS tenant_name
         FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
         INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
         INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = COALESCE(pt.tenant_id, pay.tenant_id)
         WHERE date(pt.payment_date) >= date(?)
           AND date(pt.payment_date) <= date(?)
           ${propertyId ? 'AND pay.property_id = ?' : ''}
         ORDER BY date(pt.payment_date) DESC, datetime(pt.created_at) DESC;`,
        [startDate, endDate, ...propParams]
      ),
    ]);

  const rentMap = new Map(rentAggRows.map((r) => [r.flat_id, r]));
  const collectedMap = new Map(collectedAggRows.map((r) => [r.flat_id, r]));
  const expMap = new Map(expenseAggRows.map((r) => [r.flat_id, r]));
  const stdExpMap = new Map(standaloneFlatExpenseAggRows.map((r) => [r.flat_id, r]));
  const txByFlat = new Map();

  for (const tx of recentTxRows) {
    if (!txByFlat.has(tx.flat_id)) txByFlat.set(tx.flat_id, []);
    txByFlat.get(tx.flat_id).push({
      id: tx.id,
      rentRecordId: tx.payment_id,
      amount: roundCurrency(tx.amount),
      paymentDate: tx.payment_date,
      paymentMethod: tx.payment_method,
      receiptNumber: tx.receipt_number || '',
      billingMonth: tx.billing_month,
      tenantName: tx.tenant_name || '',
    });
  }

  return flatRows.map((flat) => {
    const r = rentMap.get(flat.id);
    const c = collectedMap.get(flat.id);
    const e = expMap.get(flat.id);
    const txs = txByFlat.get(flat.id) || [];

    const monthlyRent = roundCurrency(flat.assigned_monthly_rent || flat.monthly_rent);
    const expectedRent = roundCurrency(r?.expected_rent);
    const outstandingRent = roundCurrency(r?.outstanding_rent);
    const rentCollected = roundCurrency(c?.collected_rent);
    const maintOnly = roundCurrency(e?.maintenance_expenses);
    const stdOnly = roundCurrency(stdExpMap.get(flat.id)?.standalone_expenses);
    const maintenanceExpenses = roundCurrency(maintOnly + stdOnly);
    const netRentalIncome = roundCurrency(rentCollected - maintenanceExpenses);

    return {
      flatId: flat.id,
      flatNumber: flat.flat_number || '',
      propertyId: flat.property_id,
      propertyName: flat.property_name || '',
      tenantId: flat.active_tenant_id || '',
      currentTenant: flat.current_tenant_name || '',
      monthlyRent,
      expectedRent,
      rentCollected,
      outstandingRent,
      maintenanceExpenses,
      totalExpenses: maintenanceExpenses,
      standaloneExpenses: stdOnly,
      netRentalIncome,
      paymentHistoryCount: Number(c?.payment_count ?? txs.length) || 0,
      paymentHistory: txs,
    };
  });
}

/**
 * Fetches unified SQLite financial report dataset powering Dashboard, Charts, PDF, and CSV exports
 * so every output reflects identical verified figures.
 */
export async function getComprehensiveFinancialReportData(options = {}) {
  const periodInfo = resolveReportPeriod(options);
  const propertyId = String(options.propertyId || '').trim();
  const flatId = String(options.flatId || '').trim();

  const trendStart =
    periodInfo.period === 'THIS_MONTH' || periodInfo.period === 'PREVIOUS_MONTH'
      ? undefined
      : periodInfo.startDate;
  const trendEnd =
    periodInfo.period === 'THIS_MONTH' || periodInfo.period === 'PREVIOUS_MONTH'
      ? undefined
      : periodInfo.endDate;

  const [
    landlordRow,
    summary,
    monthlyTrend,
    yearlyReport,
    propertyAnalytics,
    flatAnalytics,
    maintenanceExpenseRows,
    rentTransactions,
    tenantDirectoryRows,
  ] = await Promise.all([
    queryFirst(
      `SELECT * FROM ${TABLE_NAMES.LANDLORD_PROFILE} ORDER BY datetime(updated_at) DESC LIMIT 1;`
    ),
    getFinancialSummary({
      period: 'CUSTOM',
      startDate: periodInfo.startDate,
      endDate: periodInfo.endDate,
      propertyId,
      flatId,
      referenceDate: options.referenceDate,
    }),
    getMonthlyTrendAnalytics({
      startDate: trendStart,
      endDate: trendEnd,
      year:
        periodInfo.period === 'THIS_YEAR' || periodInfo.period === 'PREVIOUS_YEAR'
          ? periodInfo.targetYear
          : undefined,
      propertyId,
      flatId,
    }),
    getYearlyFinancialReport({
      year: periodInfo.targetYear,
      propertyId,
      flatId,
      referenceDate: options.referenceDate,
    }),
    getPropertyFinancialAnalytics({
      period: 'CUSTOM',
      startDate: periodInfo.startDate,
      endDate: periodInfo.endDate,
    }),
    getFlatFinancialAnalytics({
      period: 'CUSTOM',
      startDate: periodInfo.startDate,
      endDate: periodInfo.endDate,
      propertyId,
    }),
    executeQuery(
      `SELECT
         me.*,
         m.title AS request_title,
         COALESCE(NULLIF(TRIM(m.category), ''), 'General Maintenance') AS category,
         p.property_name,
         f.flat_number
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       INNER JOIN ${TABLE_NAMES.MAINTENANCE} m ON m.id = me.maintenance_request_id
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = me.property_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = me.flat_id
       WHERE date(me.payment_date) >= date(?)
         AND date(me.payment_date) <= date(?)
         ${propertyId ? 'AND me.property_id = ?' : ''}
         ${flatId ? 'AND me.flat_id = ?' : ''}
       ORDER BY date(me.payment_date) DESC, datetime(me.created_at) DESC;`,
      [
        periodInfo.startDate,
        periodInfo.endDate,
        ...(propertyId ? [propertyId] : []),
        ...(flatId ? [flatId] : []),
      ]
    ),
    executeQuery(
      `SELECT
         pt.*,
         pay.billing_month,
         pay.rent_due,
         pay.due_date,
         t.full_name AS tenant_name,
         p.property_name,
         f.flat_number
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
       INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = COALESCE(pt.tenant_id, pay.tenant_id)
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = pay.property_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = pay.flat_id
       WHERE date(pt.payment_date) >= date(?)
         AND date(pt.payment_date) <= date(?)
         AND UPPER(COALESCE(pay.status, '')) != 'CANCELLED'
         ${propertyId ? 'AND pay.property_id = ?' : ''}
         ${flatId ? 'AND pay.flat_id = ?' : ''}
       ORDER BY date(pt.payment_date) DESC, datetime(pt.created_at) DESC;`,
      [
        periodInfo.startDate,
        periodInfo.endDate,
        ...(propertyId ? [propertyId] : []),
        ...(flatId ? [flatId] : []),
      ]
    ),
    executeQuery(
      `SELECT
         t.id,
         t.full_name,
         t.phone,
         t.email,
         t.joining_date,
         t.status,
         ta.monthly_rent,
         ta.security_deposit,
         p.property_name,
         f.flat_number
       FROM ${TABLE_NAMES.TENANTS} t
       LEFT JOIN ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
         ON ta.tenant_id = t.id AND LOWER(COALESCE(ta.status, '')) = 'active'
       LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = ta.property_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = ta.flat_id
       ORDER BY LOWER(t.full_name) ASC;`
    ),
  ]);

  const scopedPropertyAnalytics = propertyId
    ? propertyAnalytics.filter((p) => p.propertyId === propertyId)
    : propertyAnalytics;

  return {
    periodInfo,
    landlordProfile: landlordRow
      ? {
          fullName: landlordRow.full_name || landlordRow.business_name || 'RentRoost Landlord',
          businessName: landlordRow.business_name || '',
          businessAddress: landlordRow.business_address || '',
          businessPhone: landlordRow.business_phone || '',
          businessEmail: landlordRow.business_email || '',
          businessLogoUri: landlordRow.business_logo_uri || '',
          businessNotes: landlordRow.business_notes || '',
          documentDisplayName:
            landlordRow.business_name || landlordRow.full_name || 'RentRoost Landlord',
          phone: landlordRow.business_phone || landlordRow.phone || '',
          email: landlordRow.business_email || landlordRow.email || '',
          address: landlordRow.business_address || landlordRow.address || '',
        }
      : {
          fullName: 'RentRoost Landlord',
          businessName: '',
          businessAddress: '',
          businessPhone: '',
          businessEmail: '',
          businessLogoUri: '',
          businessNotes: '',
          documentDisplayName: 'RentRoost Landlord',
          phone: '',
          email: '',
          address: '',
        },
    summary,
    monthlyTrend,
    yearlyReport,
    propertyAnalytics: scopedPropertyAnalytics,
    allPropertyOptions: propertyAnalytics.map((p) => ({
      id: p.propertyId,
      name: p.propertyName,
    })),
    flatAnalytics,
    tenantDirectory: (tenantDirectoryRows || []).map((t) => ({
      id: t.id,
      fullName: t.full_name || '',
      phone: t.phone || '',
      email: t.email || '',
      joiningDate: t.joining_date || '',
      status: t.status || 'active',
      propertyName: t.property_name || 'Unassigned',
      flatNumber: t.flat_number || '-',
      monthlyRent: roundCurrency(t.monthly_rent || 0),
      securityDeposit: roundCurrency(t.security_deposit || 0),
    })),
    rentTransactions: rentTransactions.map((tx) => ({
      id: tx.id,
      rentRecordId: tx.payment_id,
      tenantName: tx.tenant_name || '',
      propertyName: tx.property_name || '',
      flatNumber: tx.flat_number || '',
      billingMonth: tx.billing_month || '',
      monthLabel: formatBillingMonthLabel(tx.billing_month || ''),
      amount: roundCurrency(tx.amount),
      paymentDate: tx.payment_date || '',
      paymentMethod: tx.payment_method || 'UPI',
      transactionReference: tx.transaction_reference || '',
      receiptNumber: tx.receipt_number || '',
    })),
    maintenanceExpenseRows: maintenanceExpenseRows.map((me) => ({
      id: me.id,
      maintenanceRequestId: me.maintenance_request_id,
      requestTitle: me.request_title || '',
      category: me.category || 'General Maintenance',
      propertyName: me.property_name || '',
      flatNumber: me.flat_number || '',
      amount: roundCurrency(me.amount),
      description: me.description || '',
      paymentDate: me.payment_date || '',
      paymentMethod: me.payment_method || 'Cash',
      vendorName: me.vendor_name || '',
    })),
  };
}
