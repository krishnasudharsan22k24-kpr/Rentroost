import { getDatabase, getSchemaVersion } from './database';
import { executeInTransaction } from './database';
import { generateId } from './databaseOperations';
import { ALL_TABLES, DATABASE_NAME, LATEST_SCHEMA_VERSION } from './schema';

/**
 * Runs non-destructive diagnostics against rentroost.db:
 * 1. Database opening & availability
 * 2. Basic SQL query execution
 * 3. Schema version check (PRAGMA user_version)
 * 4. Foreign key pragma enforcement
 * 5. Existence of all 11 core tables
 * 6. Temporary write + read + rollback probe (leaves zero permanent test data)
 */
export async function runDatabaseHealthCheck() {
  const report = {
    healthy: false,
    databaseName: DATABASE_NAME,
    connected: false,
    schemaVersion: 0,
    expectedSchemaVersion: LATEST_SCHEMA_VERSION,
    foreignKeysEnabled: false,
    expectedTablesCount: ALL_TABLES.length,
    existingTables: [],
    missingTables: [],
    writeRollbackVerified: false,
    error: null,
  };

  try {
    const db = await getDatabase();

    // 1 & 2. Availability & basic query execution
    const ping = await db.getFirstAsync('SELECT 1 AS ok;');
    report.connected = ping?.ok === 1;

    // 3. Schema version
    report.schemaVersion = await getSchemaVersion(db);

    // 4. Foreign keys enabled
    const fkRow = await db.getFirstAsync('PRAGMA foreign_keys;');
    report.foreignKeysEnabled = Number(fkRow?.foreign_keys ?? 0) === 1;

    // 5. Table existence
    const tableRows = await db.getAllAsync(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';"
    );
    const existingSet = new Set(tableRows.map((r) => r.name));
    report.existingTables = ALL_TABLES.filter((name) => existingSet.has(name));
    report.missingTables = ALL_TABLES.filter((name) => !existingSet.has(name));

    // 6. Temporary write & explicit rollback test (no permanent test records left)
    const probeId = generateId('health');
    const probeKey = `__health_probe_${probeId}`;
    const ROLLBACK_SIGNAL = '__HEALTH_CHECK_ROLLBACK__';

    try {
      await executeInTransaction(db, async (txn) => {
        await txn.runAsync(
          'INSERT INTO settings (id, setting_key, setting_value, updated_at) VALUES (?, ?, ?, ?);',
          [probeId, probeKey, 'ok', new Date().toISOString()]
        );
        const inserted = await txn.getFirstAsync(
          'SELECT setting_value FROM settings WHERE id = ?;',
          [probeId]
        );
        if (inserted?.setting_value !== 'ok') {
          throw new Error('Failed to read temporary health probe row inside transaction.');
        }
        throw new Error(ROLLBACK_SIGNAL);
      });
    } catch (txnErr) {
      if (txnErr?.message !== ROLLBACK_SIGNAL) {
        throw txnErr;
      }
    }

    const postRollback = await db.getFirstAsync(
      'SELECT id FROM settings WHERE id = ?;',
      [probeId]
    );
    report.writeRollbackVerified = postRollback === null;

    report.healthy =
      report.connected &&
      report.schemaVersion >= LATEST_SCHEMA_VERSION &&
      report.foreignKeysEnabled &&
      report.missingTables.length === 0 &&
      report.writeRollbackVerified;

    return report;
  } catch (error) {
    report.error = error?.message || 'Unknown database health check error';
    report.healthy = false;
    return report;
  }
}
