import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export const MAX_TENANT_DOC_BYTES = 15 * 1024 * 1024; // 15 MB
const TENANT_DOCS_DIR = 'tenant_documents';

function sanitizeSlug(value = 'tenant_doc') {
  const cleaned = String(value || 'tenant_doc')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'tenant_doc';
}

function getFileExtension(name = '', mimeType = '') {
  const lower = String(name || '').trim().toLowerCase();
  for (const ext of ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic']) {
    if (lower.endsWith(ext)) return ext;
  }
  const mime = String(mimeType || '').trim().toLowerCase();
  if (mime.includes('pdf')) return '.pdf';
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';
  return '.pdf';
}

/**
 * Validates that a selected tenant document is a supported PDF or image within safe size limits.
 */
export function validateTenantDocumentAsset(asset) {
  if (!asset || typeof asset !== 'object' || !asset.uri) {
    throw new Error('No document file was selected.');
  }

  const mime = String(asset.mimeType || '').trim().toLowerCase();
  const fileName = String(asset.fileName || asset.name || '').trim();
  const uriLower = String(asset.uri || '').trim().toLowerCase();

  const isPdf =
    mime === 'application/pdf' ||
    mime.includes('/pdf') ||
    fileName.toLowerCase().endsWith('.pdf') ||
    uriLower.endsWith('.pdf');
  const isImage =
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|heic)$/i.test(fileName || uriLower);

  if (mime && !isPdf && !isImage) {
    throw new Error('Only PDF and image files (JPG, PNG, WEBP) are supported.');
  }
  if (!mime && !isPdf && !isImage) {
    throw new Error('Select a valid PDF or image document file.');
  }

  const rawSize = asset.size ?? asset.fileSize;
  if (typeof rawSize === 'number') {
    if (rawSize <= 0) {
      throw new Error('Selected document file appears to be empty.');
    }
    if (rawSize > MAX_TENANT_DOC_BYTES) {
      throw new Error('Selected document exceeds the 15 MB limit.');
    }
  }

  const resolvedMime = isPdf ? 'application/pdf' : mime || 'image/jpeg';
  const resolvedExt = getFileExtension(fileName || uriLower, resolvedMime);

  return {
    uri: String(asset.uri),
    name: fileName || `tenant_doc_${Date.now()}${resolvedExt}`,
    mimeType: resolvedMime,
    size: typeof rawSize === 'number' ? rawSize : 0,
  };
}

/**
 * Copies a local tenant document into RentRoost private app document storage without
 * logging contents or uploading to remote servers.
 */
export async function persistTenantDocument(asset, hint = 'tenant_doc') {
  const validated = validateTenantDocumentAsset(asset);

  if (Platform.OS === 'web') {
    return {
      ...validated,
      persisted: false,
    };
  }

  const docsDir = new Directory(Paths.document, TENANT_DOCS_DIR);
  if (!docsDir.exists) {
    docsDir.create({ intermediates: true, idempotent: true });
  }

  const ext = getFileExtension(validated.name, validated.mimeType);
  const storedName = `${sanitizeSlug(hint)}_${Date.now()}_${Math.floor(
    Math.random() * 100000
  )}${ext}`;

  const sourceFile = new File(validated.uri);
  const destinationFile = new File(docsDir, storedName);

  if (sourceFile.uri === destinationFile.uri && destinationFile.exists) {
    const info = destinationFile.info();
    return {
      uri: destinationFile.uri,
      name: validated.name,
      mimeType: validated.mimeType,
      size: info?.size ?? validated.size,
      persisted: true,
    };
  }

  await sourceFile.copy(destinationFile, { overwrite: true });

  if (!destinationFile.exists) {
    throw new Error('Unable to verify saved document in local device storage.');
  }

  const info = destinationFile.info();
  return {
    uri: destinationFile.uri,
    name: validated.name,
    mimeType: validated.mimeType,
    size: info?.size ?? validated.size,
    persisted: true,
  };
}

