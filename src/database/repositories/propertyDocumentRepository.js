import { initializeDatabase } from '../database';
import {
  executeQuery,
  generateId,
  queryFirst,
  runStatement,
  runTransaction,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import {
  deleteStoredPropertyFile,
  inspectPropertyDocumentFile,
} from '../../utils/propertyDocumentStorage';
import {
  PROPERTY_DOCUMENT_TYPES,
  validatePropertyDocumentInput,
} from '../../utils/validators';
import { recordPropertyActivity } from './propertyActivityRepository';

export { PROPERTY_DOCUMENT_TYPES };

export function mapPropertyDocumentRow(row) {
  if (!row) return null;
  const fileCheck = inspectPropertyDocumentFile(row.file_uri);
  return {
    id: row.id,
    propertyId: row.property_id,
    documentType: row.document_type,
    title: row.title,
    fileUri: row.file_uri,
    fileName: row.file_name || '',
    mimeType: row.mime_type || '',
    fileSize: Number(row.file_size) || fileCheck.size || 0,
    notes: row.notes || '',
    existsOnDisk: fileCheck.exists,
    createdAt: row.created_at,
  };
}

/**
 * Attaches metadata & private file URI for a property document (ownership, tax, insurance, etc.).
 */
export async function addPropertyDocument(payload = {}) {
  const {
    propertyId,
    documentType = 'Other',
    title,
    fileUri,
    fileName = '',
    mimeType = '',
    fileSize = 0,
    notes = '',
  } = payload;

  const validation = validatePropertyDocumentInput({
    documentType,
    title,
    fileUri,
  });
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid property document.';
    throw new Error(firstError);
  }

  await initializeDatabase();

  const property = await queryFirst(
    `SELECT id, property_name FROM ${TABLE_NAMES.PROPERTIES} WHERE id = ? LIMIT 1;`,
    [propertyId]
  );
  if (!property) {
    throw new Error('Property record not found.');
  }

  const nowIso = new Date().toISOString();
  const id = generateId('pdoc');
  const trimmedTitle = String(title).trim();

  await runTransaction(async (txn) => {
    await runStatement(
      `INSERT INTO ${TABLE_NAMES.PROPERTY_DOCUMENTS} (
        id, property_id, document_type, title, file_uri, file_name, mime_type, file_size, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        propertyId,
        documentType,
        trimmedTitle,
        String(fileUri).trim(),
        String(fileName || '').trim(),
        String(mimeType || '').trim(),
        Math.max(0, Number(fileSize) || 0),
        String(notes || '').trim(),
        nowIso,
      ],
      txn
    );
  });

  await recordPropertyActivity({
    propertyId,
    eventType: 'document_added',
    title: `Document Attached: ${trimmedTitle}`,
    description: `${documentType} saved locally for ${property.property_name}.`,
    eventDate: nowIso.slice(0, 10),
    dedupeKey: `property_doc_added:${id}`,
    metadata: { documentId: id, documentType },
  });

  const saved = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.PROPERTY_DOCUMENTS} WHERE id = ? LIMIT 1;`,
    [id]
  );
  return mapPropertyDocumentRow(saved);
}

/**
 * Lists locally stored documents attached to a property.
 */
export async function getPropertyDocuments(propertyId, { documentType } = {}) {
  if (!propertyId) return [];
  await initializeDatabase();

  const conditions = ['property_id = ?'];
  const params = [propertyId];

  if (documentType && PROPERTY_DOCUMENT_TYPES.includes(documentType)) {
    conditions.push('document_type = ?');
    params.push(documentType);
  }

  const rows = await executeQuery(
    `SELECT * FROM ${TABLE_NAMES.PROPERTY_DOCUMENTS}
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC;`,
    params
  );

  return rows.map(mapPropertyDocumentRow);
}

/**
 * Fetches a single property document by ID.
 */
export async function getPropertyDocumentById(documentId) {
  if (!documentId) return null;
  await initializeDatabase();
  const row = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.PROPERTY_DOCUMENTS} WHERE id = ? LIMIT 1;`,
    [documentId]
  );
  return mapPropertyDocumentRow(row);
}

/**
 * Removes a property document record and deletes any managed private file copy.
 */
export async function deletePropertyDocument(documentId, { deleteLocalFile = true } = {}) {
  if (!documentId) {
    throw new Error('Document ID is required.');
  }
  await initializeDatabase();

  const existing = await queryFirst(
    `SELECT * FROM ${TABLE_NAMES.PROPERTY_DOCUMENTS} WHERE id = ? LIMIT 1;`,
    [documentId]
  );
  if (!existing) {
    throw new Error('Property document not found.');
  }

  await runTransaction(async (txn) => {
    await runStatement(
      `DELETE FROM ${TABLE_NAMES.PROPERTY_DOCUMENTS} WHERE id = ?;`,
      [documentId],
      txn
    );
  });

  if (deleteLocalFile && existing.file_uri) {
    await deleteStoredPropertyFile(existing.file_uri);
  }

  await recordPropertyActivity({
    propertyId: existing.property_id,
    eventType: 'document_removed',
    title: `Document Removed: ${existing.title}`,
    description: `${existing.document_type} removed from property documents.`,
    eventDate: new Date().toISOString().slice(0, 10),
    dedupeKey: `property_doc_removed:${existing.id}`,
    metadata: { documentId: existing.id, documentType: existing.document_type },
  });

  return { deleted: true, id: existing.id };
}
