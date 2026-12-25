import {
  executeQuery,
  generateId,
  insertRecord,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { isValidISODate, PAYMENT_METHODS } from '../../utils/validators';

const DEPOSIT_LEDGER_SELECT = `
  SELECT
    d.*,
    a.agreement_number,
    a.tenant_id,
    a.property_id,
    a.flat_id,
    a.start_date AS agreement_start_date,
    a.end_date AS agreement_end_date,
    a.status AS agreement_status,
    t.full_name AS tenant_name,
    t.phone AS tenant_phone,
    p.property_name,
    f.flat_number,
    COALESCE(SUM(CASE WHEN LOWER(dt.transaction_type) = 'received' THEN dt.amount ELSE 0 END), 0) AS total_received_txns,
    COALESCE(SUM(CASE WHEN LOWER(dt.transaction_type) = 'refund' THEN dt.amount ELSE 0 END), 0) AS total_refunded_txns,
    COUNT(CASE WHEN LOWER(dt.transaction_type) = 'refund' THEN dt.id END) AS refund_count
  FROM ${TABLE_NAMES.DEPOSITS} d
  INNER JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = d.agreement_id
  INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = a.tenant_id
  INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = a.property_id
  INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
  LEFT JOIN ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt ON dt.deposit_id = d.id
`;

function assertValidId(id, label = 'ID') {
  if (!id || typeof id !== 'string' || !id.trim()) {
    throw new Error(`A valid ${label} is required.`);
  }
  return id.trim();
}

function escapeLikePattern(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function getTodayISODate() {
  return new Date().toISOString().slice(0, 10);
}

function deriveDepositStatus(originalAmount, totalRefunded, remainingBalance) {
  if (originalAmount <= 0) {
    return { status: 'Completed', label: 'Zero Deposit' };
  }
  if (remainingBalance <= 0) {
    return { status: 'Completed', label: 'Refunded' };
  }
  if (totalRefunded > 0) {
    return { status: 'Partially Paid', label: 'Partially Refunded' };
  }
  return { status: 'Active', label: 'Held' };
}

/**
 * Maps a deposit_transactions SQLite row into UI format.
 */
export function mapDepositTransactionRow(row) {
  if (!row) return null;
  const typeLower = String(row.transaction_type || 'refund').trim().toLowerCase();
  return {
    id: row.id,
    depositId: row.deposit_id,
    transactionType: typeLower === 'received' ? 'received' : 'refund',
    typeLabel: typeLower === 'received' ? 'Received' : 'Refund',
    amount: Number(row.amount) || 0,
    transactionDate: row.transaction_date || '',
    paymentMethod: row.payment_method || 'Bank Transfer',
    reference: row.reference || '',
    description: row.description || '',
    createdAt: row.created_at || '',
  };
}

/**
 * Maps a joined deposits ledger row into UI deposit model.
 */
export function mapDepositRow(row) {
  if (!row) return null;

  const originalAmount = Math.max(0, Number(row.original_amount) || 0);
  const totalRefunded = Math.max(0, Number(row.total_refunded_txns) || 0);
  const remainingBalance = Math.max(0, originalAmount - totalRefunded);
  const totalReceived =
    Number(row.total_received_txns) > 0
      ? Number(row.total_received_txns)
      : originalAmount;
  const statusInfo = deriveDepositStatus(
    originalAmount,
    totalRefunded,
    remainingBalance
  );

  return {
    id: row.id,
    agreementId: row.agreement_id,
    agreementNumber: row.agreement_number || '',
    tenantId: row.tenant_id || '',
    tenantName: row.tenant_name || '',
    tenantPhone: row.tenant_phone || '',
    propertyId: row.property_id || '',
    propertyName: row.property_name || '',
    flatId: row.flat_id || '',
    flatNumber: row.flat_number || '',
    originalAmount,
    depositAmount: originalAmount,
    totalReceived,
    refundAmount: totalRefunded,
    totalRefunded,
    remainingAmount: remainingBalance,
    remainingBalance,
    refundCount: Number(row.refund_count) || 0,
    receivedDate: row.received_date || row.agreement_start_date || '',
    description: row.description || '',
    status: statusInfo.status,
    statusLabel: statusInfo.label,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

/**
 * Records a security deposit linked to an existing rental agreement and creates an
 * initial 'received' transaction entry inside deposit_transactions (when amount > 0).
 */
export async function createDeposit(input = {}, dbOverride = null) {
  const agreementId = assertValidId(
    input.agreementId ?? input.agreement_id,
    'agreement ID'
  );
  const rawAmount = input.originalAmount ?? input.original_amount ?? input.depositAmount;
  const amount = Number(rawAmount);
  if (rawAmount === undefined || rawAmount === '' || !Number.isFinite(amount) || amount < 0) {
    throw new Error('Security deposit amount must be ₹0 or greater.');
  }

  const receivedDateRaw = String(input.receivedDate ?? input.received_date ?? '').trim();
  if (receivedDateRaw && !isValidISODate(receivedDateRaw)) {
    throw new Error('Enter deposit received date in YYYY-MM-DD format.');
  }

  const paymentMethod = String(
    input.paymentMethod ?? input.payment_method ?? 'Bank Transfer'
  ).trim();
  const reference = String(input.reference ?? input.transactionReference ?? '').trim();
  const description = String(input.description ?? '').trim();

  const depositId = generateId('dep');
  const nowIso = new Date().toISOString();

  const runWork = async (txn) => {
    const [agreement, existingDeposit] = await Promise.all([
      queryFirst(
        `SELECT id, agreement_number, start_date, security_deposit
         FROM ${TABLE_NAMES.AGREEMENTS}
         WHERE id = ?
         LIMIT 1;`,
        [agreementId],
        txn
      ),
      queryFirst(
        `SELECT id FROM ${TABLE_NAMES.DEPOSITS} WHERE agreement_id = ? LIMIT 1;`,
        [agreementId],
        txn
      ),
    ]);

    if (!agreement) {
      throw new Error('Selected rental agreement does not exist.');
    }
    if (existingDeposit) {
      throw new Error(
        `A security deposit record already exists for agreement "${agreement.agreement_number}".`
      );
    }

    const effectiveDate = receivedDateRaw || agreement.start_date || getTodayISODate();

    await insertRecord(
      TABLE_NAMES.DEPOSITS,
      {
        id: depositId,
        agreement_id: agreementId,
        original_amount: amount,
        received_date: effectiveDate,
        description,
        created_at: nowIso,
        updated_at: nowIso,
      },
      txn
    );

    if (amount > 0) {
      await insertRecord(
        TABLE_NAMES.DEPOSIT_TRANSACTIONS,
        {
          id: generateId('dtxn'),
          deposit_id: depositId,
          transaction_type: 'received',
          amount,
          transaction_date: effectiveDate,
          payment_method: PAYMENT_METHODS.includes(paymentMethod)
            ? paymentMethod
            : 'Bank Transfer',
          reference,
          description:
            description || `Security deposit received for ${agreement.agreement_number}`,
          created_at: nowIso,
        },
        txn
      );
    }
  };

  if (dbOverride) {
    await runWork(dbOverride);
    return getDepositById(depositId, dbOverride);
  }

  await runTransaction(runWork);
  return getDepositById(depositId);
}

/**
 * Retrieves all deposit ledger records with search and balance status filtering.
 */
export async function getAllDeposits({ query = '', status = 'All' } = {}) {
  const trimmedQuery = String(query || '').trim();
  const params = [];
  let whereSql = '';

  if (trimmedQuery) {
    const pattern = `%${escapeLikePattern(trimmedQuery)}%`;
    whereSql = `WHERE (
      t.full_name LIKE ? ESCAPE '\\'
      OR p.property_name LIKE ? ESCAPE '\\'
      OR f.flat_number LIKE ? ESCAPE '\\'
      OR COALESCE(a.agreement_number, '') LIKE ? ESCAPE '\\'
    )`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const rows = await executeQuery(
    `${DEPOSIT_LEDGER_SELECT}
     ${whereSql}
     GROUP BY d.id
     ORDER BY datetime(d.created_at) DESC, t.full_name COLLATE NOCASE ASC;`,
    params
  );

  const mapped = rows.map(mapDepositRow);
  const filterLower = String(status || 'All').trim().toLowerCase();
  if (!filterLower || filterLower === 'all') {
    return mapped;
  }

  return mapped.filter((item) => {
    if (filterLower === 'held') return item.remainingBalance > 0 && item.totalRefunded === 0;
    if (filterLower === 'partially refunded')
      return item.remainingBalance > 0 && item.totalRefunded > 0;
    if (filterLower === 'refunded') return item.remainingBalance <= 0;
    return item.statusLabel.toLowerCase() === filterLower;
  });
}

/**
 * Retrieves a single deposit record with computed balance and transaction history.
 */
export async function getDepositById(depositId, dbOverride = null) {
  if (!depositId || typeof depositId !== 'string' || !depositId.trim()) {
    return null;
  }

  const id = depositId.trim();
  const row = await queryFirst(
    `${DEPOSIT_LEDGER_SELECT}
     WHERE d.id = ?
     GROUP BY d.id
     LIMIT 1;`,
    [id],
    dbOverride
  );
  if (!row) return null;

  const mapped = mapDepositRow(row);
  mapped.transactions = await getDepositRefundHistory(id, { includeReceived: true }, dbOverride);
  mapped.refunds = mapped.transactions.filter((tx) => tx.transactionType === 'refund');
  return mapped;
}

/**
 * Retrieves a deposit record by its associated agreement ID.
 */
export async function getDepositByAgreementId(agreementId, dbOverride = null) {
  if (!agreementId || typeof agreementId !== 'string' || !agreementId.trim()) {
    return null;
  }

  const row = await queryFirst(
    `${DEPOSIT_LEDGER_SELECT}
     WHERE d.agreement_id = ?
     GROUP BY d.id
     LIMIT 1;`,
    [agreementId.trim()],
    dbOverride
  );
  if (!row) return null;

  const mapped = mapDepositRow(row);
  mapped.transactions = await getDepositRefundHistory(
    mapped.id,
    { includeReceived: true },
    dbOverride
  );
  mapped.refunds = mapped.transactions.filter((tx) => tx.transactionType === 'refund');
  return mapped;
}

/**
 * Records a partial or full security deposit refund inside a transaction, enforcing
 * balance caps from actual deposit_transactions rows and blocking accidental duplicates.
 */
export async function recordDepositRefund(input = {}) {
  const depositId = assertValidId(input.depositId ?? input.deposit_id, 'deposit ID');
  const amount = Number(input.amount ?? input.refundAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Refund amount must be greater than ₹0.');
  }

  const refundDate = String(
    input.refundDate ?? input.transactionDate ?? input.transaction_date ?? ''
  ).trim();
  if (!refundDate || !isValidISODate(refundDate)) {
    throw new Error('Enter a valid refund date in YYYY-MM-DD format.');
  }

  const paymentMethod = String(
    input.paymentMethod ?? input.refundMethod ?? 'Bank Transfer'
  ).trim();
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new Error('Select a valid refund payment method.');
  }

  const reference = String(input.reference ?? input.transactionReference ?? '').trim();
  const description = String(input.description ?? '').trim();
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const balanceRow = await queryFirst(
      `SELECT
         d.id,
         d.original_amount,
         COALESCE(SUM(CASE WHEN LOWER(dt.transaction_type) = 'refund' THEN dt.amount ELSE 0 END), 0) AS total_refunded
       FROM ${TABLE_NAMES.DEPOSITS} d
       LEFT JOIN ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt ON dt.deposit_id = d.id
       WHERE d.id = ?
       GROUP BY d.id
       LIMIT 1;`,
      [depositId],
      txn
    );

    if (!balanceRow) {
      throw new Error('Security deposit record not found.');
    }

    const originalAmount = Math.max(0, Number(balanceRow.original_amount) || 0);
    const totalRefunded = Math.max(0, Number(balanceRow.total_refunded) || 0);
    const remainingBalance = Math.max(0, originalAmount - totalRefunded);

    if (remainingBalance <= 0) {
      throw new Error('This security deposit has already been fully refunded.');
    }
    if (amount > remainingBalance) {
      throw new Error(
        `Refund amount (₹${amount}) exceeds the remaining refundable balance (₹${remainingBalance}).`
      );
    }

    if (reference) {
      const dupRef = await queryFirst(
        `SELECT id FROM ${TABLE_NAMES.DEPOSIT_TRANSACTIONS}
         WHERE deposit_id = ?
           AND LOWER(transaction_type) = 'refund'
           AND LOWER(TRIM(COALESCE(reference, ''))) = LOWER(TRIM(?))
         LIMIT 1;`,
        [depositId, reference],
        txn
      );
      if (dupRef) {
        throw new Error(
          `Duplicate refund reference: transaction "${reference}" was already recorded for this deposit.`
        );
      }
    }

    await insertRecord(
      TABLE_NAMES.DEPOSIT_TRANSACTIONS,
      {
        id: generateId('dtxn'),
        deposit_id: depositId,
        transaction_type: 'refund',
        amount,
        transaction_date: refundDate,
        payment_method: paymentMethod,
        reference,
        description: description || 'Security deposit refund',
        created_at: nowIso,
      },
      txn
    );

    await runStatement(
      `UPDATE ${TABLE_NAMES.DEPOSITS} SET updated_at = ? WHERE id = ?;`,
      [nowIso, depositId],
      txn
    );
  });

  return getDepositById(depositId);
}

/**
 * Retrieves refund (or full) transaction history for a security deposit.
 */
export async function getDepositRefundHistory(
  depositId,
  { includeReceived = false } = {},
  dbOverride = null
) {
  const id = assertValidId(depositId, 'deposit ID');
  const typeSql = includeReceived
    ? ''
    : "AND LOWER(transaction_type) = 'refund'";

  const rows = await executeQuery(
    `SELECT * FROM ${TABLE_NAMES.DEPOSIT_TRANSACTIONS}
     WHERE deposit_id = ?
       ${typeSql}
     ORDER BY date(transaction_date) DESC, datetime(created_at) DESC;`,
    [id],
    dbOverride
  );

  return rows.map(mapDepositTransactionRow);
}

/**
 * Computes current original, refunded, and remaining refundable deposit balance from transactions.
 */
export async function getDepositBalance(depositId, dbOverride = null) {
  const id = assertValidId(depositId, 'deposit ID');

  const row = await queryFirst(
    `SELECT
       d.id,
       d.original_amount,
       COALESCE(SUM(CASE WHEN LOWER(dt.transaction_type) = 'received' THEN dt.amount ELSE 0 END), 0) AS total_received,
       COALESCE(SUM(CASE WHEN LOWER(dt.transaction_type) = 'refund' THEN dt.amount ELSE 0 END), 0) AS total_refunded
     FROM ${TABLE_NAMES.DEPOSITS} d
     LEFT JOIN ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt ON dt.deposit_id = d.id
     WHERE d.id = ?
     GROUP BY d.id
     LIMIT 1;`,
    [id],
    dbOverride
  );

  if (!row) {
    return null;
  }

  const originalAmount = Math.max(0, Number(row.original_amount) || 0);
  const totalRefunded = Math.max(0, Number(row.total_refunded) || 0);
  const totalReceived =
    Number(row.total_received) > 0 ? Number(row.total_received) : originalAmount;

  return {
    depositId: row.id,
    originalAmount,
    totalReceived,
    totalRefunded,
    remainingBalance: Math.max(0, originalAmount - totalRefunded),
  };
}

/**
 * Computes portfolio-wide security deposit liability totals (kept separate from rental income).
 */
export async function getDepositStatistics() {
  const deposits = await getAllDeposits();
  return deposits.reduce(
    (acc, item) => {
      acc.totalDeposits += item.originalAmount;
      acc.totalReceived += item.totalReceived;
      acc.totalRefunded += item.totalRefunded;
      acc.remainingBalance += item.remainingBalance;
      acc.depositCount += 1;
      if (item.remainingBalance > 0) {
        acc.heldCount += 1;
      } else {
        acc.fullyRefundedCount += 1;
      }
      return acc;
    },
    {
      totalDeposits: 0,
      totalReceived: 0,
      totalRefunded: 0,
      remainingBalance: 0,
      depositCount: 0,
      heldCount: 0,
      fullyRefundedCount: 0,
    }
  );
}

/**
 * Lists agreements that do not yet have a corresponding row in deposits.
 */
export async function getAgreementsWithoutDeposit() {
  const rows = await executeQuery(
    `SELECT
       a.id,
       a.agreement_number,
       a.start_date,
       a.security_deposit,
       t.full_name AS tenant_name,
       p.property_name,
       f.flat_number
     FROM ${TABLE_NAMES.AGREEMENTS} a
     INNER JOIN ${TABLE_NAMES.TENANTS} t ON t.id = a.tenant_id
     INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = a.property_id
     INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
     LEFT JOIN ${TABLE_NAMES.DEPOSITS} d ON d.agreement_id = a.id
     WHERE d.id IS NULL
       AND LOWER(a.status) != 'terminated'
     ORDER BY datetime(a.created_at) DESC;`
  );

  return rows.map((r) => ({
    agreementId: r.id,
    agreementNumber: r.agreement_number || '',
    startDate: r.start_date || '',
    securityDeposit: Number(r.security_deposit) || 0,
    tenantName: r.tenant_name || '',
    propertyName: r.property_name || '',
    flatNumber: r.flat_number || '',
  }));
}
