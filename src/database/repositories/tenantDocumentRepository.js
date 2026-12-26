import {
  executeQuery,
  generateId,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { recordTenantActivity } from './tenantActivityRepository';
import {
  deleteStoredTenantDocument,
  inspectTenantDocument,
} from '../../utils/tenantDocumentStorage';
import {
  TENANT_DOCUMENT_TYPES,
  validateTenantDocumentInput,
} from '../../utils/validators';

export { TENANT_DOCUMENT_TYPES };

function mapTenantDocumentRow(row) {
  if (!row) return null;
  const fileUri = row.file_uri || '';
  const availability = inspectTenantDocument(fileUri);

  return {
    id: row.id,
    tenantId: row.tenant_id,
    documentType: row.document_type || 'Other',
    title: row.title || row.file_name || 'Document',
    fileUri,
    fileName: row.file_name || '',
    mimeType: row.mime_type || '',
    fileSize:
      availability.exists && availability.size > 0
        ? availability.size
        : Number(row.file_size) || 0,
    fileExists: Boolean(availability.exists),
    notes: row.notes || '',
    createdAt: row.created_at || '',
  };
}

/**
 * Saves tenant document metadata in SQLite and records a non-duplicate timeline entry.
 */
export async function addTenantDocument(input = {}) {
  const tenantId = String(input.tenantId ?? input.tenant_id ?? '').trim();
  if (!tenantId) {
    throw new Error('A valid tenant ID is required.');
  }

  const title = String(input.title || input.fileName || '').trim();
  const documentType = String(input.documentType || 'Other').trim();
  const fileUri = String(input.fileUri || '').trim();
  const fileName = String(input.fileName || '').trim() || 'document';
  const mimeType = String(input.mimeType || '').trim();
  const fileSize = Math.max(0, Number(input.fileSize) || 0);
  const notes = String(input.notes || '').trim();

  const validation = validateTenantDocumentInput({ title, documentType, fileUri });
  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Invalid document details.';
    const err = new Error(firstMsg);
    err.validationErrors = validation.errors;
    throw err;
  }

  const docId = generateId('tdoc');
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const tenant = await queryFirst(
      `SELECT id, full_name FROM ${TABLE_NAMES.TENANTS} WHERE id = ? LIMIT 1;`,
      [tenantId],
      txn
    );
    if (!tenant) {
      throw new Error('Selected tenant does not exist.');
    }

    await runStatement(
      `INSERT INTO ${TABLE_NAMES.TENANT_DOCUMENTS} (
         id, tenant_id, document_type, title, file_uri, file_name, mime_type, file_size, notes, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        docId,
        tenantId,
        documentType,
        title,
        fileUri,
        fileName,
        mimeType || null,
        fileSize,
        notes || null,
        nowIso,
      ],
      txn
    );

    await recordTenantActivity(
      {
        tenantId,
        eventType: 'document_added',
        title: `Document Attached (${documentType})`,
        description: `${title} (${fileName}) saved to local storage.`,
        eventDate: nowIso.slice(0, 10),
        dedupeKey: `doc_added:${docId}`,
      },
      txn
    );
  });

  return getTenantDocumentById(docId);
}

/**
 * Retrieves a single tenant document row by ID.
 */
export async function getTenantDocumentById(documentId) {
  if (!documentId || typeof documentId !== 'string' || !documentId.trim()) {
    return null;
  }
  const row = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.TENANT_DOCUMENTS} WHERE id = ? LIMIT 1;`,
    [documentId.trim()]
  );
  return mapTenantDocumentRow(row);
}

/**
 * Lists all local documents linked to a tenant, including live local availability flags.
 */
export async function getTenantDocuments(tenantId) {
  if (!tenantId || typeof tenantId !== 'string' || !tenantId.trim()) {
    return [];
  }
  const rows = await executeQuery(
    `SELECT * FROM ${TABLE_NAMES.TENANT_DOCUMENTS}
     WHERE tenant_id = ?
     ORDER BY datetime(created_at) DESC;`,
    [tenantId.trim()]
  );
  return rows.map(mapTenantDocumentRow);
}

/**
 * Removes a tenant document record from SQLite and cleans up its private local copy.
 */
export async function deleteTenantDocument(documentId) {
  const id = String(documentId || '').trim();
  if (!id) {
    throw new Error('Document ID is required.');
  }

  let removedDoc = null;
  const nowIso = new Date().toISOString();

  await runTransaction(async (txn) => {
    const existing = await queryFirst(
      `SELECT * FROM ${TABLE_NAMES.TENANT_DOCUMENTS} WHERE id = ? LIMIT 1;`,
      [id],
      txn
    );
    if (!existing) {
      throw new Error('Document record not found.');
    }
    removedDoc = existing;

    await runStatement(
      `DELETE FROM ${TABLE_NAMES.TENANT_DOCUMENTS} WHERE id = ?;`,
      [id],
      txn
    );

    await recordTenantActivity(
      {
        tenantId: existing.tenant_id,
        eventType: 'document_removed',
        title: `Document Removed (${existing.document_type})`,
        description: `${existing.title || existing.file_name || 'Document'} removed.`,
        eventDate: nowIso.slice(0, 10),
        dedupeKey: `doc_removed:${id}`,
      },
      txn
    );
  });

  if (removedDoc?.file_uri) {
    await deleteStoredTenantDocument(removedDoc.file_uri);
  }

  return { deleted: true, id };
}
