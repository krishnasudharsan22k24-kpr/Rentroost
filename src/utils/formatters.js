import { CURRENCY } from '../constants/appConfig';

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

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const DISPLAY_CURRENCIES = {
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', locale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', locale: 'en-IE' },
};

let activePrefs = {
  currencyCode: CURRENCY.code || 'INR',
  dateFormat: 'DD MMM YYYY',
};

/**
 * Updates active UI display formatting preferences without mutating stored DB values.
 */
export function setActiveFormattingPreferences({ currencyCode, dateFormat } = {}) {
  if (currencyCode && DISPLAY_CURRENCIES[currencyCode]) {
    activePrefs.currencyCode = currencyCode;
  }
  if (dateFormat) {
    activePrefs.dateFormat = dateFormat;
  }
}

export function getActiveFormattingPreferences() {
  return { ...activePrefs };
}

/**
 * Formats a numeric value using the active display currency symbol (INR ₹ default).
 * Note: Changing display currency symbol never alters or converts stored numeric values.
 */
export function formatINR(amount = 0) {
  const numeric = Number(amount);
  const safeAmount = Number.isFinite(numeric) ? Math.round(numeric) : 0;
  const isNegative = safeAmount < 0;
  const absValue = Math.abs(safeAmount);
  const activeCurrency = DISPLAY_CURRENCIES[activePrefs.currencyCode] || CURRENCY;

  try {
    const formatted = new Intl.NumberFormat(activeCurrency.locale, {
      maximumFractionDigits: 0,
    }).format(absValue);
    return `${isNegative ? '-' : ''}${activeCurrency.symbol}${formatted}`;
  } catch {
    const digits = String(absValue);
    if (digits.length <= 3) {
      return `${isNegative ? '-' : ''}${activeCurrency.symbol}${digits}`;
    }
    const lastThree = digits.slice(-3);
    const remaining = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    return `${isNegative ? '-' : ''}${activeCurrency.symbol}${remaining},${lastThree}`;
  }
}

/**
 * Formats a Date or ISO date string as a readable header date (e.g., "Tuesday, 22 Dec 2026").
 */
export function formatFullDate(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const weekday = WEEKDAYS[date.getDay()];
  const day = String(date.getDate()).padStart(2, '0');
  const month = SHORT_MONTHS[date.getMonth()];
  const year = date.getFullYear();
  return `${weekday}, ${day} ${month} ${year}`;
}

/**
 * Formats a Date or ISO date string as a compact date (e.g., "05 Dec 2026").
 */
export function formatShortDate(dateInput, formatOverride = '') {
  if (!dateInput) {
    return '—';
  }
  let date;
  if (dateInput instanceof Date) {
    date = dateInput;
  } else {
    const raw = String(dateInput).trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (isoMatch) {
      date = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    } else {
      date = new Date(raw);
    }
  }
  if (Number.isNaN(date.getTime())) {
    return String(dateInput);
  }
  const dayNum = date.getDate();
  const day = String(dayNum).padStart(2, '0');
  const monthNum = String(date.getMonth() + 1).padStart(2, '0');
  const monthShort = SHORT_MONTHS[date.getMonth()];
  const year = date.getFullYear();

  const fmt = formatOverride || activePrefs.dateFormat;
  if (fmt === 'DD/MM/YYYY') {
    return `${day}/${monthNum}/${year}`;
  }
  if (fmt === 'MM/DD/YYYY') {
    return `${monthNum}/${day}/${year}`;
  }
  if (fmt === 'YYYY-MM-DD') {
    return `${year}-${monthNum}-${day}`;
  }
  return `${day} ${monthShort} ${year}`;
}

/**
 * Formats a month/year label (e.g., "Dec 2026").
 */
export function formatMonthYear(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Formats a YYYY-MM billing month key into a human label (e.g., "Dec 2026").
 */
export function formatBillingMonthLabel(billingMonth = '') {
  const match = /^(\d{4})-(\d{2})$/.exec(String(billingMonth || '').trim());
  if (!match) {
    return billingMonth || '—';
  }
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) {
    return billingMonth;
  }
  return `${SHORT_MONTHS[monthIdx]} ${year}`;
}

/**
 * Builds a YYYY-MM billing month string from numeric year & 1-indexed month.
 */
export function getBillingMonthKey(year, month) {
  return `${Number(year)}-${String(Number(month)).padStart(2, '0')}`;
}

/**
 * Returns the last 6 calendar months ending with referenceDate, initialized with zero totals.
 */
export function getLastSixMonths(referenceDate = new Date()) {
  const base = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
  const months = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(safeBase.getFullYear(), safeBase.getMonth() - offset, 1);
    const monthIndex = d.getMonth();
    const year = d.getFullYear();
    const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    months.push({
      key,
      label: SHORT_MONTHS[monthIndex],
      fullLabel: `${SHORT_MONTHS[monthIndex]} ${year}`,
      amount: 0,
    });
  }

  return months;
}

/**
 * Safely computes collection percentage (0-100) from collected and expected INR totals.
 */
export function calculateCollectionRate(collected = 0, expected = 0) {
  const exp = Number(expected);
  const col = Number(collected);
  if (!Number.isFinite(exp) || exp <= 0 || !Number.isFinite(col) || col <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((col / exp) * 100));
}

/**
 * Builds the initial SQLite-ready zero-state dashboard model.
 */
export function createEmptyDashboardData(referenceDate = new Date()) {
  return {
    stats: {
      totalProperties: 0,
      totalFlats: 0,
      occupiedFlats: 0,
      vacantFlats: 0,
      activeTenants: 0,
      expectedRent: 0,
      collectedRent: 0,
      pendingRent: 0,
    },
    upcomingPayments: [],
    recentTransactions: [],
    monthlyCollections: getLastSixMonths(referenceDate),
  };
}