/**
 * Opens Android file picker or photo library with minimal required permissions
 * and saves the selected document privately inside app storage.
 */
export async function pickAndPersistTenantDocument({
  source = 'document',
  hint = 'tenant_doc',
} = {}) {
  try {
    if (source === 'gallery' || source === 'library' || source === 'camera') {
      const isCamera = source === 'camera';
      const perm = isCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm?.granted) {
        return {
          canceled: true,
          permissionDenied: true,
          error: isCamera
            ? 'Camera access is denied. Enable Camera permission in Android Settings to capture document photos.'
            : 'Photo library access is denied. Enable Photos permission in Android Settings to attach document images.',
        };
      }

      const result = isCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });

      if (!result || result.canceled || !Array.isArray(result.assets) || result.assets.length === 0) {
        return { canceled: true, permissionDenied: false, asset: null };
      }

      const stored = await persistTenantDocument(result.assets[0], hint);
      return { canceled: false, permissionDenied: false, asset: stored };
    }

    const picked = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (!picked || picked.canceled || !Array.isArray(picked.assets) || picked.assets.length === 0) {
      return { canceled: true, permissionDenied: false, asset: null };
    }

    const stored = await persistTenantDocument(picked.assets[0], hint);
    return { canceled: false, permissionDenied: false, asset: stored };
  } catch (error) {
    return {
      canceled: true,
      permissionDenied: false,
      error: error?.message || 'Unable to attach document.',
    };
  }
}

/**
 * Checks whether an attached local tenant document file still exists without crashing.
 */
export function inspectTenantDocument(fileUri = '') {
  const cleaned = String(fileUri || '').trim();
  if (!cleaned) {
    return { exists: false, uri: '', size: 0 };
  }
  if (Platform.OS === 'web') {
    return { exists: true, uri: cleaned, size: 0 };
  }
  try {
    const file = new File(cleaned);
    const info = file.info();
    return {
      exists: Boolean(file.exists && info?.exists !== false),
      uri: file.uri || cleaned,
      size: Number(info?.size) || 0,
    };
  } catch {
    return { exists: false, uri: cleaned, size: 0 };
  }
}

/**
 * Opens an attached PDF or image locally on Android via system preview, print viewer, or share sheet.
 */
export async function viewTenantDocument(
  fileUri = '',
  { title = 'Tenant Document', mimeType = '' } = {}
) {
  const status = inspectTenantDocument(fileUri);
  if (!status.exists) {
    throw new Error(
      'This document file is missing from local storage. Attach the document again to view it.'
    );
  }

  const lowerMime = String(mimeType || '').toLowerCase();
  const isPdf = lowerMime.includes('pdf') || status.uri.toLowerCase().endsWith('.pdf');

  try {
    const file = new File(status.uri);
    if (typeof file.canPreview === 'function' && typeof file.preview === 'function') {
      const canPrev = await file.canPreview({ mimeType: isPdf ? 'application/pdf' : mimeType || 'image/*' });
      if (canPrev) {
        await file.preview({ title, mimeType: isPdf ? 'application/pdf' : mimeType || 'image/*' });
        return { method: 'preview', uri: status.uri };
      }
    }
  } catch {
    // Fall back cleanly below
  }

  if (isPdf) {
    try {
      await Print.printAsync({ uri: status.uri });
      return { method: 'print', uri: status.uri };
    } catch {
      // Fall back to Share sheet
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('No document viewer or share sheet handler is available on this device.');
  }

  await Sharing.shareAsync(status.uri, {
    mimeType: isPdf ? 'application/pdf' : mimeType || 'image/*',
    dialogTitle: title,
  });

  return { method: 'share', uri: status.uri };
}

/**
 * Safely deletes a locally stored tenant document file from private RentRoost storage.
 */
export async function deleteStoredTenantDocument(fileUri = '') {
  if (!fileUri || Platform.OS === 'web') return false;
  try {
    const file = new File(String(fileUri).trim());
    if (file.exists && String(file.uri || '').includes(TENANT_DOCS_DIR)) {
      await file.delete();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
