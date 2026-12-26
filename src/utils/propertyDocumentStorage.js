import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export const MAX_PROPERTY_DOC_BYTES = 15 * 1024 * 1024; // 15 MB
export const PROPERTY_DOCS_DIR = 'property_documents';
export const PROPERTY_PHOTOS_DIR = 'property_photos';
export const EXPENSE_RECEIPTS_DIR = 'expense_receipts';

const MANAGED_PROPERTY_STORAGE_DIRS = [
  PROPERTY_DOCS_DIR,
  PROPERTY_PHOTOS_DIR,
  EXPENSE_RECEIPTS_DIR,
];

function sanitizeSlug(value = 'property_file') {
  const cleaned = String(value || 'property_file')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'property_file';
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
  return '.jpg';
}

/**
 * Validates that a selected property document, photo, or expense receipt is a supported
 * PDF or image within safe local storage limits.
 */
export function validatePropertyAsset(asset, { imagesOnly = false } = {}) {
  if (!asset || typeof asset !== 'object' || !asset.uri) {
    throw new Error('No file was selected.');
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

  if (imagesOnly && !isImage) {
    throw new Error('Only image files (JPG, PNG, WEBP) are supported for property photos.');
  }

  if (mime && !isPdf && !isImage) {
    throw new Error('Only PDF and image files (JPG, PNG, WEBP) are supported.');
  }
  if (!mime && !isPdf && !isImage) {
    throw new Error('Select a valid PDF or image file.');
  }

  const rawSize = asset.size ?? asset.fileSize;
  if (typeof rawSize === 'number') {
    if (rawSize <= 0) {
      throw new Error('Selected file appears to be empty.');
    }
    if (rawSize > MAX_PROPERTY_DOC_BYTES) {
      throw new Error('Selected file exceeds the 15 MB size limit.');
    }
  }

  const resolvedMime = isPdf ? 'application/pdf' : mime || 'image/jpeg';
  const resolvedExt = getFileExtension(fileName || uriLower, resolvedMime);

  return {
    uri: String(asset.uri),
    name: fileName || `property_file_${Date.now()}${resolvedExt}`,
    mimeType: resolvedMime,
    size: typeof rawSize === 'number' ? rawSize : 0,
  };
}

/**
 * Copies a local document or photo into RentRoost private app document storage without
 * logging contents or uploading externally.
 */
export async function persistPropertyAsset(
  asset,
  { directory = PROPERTY_DOCS_DIR, hint = 'property_doc', imagesOnly = false } = {}
) {
  const validated = validatePropertyAsset(asset, { imagesOnly });

  if (Platform.OS === 'web') {
    return {
      ...validated,
      persisted: false,
    };
  }

  const targetDirName = MANAGED_PROPERTY_STORAGE_DIRS.includes(directory)
    ? directory
    : PROPERTY_DOCS_DIR;
  const docsDir = new Directory(Paths.document, targetDirName);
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
    throw new Error('Unable to verify saved file in private local app storage.');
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
 * Opens Android document picker or photo picker with minimal permissions
 * and persists the file into RentRoost private storage.
 */
export async function pickAndPersistPropertyDocument({
  source = 'document',
  directory = PROPERTY_DOCS_DIR,
  hint = 'property_doc',
  imagesOnly = false,
} = {}) {
  try {
    if (imagesOnly || source === 'gallery' || source === 'library' || source === 'camera') {
      const isCamera = source === 'camera';
      const perm = isCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm?.granted) {
        return {
          canceled: true,
          permissionDenied: true,
          error: isCamera
            ? 'Camera access is denied. Enable Camera permission in Android Settings to capture photos.'
            : 'Photo library access is denied. Enable Photos permission in Android Settings to select images.',
        };
      }

      const result = isCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });

      if (!result || result.canceled || !Array.isArray(result.assets) || result.assets.length === 0) {
        return { canceled: true, permissionDenied: false, asset: null };
      }

      const stored = await persistPropertyAsset(result.assets[0], {
        directory,
        hint,
        imagesOnly,
      });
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

    const stored = await persistPropertyAsset(picked.assets[0], {
      directory,
      hint,
      imagesOnly: false,
    });
    return { canceled: false, permissionDenied: false, asset: stored };
  } catch (error) {
    return {
      canceled: true,
      permissionDenied: false,
      error: error?.message || 'Unable to attach property file.',
    };
  }
}

/**
 * Checks whether an attached local file still exists on disk without crashing.
 */
export function inspectPropertyDocumentFile(fileUri = '') {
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
 * Opens an attached property PDF or image locally on Android via system preview, print viewer, or share sheet.
 */
export async function viewPropertyDocumentFile(
  fileUri = '',
  { title = 'Property Document', mimeType = '' } = {}
) {
  const status = inspectPropertyDocumentFile(fileUri);
  if (!status.exists) {
    throw new Error(
      'This file is missing from local storage. Database records only store its path; re-attach the file to view it.'
    );
  }

  const lowerMime = String(mimeType || '').toLowerCase();
  const isPdf = lowerMime.includes('pdf') || status.uri.toLowerCase().endsWith('.pdf');

  try {
    const file = new File(status.uri);
    if (typeof file.canPreview === 'function' && typeof file.preview === 'function') {
      const canPrev = await file.canPreview({
        mimeType: isPdf ? 'application/pdf' : mimeType || 'image/*',
      });
      if (canPrev) {
        await file.preview({
          title,
          mimeType: isPdf ? 'application/pdf' : mimeType || 'image/*',
        });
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
 * Safely deletes a locally stored property file from RentRoost managed private folders.
 */
export async function deleteStoredPropertyFile(fileUri = '') {
  if (!fileUri || Platform.OS === 'web') return false;
  try {
    const file = new File(String(fileUri).trim());
    const uriStr = String(file.uri || '');
    const isManaged = MANAGED_PROPERTY_STORAGE_DIRS.some((dir) => uriStr.includes(dir));
    if (file.exists && isManaged) {
      await file.delete();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
