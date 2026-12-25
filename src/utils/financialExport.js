import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatINR, formatShortDate } from './formatters';
import { formatLocalDateISO } from './rentStatus';

const REPORTS_DIR_NAME = 'reports';
const EXPORTS_DIR_NAME = 'exports';

export const CSV_REPORT_TYPES = [
  { key: 'rent_collection', label: 'Rent Collection Report' },
  { key: 'outstanding_rent', label: 'Outstanding Rent Report' },
  { key: 'maintenance_expenses', label: 'Maintenance Expense Report' },
  { key: 'property_wise', label: 'Property-Wise Report' },
  { key: 'monthly_report', label: 'Monthly Financial Report' },
  { key: 'yearly_report', label: 'Yearly Financial Report' },
  { key: 'tenant_list', label: 'Tenant Directory Export' },
  { key: 'property_list', label: 'Property Portfolio Export' },
];

function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes a single CSV field per RFC 4180, safely enclosing Indian comma currency values
 * and strings containing commas, quotes, or newlines.
 */
export function escapeCsvCell(value = '') {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvString(headers = [], rows = []) {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

function sanitizeFileSlug(value = 'rentroost_report') {
  const cleaned = String(value || 'rentroost_report')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'rentroost_report';
}

/**
 * Builds clean HTML markup for the printable RentRoost Financial Report PDF.
 */
export function buildFinancialReportHtml(reportData = {}) {
  const periodInfo = reportData.periodInfo || {
    label: 'Selected Period',
    startDate: '',
    endDate: '',
  };
  const landlord = reportData.landlordProfile || {};
  const summary = reportData.summary || {};
  const monthlyRows = Array.isArray(reportData.monthlyTrend)
    ? reportData.monthlyTrend
    : [];
  const propertyRows = Array.isArray(reportData.propertyAnalytics)
    ? reportData.propertyAnalytics
    : [];
  const flatRows = Array.isArray(reportData.flatAnalytics)
    ? reportData.flatAnalytics
    : [];
  const categories = Array.isArray(summary.expenseCategories)
    ? summary.expenseCategories
    : [];

  const generatedDate = formatShortDate(formatLocalDateISO(new Date()));
  const periodRangeText = periodInfo.startDate
    ? `${formatShortDate(periodInfo.startDate)} – ${formatShortDate(periodInfo.endDate)}`
    : periodInfo.label;

  const monthlyTableRows =
    monthlyRows.length > 0
      ? monthlyRows
          .map(
            (m) => `
          <tr>
            <td>${escapeHtml(m.fullLabel || m.label)}</td>
            <td class="num">${escapeHtml(formatINR(m.expectedRent))}</td>
            <td class="num pos">${escapeHtml(formatINR(m.rentCollected))}</td>
            <td class="num warn">${escapeHtml(formatINR(m.outstandingRent))}</td>
            <td class="num neg">${escapeHtml(formatINR(m.maintenanceExpenses))}</td>
            <td class="num bold">${escapeHtml(formatINR(m.netRentalIncome))}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="6" class="empty">No monthly financial entries in this period.</td></tr>`;

  const propertyTableRows =
    propertyRows.length > 0
      ? propertyRows
          .map(
            (p) => `
          <tr>
            <td>${escapeHtml(p.propertyName)}</td>
            <td class="num">${escapeHtml(`${p.occupiedFlats}/${p.totalFlats}`)}</td>
            <td class="num">${escapeHtml(formatINR(p.expectedRent))}</td>
            <td class="num pos">${escapeHtml(formatINR(p.rentCollected))}</td>
            <td class="num warn">${escapeHtml(formatINR(p.outstandingRent))}</td>
            <td class="num neg">${escapeHtml(formatINR(p.maintenanceExpenses))}</td>
            <td class="num bold">${escapeHtml(formatINR(p.netRentalIncome))}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="7" class="empty">No properties registered.</td></tr>`;

  const flatTableRows =
    flatRows.length > 0
      ? flatRows
          .map(
            (f) => `
          <tr>
            <td>${escapeHtml(f.propertyName)} • Flat ${escapeHtml(f.flatNumber)}</td>
            <td>${escapeHtml(f.currentTenant || 'Vacant')}</td>
            <td class="num">${escapeHtml(formatINR(f.monthlyRent))}</td>
            <td class="num pos">${escapeHtml(formatINR(f.rentCollected))}</td>
            <td class="num warn">${escapeHtml(formatINR(f.outstandingRent))}</td>
            <td class="num neg">${escapeHtml(formatINR(f.maintenanceExpenses))}</td>
            <td class="num bold">${escapeHtml(formatINR(f.netRentalIncome))}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="7" class="empty">No flat units recorded.</td></tr>`;

  const categoryRowsHtml =
    categories.length > 0
      ? categories
          .map(
            (c) => `
          <tr>
            <td>${escapeHtml(c.category)}</td>
            <td class="num">${escapeHtml(String(c.expenseCount))}</td>
            <td class="num neg">${escapeHtml(formatINR(c.totalAmount))}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="3" class="empty">No actual maintenance expenses recorded in this period.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    @page {
      margin: 24px 20px 36px 20px;
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-size: 10px;
        color: #64748B;
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1F2937;
      background: #FFFFFF;
      padding: 20px;
      font-size: 12px;
      line-height: 1.45;
    }
    .header {
      background: #142B4A;
      color: #FFFFFF;
      padding: 18px 20px;
      border-radius: 10px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 16px;
    }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.4px; }
    .subtitle { font-size: 11px; color: #A7F3D0; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; font-weight: 700; }
    .header-meta { text-align: right; font-size: 11px; color: #E2E8F0; }
    .header-meta .period { font-size: 13px; font-weight: 700; color: #FFFFFF; margin-bottom: 3px; }
    .landlord-bar {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #475569;
    }
    .kpi-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi {
      width: 32%;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 10px 12px;
      background: #FFFFFF;
    }
    .kpi.net { background: #F0FDF4; border-color: #BBF7D0; }
    .kpi.dep { background: #EFF6FF; border-color: #BFDBFE; }
    .kpi-label { font-size: 10px; color: #64748B; text-transform: uppercase; font-weight: 700; }
    .kpi-val { font-size: 16px; font-weight: 800; color: #142B4A; margin-top: 4px; }
    .formula-note {
      background: #F8FAFC;
      border-left: 3px solid #10B981;
      padding: 8px 12px;
      font-size: 11px;
      color: #475569;
      margin-bottom: 18px;
    }
    h2 {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: #142B4A;
      margin: 14px 0 8px 0;
      border-bottom: 1px solid #E2E8F0;
      padding-bottom: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
    }
    th {
      background: #F1F5F9;
      color: #142B4A;
      text-align: left;
      font-size: 10px;
      text-transform: uppercase;
      padding: 7px 8px;
      border-bottom: 1px solid #CBD5E1;
    }
    td {
      padding: 7px 8px;
      border-bottom: 1px solid #E2E8F0;
      font-size: 11px;
    }
    th.num, td.num { text-align: right; }
    td.pos { color: #16A34A; font-weight: 600; }
    td.warn { color: #B45309; font-weight: 600; }
    td.neg { color: #DC2626; font-weight: 600; }
    td.bold { color: #142B4A; font-weight: 700; }
    td.empty { text-align: center; color: #64748B; padding: 12px; }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #CBD5E1;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #64748B;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">RentRoost</div>
      <div class="subtitle">FINANCIAL REPORT &amp; INCOME ANALYTICS</div>
    </div>
    <div class="header-meta">
      <div class="period">${escapeHtml(periodInfo.label)}</div>
      <div>${escapeHtml(periodRangeText)}</div>
      <div>Generated: ${escapeHtml(generatedDate)}</div>
    </div>
  </div>

  <div class="landlord-bar">
    <div>
      <strong>${landlord.businessName ? 'Business / Landlord:' : 'Landlord:'}</strong> ${escapeHtml(landlord.documentDisplayName || landlord.businessName || landlord.fullName || 'RentRoost Landlord')}${landlord.businessName && landlord.fullName && landlord.businessName !== landlord.fullName ? ` (${escapeHtml(landlord.fullName)})` : ''}
      ${landlord.address ? `<div>${escapeHtml(landlord.address)}</div>` : ''}
    </div>
    <div>${escapeHtml(landlord.phone || '')}${landlord.email ? ` • ${escapeHtml(landlord.email)}` : ''}</div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Expected Rent</div>
      <div class="kpi-val">${escapeHtml(formatINR(summary.expectedRent || 0))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Actual Rent Collected</div>
      <div class="kpi-val" style="color:#16A34A">${escapeHtml(formatINR(summary.rentCollected || 0))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Outstanding Rent</div>
      <div class="kpi-val" style="color:#B45309">${escapeHtml(formatINR(summary.outstandingRent || 0))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Maintenance Expenses</div>
      <div class="kpi-val" style="color:#DC2626">${escapeHtml(formatINR(summary.maintenanceExpenses || 0))}</div>
    </div>
    <div class="kpi net">
      <div class="kpi-label">Net Rental Income</div>
      <div class="kpi-val">${escapeHtml(formatINR(summary.netRentalIncome || 0))}</div>
    </div>
    <div class="kpi dep">
      <div class="kpi-label">Security Deposits Held (Liability)</div>
      <div class="kpi-val">${escapeHtml(formatINR(summary.securityDeposits?.currentlyHeld || 0))}</div>
    </div>
  </div>

  <div class="formula-note">
    <strong>Accounting Note:</strong> Net Rental Income = Actual Rent Collected (${escapeHtml(formatINR(summary.rentCollected || 0))}) &minus; Actual Maintenance Expenses (${escapeHtml(formatINR(summary.maintenanceExpenses || 0))}). Security deposits held (${escapeHtml(formatINR(summary.securityDeposits?.currentlyHeld || 0))}) and unpaid/expected rent are kept strictly separate. Not a full business profit or tax statement.
  </div>

  <h2>Monthly Income &amp; Expenses</h2>
  <table>
    <thead>
      <tr>
        <th>Month</th>
        <th class="num">Expected Rent</th>
        <th class="num">Rent Collected</th>
        <th class="num">Outstanding</th>
        <th class="num">Maintenance Exp</th>
        <th class="num">Net Income</th>
      </tr>
    </thead>
    <tbody>${monthlyTableRows}</tbody>
  </table>

  <h2>Property-Wise Performance</h2>
  <table>
    <thead>
      <tr>
        <th>Property</th>
        <th class="num">Occupied</th>
        <th class="num">Expected</th>
        <th class="num">Collected</th>
        <th class="num">Outstanding</th>
        <th class="num">Maint. Exp</th>
        <th class="num">Net Income</th>
      </tr>
    </thead>
    <tbody>${propertyTableRows}</tbody>
  </table>

  <h2>Flat-Wise Financial Summary</h2>
  <table>
    <thead>
      <tr>
        <th>Unit</th>
        <th>Tenant</th>
        <th class="num">Monthly Rent</th>
        <th class="num">Collected</th>
        <th class="num">Outstanding</th>
        <th class="num">Maint. Exp</th>
        <th class="num">Net Income</th>
      </tr>
    </thead>
    <tbody>${flatTableRows}</tbody>
  </table>

  <h2>Maintenance Expense Categories (Actuals)</h2>
  <table>
    <thead>
      <tr>
        <th>Category</th>
        <th class="num">Entries</th>
        <th class="num">Actual Amount</th>
      </tr>
    </thead>
    <tbody>${categoryRowsHtml}</tbody>
  </table>

  <div class="footer">
    <div>Generated by RentRoost • Local SQLite Financial Ledger</div>
    <div>Period: ${escapeHtml(periodRangeText)}</div>
  </div>
</body>
</html>`;
}

/**
 * Generates and saves a RentRoost Financial Report PDF in persistent local storage.
 */
export async function generateFinancialReportPdf(reportData = {}) {
  const html = buildFinancialReportHtml(reportData);
  const printed = await Print.printToFileAsync({ html });
  if (!printed?.uri) {
    throw new Error('Unable to generate PDF financial report.');
  }

  const periodSlug = sanitizeFileSlug(
    `financial_report_${reportData.periodInfo?.startDate || 'period'}_${
      reportData.periodInfo?.endDate || Date.now()
    }`
  );
  const fileName = `${periodSlug}_${Date.now()}.pdf`;

  if (Platform.OS === 'web') {
    return { uri: printed.uri, fileName, html, size: null };
  }

  const dir = new Directory(Paths.document, REPORTS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }

  const sourceFile = new File(printed.uri);
  const destFile = new File(dir, fileName);
  await sourceFile.copy(destFile, { overwrite: true });

  if (!destFile.exists) {
    throw new Error('Saved financial PDF report could not be verified on device storage.');
  }

  const info = destFile.info();
  return {
    uri: destFile.uri,
    fileName,
    html,
    size: typeof info?.size === 'number' ? info.size : null,
  };
}

/**
 * Opens or shares a generated Financial Report PDF natively on Android.
 */
export async function shareOrOpenFinancialReportPdf(
  uri = '',
  { mode = 'share', dialogTitle = 'Share RentRoost Financial Report PDF' } = {}
) {
  if (!uri) {
    throw new Error('Financial report PDF URI is missing.');
  }

  if (mode === 'open') {
    try {
      const file = new File(uri);
      if (typeof file.canPreview === 'function') {
        const can = await file.canPreview({ mimeType: 'application/pdf' });
        if (can && typeof file.preview === 'function') {
          await file.preview({ title: dialogTitle, mimeType: 'application/pdf' });
          return { method: 'preview', uri };
        }
      }
    } catch {
      // Fallback to print/share
    }
    try {
      await Print.printAsync({ uri });
      return { method: 'print', uri };
    } catch {
      // Fallback to share sheet
    }
  }

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Native sharing is unavailable on this device.');
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });
  return { method: 'share', uri };
}

/**
 * Builds deterministic CSV strings matching in-app RentRoost financial figures verbatim.
 */
export function buildFinancialCsvReport(reportData = {}, reportType = 'rent_collection') {
  const periodInfo = reportData.periodInfo || {};
  const summary = reportData.summary || {};
  const yearly = reportData.yearlyReport || {};

  if (reportType === 'rent_collection') {
    const txs = Array.isArray(reportData.rentTransactions)
      ? reportData.rentTransactions
      : [];
    const rows = txs.map((tx) => [
      tx.paymentDate,
      tx.tenantName,
      tx.propertyName,
      tx.flatNumber,
      tx.monthLabel || tx.billingMonth,
      tx.paymentMethod,
      tx.receiptNumber || '',
      tx.transactionReference || '',
      formatINR(tx.amount),
    ]);
    rows.push([
      'TOTAL',
      `${txs.length} transaction(s)`,
      '',
      '',
      periodInfo.label || '',
      '',
      '',
      '',
      formatINR(summary.rentCollected || 0),
    ]);
    return {
      fileNamePrefix: 'rent_collection_report',
      csvContent: buildCsvString(
        [
          'Payment Date',
          'Tenant',
          'Property',
          'Flat',
          'Billing Month',
          'Payment Method',
          'Receipt Number',
          'Reference',
          'Amount Collected (INR)',
        ],
        rows
      ),
    };
  }

  if (reportType === 'outstanding_rent') {
    const recs = Array.isArray(summary.outstandingRecords)
      ? summary.outstandingRecords
      : [];
    const rows = recs.map((r) => [
      r.tenantName,
      r.propertyName,
      r.flatNumber,
      r.monthLabel || r.billingMonth,
      r.dueDate,
      r.status,
      formatINR(r.expectedAmount),
      formatINR(r.paidAmount),
      formatINR(r.outstandingBalance),
    ]);
    rows.push([
      'TOTAL OUTSTANDING',
      `${recs.length} record(s)`,
      '',
      periodInfo.label || '',
      '',
      '',
      formatINR(recs.reduce((s, r) => s + (Number(r.expectedAmount) || 0), 0)),
      formatINR(recs.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0)),
      formatINR(summary.outstandingRent || 0),
    ]);
    return {
      fileNamePrefix: 'outstanding_rent_report',
      csvContent: buildCsvString(
        [
          'Tenant',
          'Property',
          'Flat',
          'Billing Month',
          'Due Date',
          'Status',
          'Expected Rent (INR)',
          'Amount Paid (INR)',
          'Outstanding Balance (INR)',
        ],
        rows
      ),
    };
  }

  if (reportType === 'maintenance_expenses') {
    const exps = Array.isArray(reportData.maintenanceExpenseRows)
      ? reportData.maintenanceExpenseRows
      : [];
    const rows = exps.map((e) => [
      e.paymentDate,
      e.requestTitle,
      e.category,
      e.propertyName,
      e.flatNumber || 'Common Area',
      e.vendorName || '',
      e.paymentMethod,
      e.description,
      formatINR(e.amount),
    ]);
    rows.push([
      'TOTAL EXPENSES',
      `${exps.length} entry(s)`,
      '',
      '',
      '',
      '',
      '',
      periodInfo.label || '',
      formatINR(summary.maintenanceExpenses || 0),
    ]);
    return {
      fileNamePrefix: 'maintenance_expense_report',
      csvContent: buildCsvString(
        [
          'Payment Date',
          'Maintenance Request',
          'Category',
          'Property',
          'Flat',
          'Vendor / Technician',
          'Payment Method',
          'Description',
          'Actual Expense (INR)',
        ],
        rows
      ),
    };
  }

  if (reportType === 'property_wise') {
    const props = Array.isArray(reportData.propertyAnalytics)
      ? reportData.propertyAnalytics
      : [];
    const rows = props.map((p) => [
      p.propertyName,
      p.propertyType,
      p.totalFlats,
      p.occupiedFlats,
      p.vacantFlats,
      formatINR(p.expectedRent),
      formatINR(p.rentCollected),
      formatINR(p.outstandingRent),
      formatINR(p.maintenanceExpenses),
      formatINR(p.netRentalIncome),
      formatINR(p.depositsHeldSeparately),
    ]);
    rows.push([
      'PORTFOLIO TOTAL',
      '',
      props.reduce((s, p) => s + p.totalFlats, 0),
      props.reduce((s, p) => s + p.occupiedFlats, 0),
      props.reduce((s, p) => s + p.vacantFlats, 0),
      formatINR(summary.expectedRent || 0),
      formatINR(summary.rentCollected || 0),
      formatINR(summary.outstandingRent || 0),
      formatINR(summary.maintenanceExpenses || 0),
      formatINR(summary.netRentalIncome || 0),
      formatINR(summary.securityDeposits?.currentlyHeld || 0),
    ]);
    return {
      fileNamePrefix: 'property_wise_financial_report',
      csvContent: buildCsvString(
        [
          'Property Name',
          'Type',
          'Total Flats',
          'Occupied Flats',
          'Vacant Flats',
          'Expected Rent (INR)',
          'Rent Collected (INR)',
          'Outstanding Rent (INR)',
          'Maintenance Expenses (INR)',
          'Net Rental Income (INR)',
          'Security Deposits Held Separately (INR)',
        ],
        rows
      ),
    };
  }

  if (reportType === 'yearly_report') {
    const months = Array.isArray(yearly.monthlyBreakdown)
      ? yearly.monthlyBreakdown
      : [];
    const rows = months.map((m) => [
      m.fullLabel || m.label,
      m.billingMonth,
      formatINR(m.expectedRent),
      formatINR(m.rentCollected),
      formatINR(m.outstandingRent),
      formatINR(m.maintenanceExpenses),
      formatINR(m.netRentalIncome),
      formatINR(m.depositsCollectedSeparately),
    ]);
    rows.push([
      `FY ${yearly.year || ''} ANNUAL TOTAL`,
      '',
      formatINR(yearly.annualExpectedRent || 0),
      formatINR(yearly.annualRentCollected || 0),
      formatINR(yearly.annualOutstandingRent || 0),
      formatINR(yearly.annualMaintenanceExpenses || 0),
      formatINR(yearly.annualNetRentalIncome || 0),
      `Held Balance: ${formatINR(yearly.securityDepositsHeld || 0)}`,
    ]);
    return {
      fileNamePrefix: `yearly_financial_report_${yearly.year || ''}`,
      csvContent: buildCsvString(
        [
          'Month',
          'Billing Month',
          'Expected Rent (INR)',
          'Rent Collected (INR)',
          'Outstanding Rent (INR)',
          'Maintenance Expenses (INR)',
          'Net Rental Income (INR)',
          'Security Deposits Collected Separately (INR)',
        ],
        rows
      ),
    };
  }

  if (reportType === 'tenant_list') {
    const tenants = Array.isArray(reportData.tenantDirectory)
      ? reportData.tenantDirectory
      : [];
    const rows = tenants.map((t) => [
      t.fullName || '',
      t.phone || '',
      t.email || '',
      t.propertyName || 'Unassigned',
      t.flatNumber || '-',
      t.joiningDate ? formatShortDate(t.joiningDate) : '',
      formatINR(t.monthlyRent || 0),
      formatINR(t.securityDeposit || 0),
      String(t.status || 'active').toUpperCase(),
    ]);
    rows.push([
      `TOTAL TENANTS: ${tenants.length}`,
      '',
      '',
      '',
      '',
      '',
      formatINR(tenants.reduce((s, t) => s + Number(t.monthlyRent || 0), 0)),
      formatINR(tenants.reduce((s, t) => s + Number(t.securityDeposit || 0), 0)),
      '',
    ]);
    return {
      fileNamePrefix: 'tenant_directory_export',
      csvContent: buildCsvString(
        [
          'Tenant Name',
          'Phone',
          'Email',
          'Property',
          'Flat',
          'Joining Date',
          'Monthly Rent',
          'Security Deposit',
          'Status',
        ],
        rows
      ),
    };
  }

  if (reportType === 'property_list') {
    const props = Array.isArray(reportData.propertyDirectory)
      ? reportData.propertyDirectory
      : Array.isArray(reportData.propertyAnalytics)
      ? reportData.propertyAnalytics
      : [];
    const rows = props.map((p) => [
      p.propertyName || p.property_name || '',
      p.propertyType || p.property_type || '',
      p.address || '',
      p.totalFlats ?? p.total_flats ?? 0,
      p.occupiedFlats ?? p.occupied_flats ?? 0,
      p.vacantFlats ?? p.vacant_flats ?? 0,
      formatINR(p.expectedRent ?? p.monthlyRentalValue ?? 0),
    ]);
    rows.push([
      `TOTAL PROPERTIES: ${props.length}`,
      '',
      '',
      props.reduce((s, p) => s + Number(p.totalFlats ?? p.total_flats ?? 0), 0),
      props.reduce((s, p) => s + Number(p.occupiedFlats ?? p.occupied_flats ?? 0), 0),
      props.reduce((s, p) => s + Number(p.vacantFlats ?? p.vacant_flats ?? 0), 0),
      formatINR(
        props.reduce(
          (s, p) => s + Number(p.expectedRent ?? p.monthlyRentalValue ?? 0),
          0
        )
      ),
    ]);
    return {
      fileNamePrefix: 'property_portfolio_export',
      csvContent: buildCsvString(
        [
          'Property Name',
          'Property Type',
          'Address',
          'Total Flats',
          'Occupied Flats',
          'Vacant Flats',
          'Monthly Rent / Expected',
        ],
        rows
      ),
    };
  }

  // Default: monthly_report (trend rows + summary total)
  const monthly = Array.isArray(reportData.monthlyTrend)
    ? reportData.monthlyTrend
    : [];
  const rows = monthly.map((m) => [
    m.fullLabel || m.label,
    m.billingMonth,
    formatINR(m.expectedRent),
    formatINR(m.rentCollected),
    formatINR(m.outstandingRent),
    formatINR(m.maintenanceExpenses),
    formatINR(m.netRentalIncome),
    formatINR(m.depositsCollectedSeparately),
  ]);
  rows.push([
    `SELECTED PERIOD (${periodInfo.label || ''})`,
    `${periodInfo.startDate || ''} to ${periodInfo.endDate || ''}`,
    formatINR(summary.expectedRent || 0),
    formatINR(summary.rentCollected || 0),
    formatINR(summary.outstandingRent || 0),
    formatINR(summary.maintenanceExpenses || 0),
    formatINR(summary.netRentalIncome || 0),
    `Held Balance: ${formatINR(summary.securityDeposits?.currentlyHeld || 0)}`,
  ]);
  return {
    fileNamePrefix: 'monthly_financial_report',
    csvContent: buildCsvString(
      [
        'Month',
        'Billing Month',
        'Expected Rent (INR)',
        'Rent Collected (INR)',
        'Outstanding Rent (INR)',
        'Maintenance Expenses (INR)',
        'Net Rental Income (INR)',
        'Security Deposits Collected Separately (INR)',
      ],
      rows
    ),
  };
}

/**
 * Exports a financial CSV report file locally and shares it via Android sharing.
 */
export async function exportAndShareFinancialCsv(
  reportData = {},
  reportType = 'rent_collection'
) {
  const { fileNamePrefix, csvContent } = buildFinancialCsvReport(
    reportData,
    reportType
  );
  const fileName = `${sanitizeFileSlug(fileNamePrefix)}_${Date.now()}.csv`;

  if (Platform.OS === 'web') {
    return { uri: '', fileName, csvContent, shared: false };
  }

  const dir = new Directory(Paths.document, EXPORTS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }

  const destFile = new File(dir, fileName);
  destFile.create({ intermediates: true, overwrite: true });
  await destFile.write(csvContent);

  const available = await Sharing.isAvailableAsync();
  let shared = false;
  if (available) {
    await Sharing.shareAsync(destFile.uri, {
      mimeType: 'text/csv',
      UTI: 'public.comma-separated-values-text',
      dialogTitle: `Share ${fileName}`,
    });
    shared = true;
  }

  return {
    uri: destFile.uri,
    fileName,
    csvContent,
    shared,
  };
}
