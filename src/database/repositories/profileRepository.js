import { getSchemaVersion, initializeDatabase } from '../database';
import {
  executeQuery,
  insertRecord,
  queryFirst,
  updateRecord,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { getAllProperties } from './propertyRepository';
import { getPhotoAvailability } from '../../utils/maintenancePhotoStorage';
import { validateBusinessForm, validateProfileForm } from '../../utils/validators';

export const DEFAULT_LANDLORD_PROFILE_ID = 'landlord_primary';

function cleanOptionalText(value) {
  const trimmed = String(value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Maps a raw SQLite landlord_profile row into normalized camelCase application fields.
 */
export function mapLandlordProfileRow(row) {
  if (!row) {
    return {
      id: '',
      fullName: '',
      phone: '',
      email: '',
      address: '',
      profilePhotoUri: '',
      city: '',
      state: '',
      pinCode: '',
      businessName: '',
      businessAddress: '',
      businessPhone: '',
      businessEmail: '',
      businessLogoUri: '',
      businessNotes: '',
      hasPersonalProfile: false,
      hasBusinessProfile: false,
      displayName: 'Landlord Profile',
      documentDisplayName: 'Property Owner',
      createdAt: '',
      updatedAt: '',
    };
  }

  const fullName = String(row.full_name || '').trim();
  const businessName = String(row.business_name || '').trim();
  const phone = String(row.phone || '').trim();
  const email = String(row.email || '').trim();
  const address = String(row.address || '').trim();
  const profilePhotoUri = String(row.profile_photo_uri || '').trim();
  const city = String(row.city || '').trim();
  const state = String(row.state || '').trim();
  const pinCode = String(row.pincode || '').trim();
  const businessAddress = String(row.business_address || '').trim();
  const businessPhone = String(row.business_phone || '').trim();
  const businessEmail = String(row.business_email || '').trim();
  const businessLogoUri = String(row.business_logo_uri || '').trim();
  const businessNotes = String(row.business_notes || '').trim();

  const hasPersonalProfile = Boolean(
    fullName || phone || email || address || city || state || pinCode || profilePhotoUri
  );
  const hasBusinessProfile = Boolean(
    businessName ||
      businessAddress ||
      businessPhone ||
      businessEmail ||
      businessLogoUri ||
      businessNotes
  );

  return {
    id: row.id,
    fullName,
    phone,
    email,
    address,
    profilePhotoUri,
    city,
    state,
    pinCode,
    businessName,
    businessAddress,
    businessPhone,
    businessEmail,
    businessLogoUri,
    businessNotes,
    hasPersonalProfile,
    hasBusinessProfile,
    displayName: fullName || businessName || 'Landlord Profile',
    documentDisplayName: businessName || fullName || 'Property Owner',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

async function getRawLandlordRow() {
  await initializeDatabase();
  return queryFirst(
    `SELECT * FROM ${TABLE_NAMES.LANDLORD_PROFILE} ORDER BY datetime(updated_at) DESC, datetime(created_at) DESC LIMIT 1;`
  );
}

/**
 * Loads the persisted landlord personal & business profile along with safe media availability checks.
 */
export async function getLandlordProfile() {
  const row = await getRawLandlordRow();
  const mapped = mapLandlordProfileRow(row);
  const [photoStatus, logoStatus] = await Promise.all([
    mapped.profilePhotoUri
      ? getPhotoAvailability(mapped.profilePhotoUri)
      : Promise.resolve({ exists: false }),
    mapped.businessLogoUri
      ? getPhotoAvailability(mapped.businessLogoUri)
      : Promise.resolve({ exists: false }),
  ]);

  return {
    ...mapped,
    profilePhotoAvailable: Boolean(photoStatus?.exists),
    businessLogoAvailable: Boolean(logoStatus?.exists),
  };
}

/**
 * Creates or updates the singleton landlord personal profile while preserving business details.
 */
export async function saveLandlordProfile(input = {}) {
  const normalizedInput = {
    ...input,
    mobile: input.mobile ?? input.phone ?? '',
  };
  const validation = validateProfileForm(normalizedInput);
  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Please check profile details.';
    const error = new Error(firstMsg);
    error.validationErrors = validation.errors;
    throw error;
  }

  const existing = await getRawLandlordRow();
  const personalFields = {
    full_name: String(input.fullName || '').trim(),
    phone: validation.normalizedMobile || String(normalizedInput.mobile || '').trim(),
    email: cleanOptionalText(input.email),
    address: cleanOptionalText(input.address),
    profile_photo_uri:
      input.profilePhotoUri !== undefined
        ? cleanOptionalText(input.profilePhotoUri)
        : existing?.profile_photo_uri ?? null,
    city: cleanOptionalText(input.city),
    state: cleanOptionalText(input.state),
    pincode: cleanOptionalText(input.pinCode),
  };

  if (existing?.id) {
    await updateRecord(TABLE_NAMES.LANDLORD_PROFILE, existing.id, personalFields);
  } else {
    await insertRecord(TABLE_NAMES.LANDLORD_PROFILE, {
      id: DEFAULT_LANDLORD_PROFILE_ID,
      ...personalFields,
      business_name: null,
      business_address: null,
      business_phone: null,
      business_email: null,
      business_logo_uri: null,
      business_notes: null,
    });
  }

  return getLandlordProfile();
}

/**
 * Creates or updates optional rental business details (supports individual landlords without GST).
 */
export async function saveBusinessInfo(input = {}) {
  const validation = validateBusinessForm(input);
  if (!validation.isValid) {
    const firstMsg =
      Object.values(validation.errors)[0] || 'Please check rental business details.';
    const error = new Error(firstMsg);
    error.validationErrors = validation.errors;
    throw error;
  }

  const existing = await getRawLandlordRow();
  const businessFields = {
    business_name: cleanOptionalText(input.businessName),
    business_address: cleanOptionalText(input.businessAddress),
    business_phone: cleanOptionalText(input.businessPhone),
    business_email: cleanOptionalText(input.businessEmail),
    business_logo_uri:
      input.businessLogoUri !== undefined
        ? cleanOptionalText(input.businessLogoUri)
        : existing?.business_logo_uri ?? null,
    business_notes: cleanOptionalText(input.businessNotes),
  };

  if (existing?.id) {
    await updateRecord(TABLE_NAMES.LANDLORD_PROFILE, existing.id, businessFields);
  } else {
    await insertRecord(TABLE_NAMES.LANDLORD_PROFILE, {
      id: DEFAULT_LANDLORD_PROFILE_ID,
      full_name: null,
      phone: null,
      email: null,
      address: null,
      profile_photo_uri: null,
      city: null,
      state: null,
      pincode: null,
      ...businessFields,
    });
  }

  return getLandlordProfile();
}

/**
 * Returns landlord ownership information paired cleanly with existing properties in SQLite
 * (no duplicate property ownership tables).
 */
export async function getPropertyOwnerOverview() {
  const db = await initializeDatabase();
  const [profile, properties, schemaVersion, flatAgg] = await Promise.all([
    getLandlordProfile(),
    getAllProperties(),
    getSchemaVersion(db),
    executeQuery(
      `SELECT
         COUNT(*) AS total_flats,
         SUM(CASE WHEN LOWER(COALESCE(status, 'vacant')) = 'occupied' THEN 1 ELSE 0 END) AS occupied_flats
       FROM ${TABLE_NAMES.FLATS};`
    ),
  ]);

  const totalsRow = flatAgg?.[0] || {};
  const totalFlats = Number(totalsRow.total_flats || 0);
  const occupiedFlats = Number(totalsRow.occupied_flats || 0);

  return {
    profile,
    properties,
    stats: {
      totalProperties: properties.length,
      totalFlats,
      occupiedFlats,
      vacantFlats: Math.max(0, totalFlats - occupiedFlats),
      schemaVersion,
    },
  };
}
