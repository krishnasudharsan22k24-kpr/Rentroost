import { executeInTransaction, getDatabase } from './database';
import { ALL_TABLES } from './schema';

const IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const TABLES_WITHOUT_CREATED_AT = new Set(['settings', 'notification_settings']);
const TABLES_WITHOUT_UPDATED_AT = new Set([
  'payment_transactions',
  'deposit_transactions',
  'maintenance_expenses',
  'maintenance_attachments',
  'tenant_documents',
  'tenant_activity_logs',
  'property_documents',
  'property_activity_logs',
]);

let idSequence = 0;

/**
 * Validates table name against known RentRoost schema tables.
 */
function assertValidTable(tableName) {
  if (!ALL_TABLES.includes(tableName)) {
    throw new Error(`Invalid database table name: "${tableName}"`);
  }
  return tableName;
}

/**
 * Validates SQLite column identifier names against strict safe pattern.
 */
function assertValidIdentifier(identifier, kind = 'column') {
  if (!IDENTIFIER_REGEX.test(String(identifier || ''))) {
    throw new Error(`Invalid SQL ${kind} identifier: "${identifier}"`);
  }
  return identifier;
}

function wrapDbError(operation, error) {
  const message = error?.message || 'Unknown database error';
  const wrapped = new Error(`Database ${operation} failed: ${message}`);
  wrapped.cause = error;
  return wrapped;
}

/**
 * Generates a collision-resistant unique ID suitable for offline mobile primary keys.
 */
export function generateId(prefix = '') {
  idSequence = (idSequence + 1) % 1000000;
  let randomHex = '';

  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const bytes = new Uint8Array(8);
    globalThis.crypto.getRandomValues(bytes);
    randomHex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    const partA = Math.floor(Math.random() * 0xffffffff)
      .toString(16)
      .padStart(8, '0');
    const partB = Math.floor(Math.random() * 0xffffffff)
      .toString(16)
      .padStart(8, '0');
    randomHex = `${partA}${partB}`;
  }

  const timestampHex = Date.now().toString(16);
  const seqHex = idSequence.toString(16).padStart(5, '0');
  const rawId = `${timestampHex}-${seqHex}-${randomHex}`;
  return prefix ? `${prefix}_${rawId}` : rawId;
}

/**
 * Executes a parameterized SELECT query and returns all matching rows.
 */
export async function executeQuery(sql, params = [], dbOverride = null) {
  try {
    const db = dbOverride || (await getDatabase());
    return await db.getAllAsync(sql, params);
  } catch (error) {
    throw wrapDbError('query', error);
  }
}

/**
 * Executes a parameterized SELECT query and returns the first row or null.
 */
export async function queryFirst(sql, params = [], dbOverride = null) {
  try {
    const db = dbOverride || (await getDatabase());
    return await db.getFirstAsync(sql, params);
  } catch (error) {
    throw wrapDbError('queryFirst', error);
  }
}

/**
 * Executes a parameterized write statement (INSERT, UPDATE, DELETE).
 */
export async function runStatement(sql, params = [], dbOverride = null) {
  try {
    const db = dbOverride || (await getDatabase());
    return await db.runAsync(sql, params);
  } catch (error) {
    throw wrapDbError('statement', error);
  }
}

/**
 * Runs multiple database operations atomically inside a transaction.
 */
export async function runTransaction(task) {
  try {
    const db = await getDatabase();
    await executeInTransaction(db, task);
  } catch (error) {
    throw wrapDbError('transaction', error);
  }
}

/**
 * Inserts a parameterized record into a validated table, auto-generating `id` if omitted.
 */
