import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { DATABASE_NAME, LATEST_SCHEMA_VERSION, MIGRATIONS } from './schema';

let dbInstance = null;
let initializationPromise = null;
let isInitialized = false;
let transactionQueue = Promise.resolve();

/**
 * Configures connection-level SQLite settings (foreign keys and WAL journal mode).
 */
async function configureDatabaseConnection(db) {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  if (Platform.OS !== 'web') {
    await db.execAsync('PRAGMA journal_mode = WAL;');
  }
}

/**
 * Executes an async callback inside a serialized transaction on the active
 * connection so PRAGMA foreign_keys = ON remains active and transactions never overlap.
 */
export async function executeInTransaction(db, task) {
  if (!db) {
    throw new Error('Database connection is required for transaction execution.');
  }

  const runSerialized = async () => {
    if (typeof db.withTransactionAsync === 'function') {
      await db.withTransactionAsync(async () => {
        await task(db);
      });
      return;
    }

    await db.execAsync('BEGIN IMMEDIATE;');
    try {
      await task(db);
      await db.execAsync('COMMIT;');
    } catch (error) {
      try {
        await db.execAsync('ROLLBACK;');
      } catch {
        // Ignore rollback errors if SQLite already aborted the transaction
      }
      throw error;
    }
  };

  const next = transactionQueue.then(runSerialized, runSerialized);
  transactionQueue = next.catch(() => {});
  return next;
}

/**
 * Reads SQLite PRAGMA user_version safely.
 */
export async function getSchemaVersion(db = null) {
  const targetDb = db || (await initializeDatabase());
  const row = await targetDb.getFirstAsync('PRAGMA user_version;');
  return Number(row?.user_version ?? 0);
}

/**
 * Runs pending schema migrations in ascending version order, updating PRAGMA user_version
 * only after each migration's DDL statements commit successfully.
 */
async function runPendingMigrations(db) {
  const currentVersion = await getSchemaVersion(db);
  const pending = MIGRATIONS.filter((m) => m.version > currentVersion).sort(
    (a, b) => a.version - b.version
  );

  for (const migration of pending) {
    if (migration.disableForeignKeys) {
      await db.execAsync('PRAGMA foreign_keys = OFF;');
    }
    try {
      await executeInTransaction(db, async (txn) => {
        for (const statement of migration.statements) {
          await txn.execAsync(statement);
        }
        await txn.execAsync(`PRAGMA user_version = ${Number(migration.version)};`);
      });
    } finally {
      if (migration.disableForeignKeys) {
        await db.execAsync('PRAGMA foreign_keys = ON;');
      }
    }
  }

  return getSchemaVersion(db);
}

/**
 * Initializes the singleton rentroost.db connection, enables foreign keys,
 * and applies any pending migrations. Safe against repeated/concurrent calls.
 */
export async function initializeDatabase() {
  if (isInitialized && dbInstance) {
    return dbInstance;
  }
  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    try {
      if (!dbInstance) {
        dbInstance = await SQLite.openDatabaseAsync(DATABASE_NAME);
      }
      await configureDatabaseConnection(dbInstance);
      await runPendingMigrations(dbInstance);
      isInitialized = true;
      return dbInstance;
    } catch (error) {
      isInitialized = false;
      if (dbInstance) {
        try {
          await dbInstance.closeAsync();
        } catch {
          // Ignore close cleanup errors
        }
        dbInstance = null;
      }
      throw new Error(
        `Failed to initialize SQLite database (${DATABASE_NAME}): ${
          error?.message || 'Unknown SQLite error'
        }`
      );
    } finally {
      initializationPromise = null;
    }
  })();

  return initializationPromise;
}

/**
 * Returns the active initialized SQLiteDatabase handle, initializing if needed.
 */
export async function getDatabase() {
  if (isInitialized && dbInstance) {
    return dbInstance;
  }
  return initializeDatabase();
}

/**
 * Closes the cached database connection cleanly (useful for tests or database reset).
 */
export async function closeDatabase() {
  const current = dbInstance;
  dbInstance = null;
  isInitialized = false;
  initializationPromise = null;
  if (current) {
    await current.closeAsync();
  }
}

export { DATABASE_NAME, LATEST_SCHEMA_VERSION };
