/**
 * Shared validation rules and domain constants for RentRoost Property, Flat, and Tenant forms.
 */

export const PROPERTY_TYPES = [
  'Apartment',
  'Independent House',
  'Villa',
  'Commercial Building',
  'Other',
];

export const TENANT_STATUSES = ['Active', 'Inactive'];

const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/;
const INDIAN_MOBILE_REGEX = /^[6-9][0-9]{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_ISO_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const INTEGER_REGEX = /^\d+$/;

/**
 * Strips common Indian country/trunk prefixes (+91, 91, leading 0) and whitespace/dashes.
 */
export function normalizeIndianMobile(value = '') {
  const digitsOnly = String(value || '').replace(/[\s()-]/g, '');
  if (digitsOnly.startsWith('+91')) {
    return digitsOnly.slice(3);
  }
  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    return digitsOnly.slice(2);
  }
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    return digitsOnly.slice(1);
  }
  return digitsOnly;
}

/**
 * Checks whether a date string is a valid YYYY-MM-DD calendar date.
 */
export function isValidISODate(dateString = '') {
  const trimmed = String(dateString || '').trim();
  const match = DATE_ISO_REGEX.exec(trimmed);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1950 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Validates Add/Edit Property form fields and returns { isValid, errors }.
 */
export function validatePropertyForm(values = {}) {
  const errors = {};

  const name = String(values.name || '').trim();
  const propertyType = String(values.propertyType || '').trim();
  const address = String(values.address || '').trim();
  const city = String(values.city || '').trim();
  const state = String(values.state || '').trim();
  const pinCode = String(values.pinCode || '').trim();
  const floorsRaw = String(values.floors ?? '').trim();
  const totalFlatsRaw = String(values.totalFlats ?? '').trim();

  if (!name) {
    errors.name = 'Property name is required.';
  } else if (name.length < 2) {
    errors.name = 'Property name must be at least 2 characters.';
  }

  if (!propertyType) {
    errors.propertyType = 'Please select a property type.';
  } else if (!PROPERTY_TYPES.includes(propertyType)) {
    errors.propertyType = 'Select a valid property type.';
  }

  if (!address) {
    errors.address = 'Street address is required.';
  } else if (address.length < 5) {
    errors.address = 'Enter a complete street address.';
  }

  if (!city) {
    errors.city = 'City is required.';
  }

  if (!state) {
    errors.state = 'State is required.';
  }

  if (!pinCode) {
    errors.pinCode = 'PIN code is required.';
  } else if (!INDIAN_PIN_REGEX.test(pinCode)) {
    errors.pinCode = 'Enter a valid 6-digit Indian PIN code.';
  }

  const floors = Number(floorsRaw);
  if (!floorsRaw || !INTEGER_REGEX.test(floorsRaw) || floors < 1) {
    errors.floors = 'Enter a positive whole number of floors.';
  }

  const totalFlats = Number(totalFlatsRaw);
  if (!totalFlatsRaw || !INTEGER_REGEX.test(totalFlatsRaw) || totalFlats < 1) {
    errors.totalFlats = 'Enter a positive whole number of flats.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Add Flat form fields and returns { isValid, errors }.
 */
export function validateFlatForm(values = {}) {
  const errors = {};

  const flatNumber = String(values.flatNumber || '').trim();
  const floorNumberRaw = String(values.floorNumber ?? '').trim();
  const monthlyRentRaw = String(values.monthlyRent ?? '').trim();
  const bedroomsRaw = String(values.bedrooms ?? '').trim();
  const bathroomsRaw = String(values.bathrooms ?? '').trim();

  if (!flatNumber) {
    errors.flatNumber = 'Flat number is required.';
  }

  if (!floorNumberRaw || !INTEGER_REGEX.test(floorNumberRaw)) {
    errors.floorNumber = 'Enter a valid floor number (0 for Ground or higher).';
  }

  const rent = Number(monthlyRentRaw);
  if (!monthlyRentRaw || !Number.isFinite(rent) || rent <= 0) {
    errors.monthlyRent = 'Enter a valid monthly rent greater than ₹0.';
  }

  const bedrooms = Number(bedroomsRaw);
  if (!bedroomsRaw || !INTEGER_REGEX.test(bedroomsRaw) || bedrooms < 0) {
    errors.bedrooms = 'Enter a valid whole number of bedrooms (0 or more).';
  }

  const bathrooms = Number(bathroomsRaw);
  if (!bathroomsRaw || !INTEGER_REGEX.test(bathroomsRaw) || bathrooms < 1) {
    errors.bathrooms = 'Enter at least 1 bathroom.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Add/Edit Tenant form fields and returns { isValid, errors, normalizedMobile }.
 */
export function validateTenantForm(values = {}) {
  const errors = {};

  const fullName = String(values.fullName || '').trim();
  const mobileNormalized = normalizeIndianMobile(values.mobile);
  const email = String(values.email || '').trim();
  const emergencyContact = String(values.emergencyContact || '').trim();
  const joiningDate = String(values.joiningDate || '').trim();
  const monthlyRentRaw = String(values.monthlyRent ?? '').trim();
  const securityDepositRaw = String(values.securityDeposit ?? '').trim();
  const status = String(values.status || '').trim();

  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }

  if (!String(values.mobile || '').trim()) {
    errors.mobile = 'Mobile number is required.';
  } else if (!INDIAN_MOBILE_REGEX.test(mobileNormalized)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  }

  if (email && !EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (emergencyContact) {
    const emergencyDigitsOnly = emergencyContact.replace(/[\s+()-]/g, '');
    if (/^\d+$/.test(emergencyDigitsOnly)) {
      const normalizedEmergency = normalizeIndianMobile(emergencyContact);
      if (!INDIAN_MOBILE_REGEX.test(normalizedEmergency)) {
        errors.emergencyContact = 'Enter a valid 10-digit Indian emergency mobile number.';
      }
    } else if (emergencyContact.length < 4) {
      errors.emergencyContact = 'Enter a valid emergency contact name or phone number.';
    }
  }

  if (!values.propertyId && !values.propertyName) {
    errors.property = 'Please select a rental property.';
  }

  if (!values.flatId && !values.flatNumber) {
    errors.flat = 'Please select a flat unit.';
  }

  if (!joiningDate) {
    errors.joiningDate = 'Joining date is required.';
  } else if (!isValidISODate(joiningDate)) {
    errors.joiningDate = 'Enter a valid date in YYYY-MM-DD format.';
  }

  const rent = Number(monthlyRentRaw);
  if (!monthlyRentRaw || !Number.isFinite(rent) || rent <= 0) {
    errors.monthlyRent = 'Enter a positive monthly rent in INR.';
  }

  const deposit = Number(securityDepositRaw);
  if (!securityDepositRaw || !Number.isFinite(deposit) || deposit < 0) {
    errors.securityDeposit = 'Enter a valid security deposit (₹0 or more).';
  }

  if (!TENANT_STATUSES.includes(status)) {
    errors.status = 'Select Active or Inactive status.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedMobile: mobileNormalized,
  };
}