export async function insertRecord(tableName, record = {}, dbOverride = null) {
  assertValidTable(tableName);
  const nowIso = new Date().toISOString();
  const payload = {
    id: record.id || generateId(tableName.slice(0, 4)),
    ...record,
  };

  if (!TABLES_WITHOUT_CREATED_AT.has(tableName) && payload.created_at === undefined) {
    payload.created_at = nowIso;
  }
  if (!TABLES_WITHOUT_UPDATED_AT.has(tableName) && payload.updated_at === undefined) {
    payload.updated_at = nowIso;
  }

  const columns = Object.keys(payload).map((col) => assertValidIdentifier(col));
  if (columns.length === 0) {
    throw new Error(`Cannot insert empty record into ${tableName}.`);
  }

  const placeholders = columns.map(() => '?').join(', ');
  const values = columns.map((col) => payload[col]);
  const sql = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders});`;

  await runStatement(sql, values, dbOverride);
  return payload;
}

/**
 * Retrieves records from a validated table with optional parameterized filters/ordering.
 */
export async function getRecords(
  tableName,
  { where = {}, orderBy = '', limit, offset } = {},
  dbOverride = null
) {
  assertValidTable(tableName);
  const whereEntries = Object.entries(where).filter(([, v]) => v !== undefined);
  const params = [];
  let sql = `SELECT * FROM ${tableName}`;

  if (whereEntries.length > 0) {
    const clauses = whereEntries.map(([col, val]) => {
      assertValidIdentifier(col);
      if (val === null) {
        return `${col} IS NULL`;
      }
      params.push(val);
      return `${col} = ?`;
    });
    sql += ` WHERE ${clauses.join(' AND ')}`;
  }

  if (orderBy) {
    const parts = String(orderBy).trim().split(/\s+/);
    const col = assertValidIdentifier(parts[0], 'orderBy column');
    const dir = parts[1] && parts[1].toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    sql += ` ORDER BY ${col} ${dir}`;
  }

  if (typeof limit === 'number' && Number.isInteger(limit) && limit >= 0) {
    sql += ' LIMIT ?';
    params.push(limit);
  }

  if (typeof offset === 'number' && Number.isInteger(offset) && offset >= 0) {
    sql += ' OFFSET ?';
    params.push(offset);
  }

  return executeQuery(`${sql};`, params, dbOverride);
}

/**
 * Retrieves a single record by primary key `id`, or null if not found.
 */
export async function getRecordById(tableName, id, dbOverride = null) {
  assertValidTable(tableName);
  if (!id) {
    return null;
  }
  const sql = `SELECT * FROM ${tableName} WHERE id = ? LIMIT 1;`;
  return queryFirst(sql, [id], dbOverride);
}

/**
 * Updates a record by primary key `id` using parameterized assignments.
 */
export async function updateRecord(tableName, id, updates = {}, dbOverride = null) {
  assertValidTable(tableName);
  if (!id) {
    throw new Error(`Record id is required to update ${tableName}.`);
  }

  const payload = { ...updates };
  delete payload.id;
  if (!TABLES_WITHOUT_UPDATED_AT.has(tableName) && payload.updated_at === undefined) {
    payload.updated_at = new Date().toISOString();
  }

  const columns = Object.keys(payload).map((col) => assertValidIdentifier(col));
  if (columns.length === 0) {
    throw new Error(`No updatable columns supplied for ${tableName}.`);
  }

  const setClause = columns.map((col) => `${col} = ?`).join(', ');
  const values = [...columns.map((col) => payload[col]), id];
  const sql = `UPDATE ${tableName} SET ${setClause} WHERE id = ?;`;

  return runStatement(sql, values, dbOverride);
}

/**
 * Deletes a record by primary key `id`. Foreign key RESTRICT constraints
 * will reject deletion if dependent financial/rental history exists.
 */
export async function deleteRecord(tableName, id, dbOverride = null) {
  assertValidTable(tableName);
  if (!id) {
    throw new Error(`Record id is required to delete from ${tableName}.`);
  }
  const sql = `DELETE FROM ${tableName} WHERE id = ?;`;
  return runStatement(sql, [id], dbOverride);
}

/**
 * Verifies live SQLite connectivity via a lightweight SELECT 1 query.
 */
export async function checkDatabaseConnection() {
  try {
    const row = await queryFirst('SELECT 1 AS ok;');
    return row?.ok === 1;
  } catch {
    return false;
  }
}
