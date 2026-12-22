/**
 * Shared validation rules and domain constants for RentRoost Property & Flat forms.
 */

export const PROPERTY_TYPES = [
  'Apartment',
  'Independent House',
  'Villa',
  'Commercial Building',
  'Other',
];

const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/;
const INTEGER_REGEX = /^\d+$/;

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
  const floorsRaw = String(values.floors || '').trim();
  const totalFlatsRaw = String(values.totalFlats || '').trim();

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
