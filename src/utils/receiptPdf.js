import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatBillingMonthLabel, formatINR, formatShortDate } from './formatters';

const RECEIPTS_DIR_NAME = 'receipts';

function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeReceiptFilename(receiptNumber = 'receipt') {
  const cleaned = String(receiptNumber || 'receipt')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_');
  return cleaned || `receipt_${Date.now()}`;
}

/**
 * Builds the print-ready HTML document for a RentRoost INR Rent Payment Receipt.
 */
export function buildRentReceiptHtml(receipt = {}) {
  const receiptNumber = receipt.receiptNumber || 'RR-DRAFT';
  const generatedDate = formatShortDate(
    receipt.generatedDate || receipt.generatedAt || receipt.createdAt || new Date()
  );
  const landlordName = receipt.landlordName || receipt.landlordBusinessName || 'RentRoost Landlord';
  const landlordBusinessName =
    receipt.landlordBusinessName &&
    receipt.landlordBusinessName !== landlordName
      ? receipt.landlordBusinessName
      : '';
  const landlordPhone = receipt.landlordPhone || '—';
  const landlordEmail = receipt.landlordEmail || '';
  const propertyAddress = receipt.propertyAddress || '—';

  const tenantName = receipt.tenantName || '—';
  const tenantPhone = receipt.tenantPhone || '—';
  const propertyName = receipt.propertyName || '—';
  const flatNumber = receipt.flatNumber || '—';

  const rentMonthLabel =
    receipt.monthLabel || formatBillingMonthLabel(receipt.billingMonth || '');
  const monthlyRent = formatINR(receipt.monthlyRent);
  const amountReceived = formatINR(receipt.amountReceived);
  const totalPaidAfter = formatINR(receipt.totalPaidAfterTransaction);
  const outstandingAfter = formatINR(receipt.outstandingAfterTransaction);
  const isPaidFull = Number(receipt.outstandingAfterTransaction || 0) <= 0;
  const paymentDate = formatShortDate(receipt.paymentDate);
  const paymentMethod = receipt.paymentMethod || 'UPI';
  const transactionRef = receipt.transactionReference || '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1F2937;
      background-color: #FFFFFF;
      padding: 28px;
      font-size: 13px;
      line-height: 1.5;
    }
    .receipt-shell {
      border: 1px solid #CBD5E1;
      border-radius: 12px;
      overflow: hidden;
    }
    .header {
      background-color: #142B4A;
      color: #FFFFFF;
      padding: 22px 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .brand {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 0.6px;
      color: #FFFFFF;
    }
    .doc-title {
      margin-top: 4px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.2px;
      color: #A7F3D0;
      text-transform: uppercase;
    }
    .header-meta {
      text-align: right;
    }
    .receipt-no {
      font-size: 15px;
      font-weight: 700;
      color: #FFFFFF;
    }
    .gen-date {
      margin-top: 3px;
      font-size: 11px;
      color: #CBD5E1;
    }
    .status-strip {
      background-color: ${isPaidFull ? '#DCFCE7' : '#FEF3C7'};
      color: ${isPaidFull ? '#166534' : '#92400E'};
      padding: 9px 24px;
      font-size: 12px;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
      border-bottom: 1px solid #E2E8F0;
    }
    .body {
      padding: 22px 24px;
    }
    .two-col {
      display: flex;
      gap: 16px;
      margin-bottom: 20px;
    }
    .info-box {
      flex: 1;
      background-color: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 14px;
    }
    .box-heading {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.9px;
      color: #142B4A;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    .info-primary {
      font-size: 14px;
      font-weight: 700;
      color: #142B4A;
      margin-bottom: 4px;
    }
    .info-line {
      font-size: 12px;
      color: #475569;
      margin-top: 2px;
    }
    .section-title {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.8px;
      color: #142B4A;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    table.details {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
    }
    table.details td {
      padding: 9px 12px;
      border-bottom: 1px solid #E2E8F0;
      font-size: 13px;
    }
    table.details td.label {
      color: #64748B;
      width: 48%;
    }
    table.details td.val {
      text-align: right;
      font-weight: 600;
      color: #1F2937;
    }
    table.details tr.highlight td {
      background-color: #F0FDF4;
      font-weight: 700;
      color: #142B4A;
      border-top: 1px solid #BBF7D0;
      border-bottom: 1px solid #BBF7D0;
    }
    table.details tr.outstanding-row td.val {
      color: ${isPaidFull ? '#16A34A' : '#D97706'};
      font-weight: 700;
    }
    .footer {
      background-color: #F8FAFC;
      border-top: 1px solid #E2E8F0;
      padding: 18px 24px 22px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
    }
    .ack-block {
      flex: 1.4;
    }
    .ack-text {
      font-size: 12px;
      color: #334155;
      margin-bottom: 8px;
    }
    .brand-foot {
      font-size: 11px;
      color: #64748B;
      font-weight: 600;
    }
    .sig-block {
      flex: 1;
      text-align: right;
    }
    .sig-line {
      height: 36px;
      border-bottom: 1px solid #64748B;
      margin-bottom: 6px;
    }
    .sig-label {
      font-size: 11px;
      color: #475569;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="receipt-shell">
    <div class="header">
      <div>
        <div class="brand">RentRoost</div>
        <div class="doc-title">RENT PAYMENT RECEIPT</div>
      </div>
      <div class="header-meta">
        <div class="receipt-no">${escapeHtml(receiptNumber)}</div>
        <div class="gen-date">Issued: ${escapeHtml(generatedDate)}</div>
      </div>
    </div>

    <div class="status-strip">
      <span>Status: ${isPaidFull ? 'PAID IN FULL' : 'PARTIAL RENT RECEIPT'}</span>
      <span>Rent Period: ${escapeHtml(rentMonthLabel)}</span>
    </div>

    <div class="body">
      <div class="two-col">
        <div class="info-box">
          <div class="box-heading">Landlord Information</div>
          <div class="info-primary">${escapeHtml(landlordName)}</div>
          ${landlordBusinessName ? `<div class="info-line">${escapeHtml(landlordBusinessName)}</div>` : ''}
          <div class="info-line">Phone: ${escapeHtml(landlordPhone)}</div>
          ${landlordEmail ? `<div class="info-line">Email: ${escapeHtml(landlordEmail)}</div>` : ''}
          <div class="info-line">Address: ${escapeHtml(propertyAddress)}</div>
        </div>

        <div class="info-box">
          <div class="box-heading">Tenant Information</div>
          <div class="info-primary">${escapeHtml(tenantName)}</div>
          <div class="info-line">Phone: ${escapeHtml(tenantPhone)}</div>
          <div class="info-line">Property: ${escapeHtml(propertyName)}</div>
          <div class="info-line">Flat Number: Flat ${escapeHtml(flatNumber)}</div>
        </div>
      </div>

      <div class="section-title">Payment Information</div>
      <table class="details">
        <tr>
          <td class="label">Receipt Number</td>
          <td class="val">${escapeHtml(receiptNumber)}</td>
        </tr>
        <tr>
          <td class="label">Rent Month &amp; Year</td>
          <td class="val">${escapeHtml(rentMonthLabel)}</td>
        </tr>
        <tr>
          <td class="label">Monthly Rent Amount</td>
          <td class="val">${escapeHtml(monthlyRent)}</td>
        </tr>
        <tr class="highlight">
          <td class="label">Amount Received (This Transaction)</td>
          <td class="val">${escapeHtml(amountReceived)}</td>
        </tr>
        <tr>
          <td class="label">Total Paid Up To This Transaction</td>
          <td class="val">${escapeHtml(totalPaidAfter)}</td>
        </tr>
        <tr class="outstanding-row">
          <td class="label">Remaining Outstanding Amount</td>
          <td class="val">${escapeHtml(outstandingAfter)}</td>
        </tr>
        <tr>
          <td class="label">Payment Date</td>
          <td class="val">${escapeHtml(paymentDate)}</td>
        </tr>
        <tr>
          <td class="label">Payment Method</td>
          <td class="val">${escapeHtml(paymentMethod)}</td>
        </tr>
        ${
          transactionRef
            ? `<tr>
                 <td class="label">Transaction Reference</td>
                 <td class="val">${escapeHtml(transactionRef)}</td>
               </tr>`
            : ''
        }
      </table>
    </div>

    <div class="footer">
      <div class="ack-block">
        <div class="ack-text">
          Received with thanks the sum of <strong>${escapeHtml(amountReceived)}</strong>
          from <strong>${escapeHtml(tenantName)}</strong> towards rent for
          <strong>${escapeHtml(propertyName)}, Flat ${escapeHtml(flatNumber)}</strong>
          (${escapeHtml(rentMonthLabel)}).
        </div>
        <div class="brand-foot">Generated by RentRoost</div>
      </div>
      <div class="sig-block">
        <div class="sig-line"></div>
        <div class="sig-label">Landlord Signature</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Checks whether a generated receipt PDF exists cleanly on device storage.
 */
export function inspectReceiptPdfFile(uri = '') {
  if (!uri || typeof uri !== 'string' || !uri.trim()) {
    return { exists: false, uri: '', size: null };
  }

  try {
    const file = new File(uri.trim());
    if (!file.exists) {
      return { exists: false, uri: uri.trim(), size: null };
    }
    const info = file.info();
    return {
      exists: Boolean(info?.exists ?? file.exists),
      uri: file.uri || uri.trim(),
      size: typeof info?.size === 'number' ? info.size : null,
    };
  } catch {
    return { exists: false, uri: uri.trim(), size: null };
  }
}

/**
 * Generates an HTML-rendered PDF via Expo Print and stores it inside the
 * persistent application document `receipts/` folder so files survive restarts.
 */
export async function generateReceiptPdfFile(receipt = {}) {
  const html = buildRentReceiptHtml(receipt);
  const printed = await Print.printToFileAsync({ html });

  if (!printed?.uri) {
    throw new Error('PDF printer did not produce an output file URI.');
  }

  if (Platform.OS === 'web') {
    return { uri: printed.uri, size: null };
  }

  const receiptsDir = new Directory(Paths.document, RECEIPTS_DIR_NAME);
  if (!receiptsDir.exists) {
    receiptsDir.create({ intermediates: true, idempotent: true });
  }

  const fileName = `${sanitizeReceiptFilename(receipt.receiptNumber)}.pdf`;
  const sourceFile = new File(printed.uri);
  const destFile = new File(receiptsDir, fileName);

  await sourceFile.copy(destFile, { overwrite: true });

  if (!destFile.exists) {
    throw new Error('Generated PDF could not be verified inside persistent receipts folder.');
  }

  const info = destFile.info();
  return {
    uri: destFile.uri,
    size: typeof info?.size === 'number' ? info.size : null,
  };
}

/**
 * Opens an existing receipt PDF using native preview, Android Print viewer, or Share sheet.
 */
export async function openReceiptPdf(uri = '', title = 'Rent Payment Receipt') {
  const status = inspectReceiptPdfFile(uri);
  if (!status.exists) {
    throw new Error('Receipt PDF file is missing on device storage.');
  }

  try {
    const file = new File(status.uri);
    if (typeof file.canPreview === 'function') {
      const supported = await file.canPreview({ mimeType: 'application/pdf' });
      if (supported && typeof file.preview === 'function') {
        await file.preview({ title, mimeType: 'application/pdf' });
        return { method: 'preview', uri: status.uri };
      }
    }
  } catch {
    // Fall back to Expo Print viewer below
  }

  try {
    await Print.printAsync({ uri: status.uri });
    return { method: 'print', uri: status.uri };
  } catch {
    // Fall back to Android share sheet if system print UI declines
  }

  const sharingAvailable = await Sharing.isAvailableAsync();
  if (!sharingAvailable) {
    throw new Error('No PDF viewer or share handler is available on this device.');
  }
  await Sharing.shareAsync(status.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: title,
  });
  return { method: 'share', uri: status.uri };
}

/**
 * Shares an actual PDF receipt file through the native Android/iOS sharing sheet.
 */
export async function shareReceiptPdf(
  uri = '',
  dialogTitle = 'Share Rent Payment Receipt PDF'
) {
  const status = inspectReceiptPdfFile(uri);
  if (!status.exists) {
    throw new Error('Receipt PDF file is missing and must be regenerated before sharing.');
  }

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Native file sharing is not available on this device.');
  }

  await Sharing.shareAsync(status.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });

  return { shared: true, uri: status.uri };
}
