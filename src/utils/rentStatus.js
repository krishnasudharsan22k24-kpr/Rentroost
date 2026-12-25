import { isValidISODate } from './validators';

function roundCurrency(value = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Returns today's calendar date formatted as YYYY-MM-DD (UTC ISO date prefix).
 */
export function getTodayISODate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Formats a Date object as local YYYY-MM-DD without UTC timezone drift.
 */
export function formatLocalDateISO(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    return getTodayISODate();
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Computes live rent payment status and outstanding balance using expected rent,
 * cumulative payments received, and calendar due date. Paid records are never marked overdue.
 */
export function computeRentStatus(
  { expectedAmount = 0, paidAmount = 0, dueDate = '' } = {},
  referenceDateStr = getTodayISODate()
) {
  const expected = Math.max(0, roundCurrency(expectedAmount));
  const paid = Math.max(0, roundCurrency(paidAmount));
  const outstanding = Math.max(0, roundCurrency(expected - paid));
  const hasPartialPayment = paid > 0 && outstanding > 0;

  if (outstanding <= 0) {
    return {
      status: 'Paid',
      dbStatus: 'paid',
      badgeLabel: 'PAID',
      badgeStatus: 'Paid',
      code: 'PAID',
      outstandingBalance: 0,
      isOverdue: false,
      hasPartialPayment: false,
    };
  }

  const dueStr = String(dueDate || '').trim();
  const refStr = String(referenceDateStr || getTodayISODate()).trim();
  const isOverdue = isValidISODate(dueStr) && isValidISODate(refStr) && refStr > dueStr;

  if (isOverdue) {
    return {
      status: 'Overdue',
      dbStatus: 'overdue',
      badgeLabel: 'OVERDUE',
      badgeStatus: 'Overdue',
      code: 'OVERDUE',
      outstandingBalance: outstanding,
      isOverdue: true,
      hasPartialPayment,
    };
  }

  if (hasPartialPayment) {
    return {
      status: 'Partial',
      dbStatus: 'partially paid',
      badgeLabel: 'PARTIAL',
      badgeStatus: 'Partial',
      code: 'PARTIAL',
      outstandingBalance: outstanding,
      isOverdue: false,
      hasPartialPayment: true,
    };
  }

  return {
    status: 'Unpaid',
    dbStatus: 'pending',
    badgeLabel: 'UNPAID',
    badgeStatus: 'Unpaid',
    code: 'UNPAID',
    outstandingBalance: outstanding,
    isOverdue: false,
    hasPartialPayment: false,
  };
}
