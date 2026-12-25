import { Linking, Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export const MAX_MAINTENANCE_PHOTO_BYTES = 15 * 1024 * 1024; // 15 MB
const MAINTENANCE_PHOTOS_DIR = 'maintenance_photos';

function sanitizeFileBase(value = 'repair_photo') {
  const cleaned = String(value || 'repair_photo')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'repair_photo';
}

function getPhotoExtension(asset) {
  const name = String(asset?.fileName || asset?.name || asset?.uri || '')
    .trim()
    .toLowerCase();
  for (const ext of ['.jpg', '.jpeg', '.png', '.webp', '.heic']) {
    if (name.endsWith(ext)) return ext;
  }
  const mime = String(asset?.mimeType || '').toLowerCase();
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';
  return '.jpg';
}

/**
 * Validates that a picked image asset is an image within acceptable size bounds.
 */
export function validatePhotoAsset(asset) {
  if (!asset || typeof asset !== 'object' || !asset.uri) {
    throw new Error('No photograph selected.');
  }

  const mime = String(asset.mimeType || '').trim().toLowerCase();
  const isImageMime = !mime || mime.startsWith('image/');
  if (!isImageMime) {
    throw new Error('Unsupported file type. Please choose an image photograph.');
  }

  if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_MAINTENANCE_PHOTO_BYTES) {
    throw new Error('Selected photograph exceeds the 15 MB limit.');
  }

  return {
    uri: String(asset.uri),
    fileName:
      String(asset.fileName || asset.name || '').trim() ||
      `repair_photo_${Date.now()}${getPhotoExtension(asset)}`,
    mimeType: mime || 'image/jpeg',
    fileSize: typeof asset.fileSize === 'number' ? asset.fileSize : 0,
  };
}

/**
 * Copies a local image asset into RentRoost persistent app storage without remote uploads.
 */
export async function persistMaintenancePhoto(asset, hint = 'repair') {
  const validated = validatePhotoAsset(asset);

  if (Platform.OS === 'web') {
    return {
      ...validated,
      persisted: false,
    };
  }

  try {
    const dir = new Directory(Paths.document, MAINTENANCE_PHOTOS_DIR);
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }

    const ext = getPhotoExtension(validated);
    const fileName = `${sanitizeFileBase(hint)}_${Date.now()}_${Math.floor(
      Math.random() * 100000
    )}${ext}`;

    const sourceFile = new File(validated.uri);
    const destinationFile = new File(dir, fileName);

    if (sourceFile.uri === destinationFile.uri && destinationFile.exists) {
      const info = destinationFile.info();
      return {
        uri: destinationFile.uri,
        fileName: validated.fileName,
        mimeType: validated.mimeType,
        fileSize: info?.size ?? validated.fileSize,
        persisted: true,
      };
    }

    await sourceFile.copy(destinationFile, { overwrite: true });

    if (!destinationFile.exists) {
      throw new Error('Copied image file could not be verified in local storage.');
    }

    const info = destinationFile.info();
    return {
      uri: destinationFile.uri,
      fileName: validated.fileName || fileName,
      mimeType: validated.mimeType,
      fileSize: info?.size ?? validated.fileSize,
      persisted: true,
    };
  } catch (error) {
    throw new Error(
      `Unable to save photograph locally on device: ${error?.message || 'Storage error'}`
    );
  }
}

/**
 * Requests media library or camera permissions and picks a local maintenance photo.
 */
export async function pickMaintenancePhoto({
  source = 'library',
  hint = 'repair',
} = {}) {
  try {
    const isCamera = source === 'camera';
    const permResult = isCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permResult?.granted) {
      return {
        canceled: true,
        permissionDenied: true,
        canAskAgain: permResult?.canAskAgain !== false,
        error: isCamera
          ? 'Camera permission is denied. Enable Camera access in Android Settings to capture repair photos.'
          : 'Photo library permission is denied. Enable Photos access in Android Settings to attach repair pictures.',
      };
    }

    const pickerResult = isCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.8,
          allowsEditing: false,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.8,
          allowsEditing: false,
        });

    if (
      !pickerResult ||
      pickerResult.canceled ||
      !Array.isArray(pickerResult.assets) ||
      pickerResult.assets.length === 0
    ) {
      return { canceled: true, permissionDenied: false, asset: null };
    }

    const stored = await persistMaintenancePhoto(pickerResult.assets[0], hint);
    return {
      canceled: false,
      permissionDenied: false,
      asset: stored,
    };
  } catch (error) {
    return {
      canceled: true,
      permissionDenied: false,
      error: error?.message || 'Unable to select photograph.',
    };
  }
}

/**
 * Safely checks whether an attached photo file still exists on local storage.
 */
export function getPhotoAvailability(fileUri) {
  if (!fileUri || Platform.OS === 'web') {
    return { exists: Boolean(fileUri), size: 0 };
  }
  try {
    const file = new File(fileUri);
    const info = file.info();
    return {
      exists: Boolean(file.exists && info?.exists !== false),
      size: Number(info?.size) || 0,
    };
  } catch {
    return { exists: false, size: 0 };
  }
}

/**
 * Safely removes a local photograph file when an attachment is deleted.
 */
export async function deleteStoredPhoto(fileUri) {
  if (!fileUri || Platform.OS === 'web') return;
  try {
    const file = new File(fileUri);
    if (file.exists && typeof file.delete === 'function') {
      file.delete();
    }
  } catch {
    // Non-fatal if OS already purged or file was moved
  }
}

/**
 * Opens Android App Settings when photo/camera permission was denied permanently.
 */
export async function openPhotoPermissionsSettings() {
  try {
    if (typeof Linking?.openSettings === 'function') {
      await Linking.openSettings();
      return true;
    }
  } catch {
    // Non-fatal
  }
  return false;
}
