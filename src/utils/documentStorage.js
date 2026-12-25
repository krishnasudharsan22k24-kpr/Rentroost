import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export const MAX_AGREEMENT_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
const AGREEMENTS_DIR_NAME = 'agreements';

function sanitizeFileBase(value = 'agreement') {
  const cleaned = String(value || 'agreement')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'agreement';
}

function isPdfExtension(fileName = '') {
  return String(fileName || '').trim().toLowerCase().endsWith('.pdf');
}

/**
 * Validates that a picked document asset is a non-empty PDF within size limits.
 */
export function validatePdfAsset(asset) {
  if (!asset || typeof asset !== 'object' || !asset.uri) {
    throw new Error('No document selected. Please pick a valid PDF file.');
  }

  const mime = String(asset.mimeType || '').trim().toLowerCase();
  const name = String(asset.name || '').trim();
  const hasPdfMime = mime === 'application/pdf' || mime.includes('/pdf');
  const hasPdfName = isPdfExtension(name) || isPdfExtension(asset.uri);

  if (mime && !hasPdfMime) {
    throw new Error('Invalid file type. Only PDF (.pdf) documents are supported.');
  }
  if (!hasPdfMime && !hasPdfName) {
    throw new Error('Selected file must be a PDF (.pdf) document.');
  }

  if (typeof asset.size === 'number') {
    if (asset.size <= 0) {
      throw new Error('Selected PDF file is empty (0 bytes).');
    }
    if (asset.size > MAX_AGREEMENT_PDF_BYTES) {
      throw new Error('Selected PDF exceeds the 15 MB file size limit.');
    }
  }

  return {
    uri: String(asset.uri),
    name: name || 'rental_agreement.pdf',
    size: typeof asset.size === 'number' ? asset.size : null,
    mimeType: 'application/pdf',
  };
}

/**
 * Copies a picked PDF from cache/content storage into persistent app document storage
 * so the agreement PDF remains available after application restarts.
 */
export async function persistAgreementDocument(asset, agreementHint = 'agreement') {
  const validated = validatePdfAsset(asset);

  if (Platform.OS === 'web') {
    return {
      ...validated,
      persisted: false,
    };
  }

  try {
    const agreementsDir = new Directory(Paths.document, AGREEMENTS_DIR_NAME);
    if (!agreementsDir.exists) {
      agreementsDir.create({ intermediates: true, idempotent: true });
    }

    const baseName = sanitizeFileBase(agreementHint);
    const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const fileName = `${baseName}_${uniqueSuffix}.pdf`;

    const sourceFile = new File(validated.uri);
    const destinationFile = new File(agreementsDir, fileName);

    if (sourceFile.uri === destinationFile.uri && destinationFile.exists) {
      const info = destinationFile.info();
      return {
        uri: destinationFile.uri,
        name: validated.name,
        size: info?.size ?? validated.size,
        mimeType: 'application/pdf',
        persisted: true,
      };
    }

    await sourceFile.copy(destinationFile, { overwrite: true });

    if (!destinationFile.exists) {
      throw new Error('Copied PDF file could not be verified in persistent storage.');
    }

    const destInfo = destinationFile.info();
    return {
      uri: destinationFile.uri,
      name: validated.name,
      size: destInfo?.size ?? validated.size,
      mimeType: 'application/pdf',
      persisted: true,
    };
  } catch (error) {
    throw new Error(
      `Failed to save agreement PDF to persistent storage: ${
        error?.message || 'File copy error'
      }`
    );
  }
}

/**
 * Safely checks whether a stored agreement PDF URI exists on device storage.
 */
export function inspectAgreementDocument(uri = '') {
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
 * Opens the persisted agreement PDF using native preview, Android Print viewer, or share sheet.
 */
export async function viewAgreementDocument(uri = '', title = 'Rental Agreement') {
  const status = inspectAgreementDocument(uri);
  if (!status.exists) {
    throw new Error(
      'Agreement PDF is missing or was removed from device storage. Attach the PDF again to view it.'
    );
  }

  try {
    const file = new File(status.uri);
    if (typeof file.canPreview === 'function') {
      const canNativePreview = await file.canPreview({ mimeType: 'application/pdf' });
      if (canNativePreview && typeof file.preview === 'function') {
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
    // Final fallback via Android Share sheet if no native viewer/print handler responds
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
 * Shares the persisted agreement PDF via native Android/iOS share sheet.
 */
export async function shareAgreementDocument(
  uri = '',
  dialogTitle = 'Share Rental Agreement PDF'
) {
  const status = inspectAgreementDocument(uri);
  if (!status.exists) {
    throw new Error(
      'Agreement PDF is missing or was removed from device storage. Attach the PDF again before sharing.'
    );
  }

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('File sharing is not supported on this device.');
  }

  await Sharing.shareAsync(status.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });

  return { shared: true, uri: status.uri };
}
