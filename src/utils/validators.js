/**
 * Shared validation rules and domain constants for RentRoost forms.
 */

export const PROPERTY_TYPES = [
  'Apartment',
  'Independent House',
  'Villa',
  'Commercial Building',
  'Other',
];

export const TENANT_STATUSES = [
  'Upcoming',
  'Active',
  'Notice Period',
  'Vacated',
  'Inactive',
];

export const TENANT_STATUS_FILTERS = [
  'All',
  'Upcoming',
  'Active',
  'Notice Period',
  'Vacated',
  'Inactive',
];

export const TENANT_DOCUMENT_TYPES = [
  'Rental Agreement',
  'Identity Document',
  'Address Proof',
  'Other',
];

export const EMERGENCY_RELATIONSHIPS = [
  'Parent',
  'Spouse',
  'Sibling',
  'Relative',
  'Friend',
  'Employer',
  'Other',
];

/**
 * Normalizes any tenant lifecycle status input to canonical DB snake_case key.
 */
export function normalizeTenantStatusKey(value = 'active') {
  const lower = String(value || 'active')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (
    lower === 'upcoming' ||
    lower === 'active' ||
    lower === 'notice_period' ||
    lower === 'vacated' ||
    lower === 'inactive'
  ) {
    return lower;
  }
  return 'active';
}

/**
 * Maps canonical tenant lifecycle status to clean display label.
 */
export function formatTenantStatusLabel(value = 'active') {
  switch (normalizeTenantStatusKey(value)) {
    case 'upcoming':
      return 'Upcoming';
    case 'notice_period':
      return 'Notice Period';
    case 'vacated':
      return 'Vacated';
    case 'inactive':
      return 'Inactive';
    case 'active':
    default:
      return 'Active';
  }
}

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

export const RENT_PAYMENT_METHODS = ['UPI', 'Cash', 'Bank Transfer'];

export const PAYMENT_FILTERS = [
  'All',
  'Paid',
  'Partial',
  'Unpaid',
  'Overdue',
];

export const AGREEMENT_STATUSES = [
  'Active',
  'Expired',
  'Expiring Soon',
  'Terminated',
];

export const MAINTENANCE_CATEGORIES = [
  'Plumbing',
  'Electrical',
  'Painting',
  'Cleaning',
  'Carpentry',
  'Air Conditioning',
  'Water Supply',
  'Structural Repairs',
  'Pest Control',
  'Appliance Repair',
  'General Maintenance',
  'Other',
];

export const MAINTENANCE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export const MAINTENANCE_STATUSES = [
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
];

export const MAINTENANCE_STATUS_FILTERS = [
  'All',
  'Pending',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const MAINTENANCE_PHOTO_TYPES = ['before', 'after', 'reference'];

/**
 * Normalizes maintenance workflow status into canonical uppercase token.
 */
export function normalizeMaintenanceStatus(value = 'PENDING') {
  const upper = String(value || 'PENDING')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');
  return MAINTENANCE_STATUSES.includes(upper) ? upper : 'PENDING';
}

/**
 * Maps canonical maintenance status to clean UI label for badges and summaries.
 */
export function formatMaintenanceStatusLabel(value = 'PENDING') {
  switch (normalizeMaintenanceStatus(value)) {
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'PENDING':
    default:
      return 'Pending';
  }
}

/**
 * Normalizes priority into LOW | MEDIUM | HIGH | URGENT.
 */
export function normalizeMaintenancePriority(value = 'MEDIUM') {
  const upper = String(value || 'MEDIUM').trim().toUpperCase();
  return MAINTENANCE_PRIORITIES.includes(upper) ? upper : 'MEDIUM';
}

export const EXPENSE_CATEGORIES = [
  'Electricity',
  'Water',
  'Cleaning',
  'Security',
  'Repairs',
  'Painting',
  'Plumbing',
  'Electrical Work',
  'Property Tax',
  'Insurance',
  'Maintenance',
  'Other',
];

export const FLAT_TYPES = [
  '1 RK',
  '1 BHK',
  '2 BHK',
  '3 BHK',
  '4+ BHK',
  'Studio',
  'Commercial',
  'Other',
];

export const FURNISHING_STATUSES = [
  'Unfurnished',
  'Semi-Furnished',
  'Fully Furnished',
];

export const FLAT_OCCUPANCY_STATUSES = [
  'Occupied',
  'Vacant',
  'Reserved',
  'Under Maintenance',
  'Unavailable',
];

export const PROPERTY_AMENITIES = [
  'Parking',
  'Lift',
  '24x7 Water',
  'Power Backup',
  'Security / CCTV',
  'Gym',
  'Terrace / Garden',
  'Solar Heater',
  'Intercom',
  'Waste Management',
];

export const PROPERTY_DOCUMENT_TYPES = [
  'Ownership Document',
  'Property Tax Receipt',
  'Maintenance Record',
  'Insurance Document',
  'Other',
];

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

  const purchaseDate = String(values.purchaseDate || '').trim();
  if (purchaseDate && !isValidISODate(purchaseDate)) {
    errors.purchaseDate = 'Enter purchase date in YYYY-MM-DD format.';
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

  const depositRaw = String(values.securityDeposit ?? '').trim();
  if (depositRaw !== '') {
    const deposit = Number(depositRaw);
    if (!Number.isFinite(deposit) || deposit < 0) {
      errors.securityDeposit = 'Security deposit must be ₹0 or more.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates personal fields for a tenant record and returns { isValid, errors, normalizedMobile }.
 */
export function validateTenantPersonalFields(values = {}) {
  const errors = {};

  const fullName = String(values.fullName || '').trim();
  const rawMobile = values.mobile !== undefined ? values.mobile : values.phone;
  const mobileNormalized = normalizeIndianMobile(rawMobile);
  const email = String(values.email || '').trim();
  const emergencyContact = String(
    values.emergencyContact !== undefined
      ? values.emergencyContact
      : values.emergency_contact || ''
  ).trim();
  const emergencyContactName = String(
    values.emergencyContactName ?? values.emergency_contact_name ?? ''
  ).trim();
  const emergencyContactRelationship = String(
    values.emergencyContactRelationship ?? values.emergency_contact_relationship ?? ''
  ).trim();
  const emergencyContactPhoneRaw = String(
    values.emergencyContactPhone ?? values.emergency_contact_phone ?? ''
  ).trim();
  const emergencyContactAltPhoneRaw = String(
    values.emergencyContactAltPhone ?? values.emergency_contact_alt_phone ?? ''
  ).trim();
  const noticeDate = String(values.noticeDate ?? values.notice_date ?? '').trim();
  const expectedMoveOutDate = String(
    values.expectedMoveOutDate ?? values.expected_move_out_date ?? ''
  ).trim();
  const moveOutDate = String(values.moveOutDate ?? values.move_out_date ?? '').trim();
  const status = String(values.status || 'Active').trim();
  const statusNormalized = status.toLowerCase().replace(/[\s-]+/g, '_');
  const validStatusKeys = ['upcoming', 'active', 'notice_period', 'vacated', 'inactive'];

  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }

  if (!String(rawMobile || '').trim()) {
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

  if (emergencyContactName && emergencyContactName.length < 2) {
    errors.emergencyContactName = 'Emergency contact name must be at least 2 characters.';
  }

  let normalizedEmergencyPhone = '';
  if (emergencyContactPhoneRaw) {
    const norm = normalizeIndianMobile(emergencyContactPhoneRaw);
    const digits = emergencyContactPhoneRaw.replace(/[^\d]/g, '');
    if (!INDIAN_MOBILE_REGEX.test(norm) && (digits.length < 7 || digits.length > 15)) {
      errors.emergencyContactPhone = 'Enter a valid 10-digit emergency phone number.';
    } else {
      normalizedEmergencyPhone = INDIAN_MOBILE_REGEX.test(norm)
        ? norm
        : emergencyContactPhoneRaw;
    }
  }

  let normalizedEmergencyAltPhone = '';
  if (emergencyContactAltPhoneRaw) {
    const normAlt = normalizeIndianMobile(emergencyContactAltPhoneRaw);
    const digitsAlt = emergencyContactAltPhoneRaw.replace(/[^\d]/g, '');
    if (!INDIAN_MOBILE_REGEX.test(normAlt) && (digitsAlt.length < 7 || digitsAlt.length > 15)) {
      errors.emergencyContactAltPhone = 'Enter a valid alternative phone number.';
    } else {
      normalizedEmergencyAltPhone = INDIAN_MOBILE_REGEX.test(normAlt)
        ? normAlt
        : emergencyContactAltPhoneRaw;
    }
  }

  if (
    (emergencyContactRelationship || normalizedEmergencyPhone) &&
    !emergencyContactName
  ) {
    errors.emergencyContactName = 'Enter the emergency contact person name.';
  }

  if (noticeDate && !isValidISODate(noticeDate)) {
    errors.noticeDate = 'Enter notice date in YYYY-MM-DD format.';
  }
  if (expectedMoveOutDate && !isValidISODate(expectedMoveOutDate)) {
    errors.expectedMoveOutDate = 'Enter expected move-out date in YYYY-MM-DD format.';
  }
  if (moveOutDate && !isValidISODate(moveOutDate)) {
    errors.moveOutDate = 'Enter move-out date in YYYY-MM-DD format.';
  }

  if (!validStatusKeys.includes(statusNormalized)) {
    errors.status = 'Select Upcoming, Active, Notice Period, Vacated, or Inactive status.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedMobile: mobileNormalized,
    normalizedEmergencyPhone,
    normalizedEmergencyAltPhone,
  };
}

/**
 * Validates tenant document attachment metadata before storing locally in SQLite.
 */
export function validateTenantDocumentInput(values = {}) {
  const errors = {};
  const title = String(values.title || '').trim();
  const documentType = String(values.documentType || '').trim();
  const fileUri = String(values.fileUri || '').trim();

  if (!title || title.length < 2) {
    errors.title = 'Document title must be at least 2 characters.';
  }
  if (!TENANT_DOCUMENT_TYPES.includes(documentType)) {
    errors.documentType = 'Select a valid tenant document category.';
  }
  if (!fileUri) {
    errors.fileUri = 'Select a document file to attach.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Add/Edit Tenant form fields and returns { isValid, errors, normalizedMobile }.
 */
export function validateTenantForm(values = {}, { requireAssignment = true } = {}) {
  const personal = validateTenantPersonalFields(values);
  const errors = { ...personal.errors };

  const joiningDate = String(values.joiningDate || '').trim();
  const monthlyRentRaw = String(values.monthlyRent ?? '').trim();
  const securityDepositRaw = String(values.securityDeposit ?? '').trim();

  if (requireAssignment) {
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
  } else {
    if (joiningDate && !isValidISODate(joiningDate)) {
      errors.joiningDate = 'Enter a valid date in YYYY-MM-DD format.';
    }
    if (monthlyRentRaw) {
      const rent = Number(monthlyRentRaw);
      if (!Number.isFinite(rent) || rent <= 0) {
        errors.monthlyRent = 'Enter a positive monthly rent in INR.';
      }
    }
    if (securityDepositRaw) {
      const deposit = Number(securityDepositRaw);
      if (!Number.isFinite(deposit) || deposit < 0) {
        errors.securityDeposit = 'Enter a valid security deposit (₹0 or more).';
      }
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedMobile: personal.normalizedMobile,
  };
}

/**
 * Validates whether a billing month follows YYYY-MM format with month 01-12.
 */
export function isValidBillingMonth(billingMonth = '') {
  const match = /^(\d{4})-(\d{2})$/.exec(String(billingMonth || '').trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 1950 && year <= 2100 && month >= 1 && month <= 12;
}

/**
 * Validates a Rent Payment submission against a monthly rent obligation and remaining balance.
 */
export function validateRentPaymentForm(values = {}, { maxOutstanding } = {}) {
  const errors = {};

  if (!String(values.rentRecordId || '').trim() && !String(values.tenantName || '').trim()) {
    errors.rentRecordId = 'Please select a tenant rent record.';
  }

  const amountRaw = String(values.amount ?? '').trim();
  const amount = Number(amountRaw);
  if (!amountRaw || !Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter a valid payment amount greater than ₹0.';
  } else if (
    typeof maxOutstanding === 'number' &&
    Number.isFinite(maxOutstanding) &&
    amount > maxOutstanding + 0.0001
  ) {
    errors.amount = `Payment cannot exceed the outstanding balance (₹${Math.round(maxOutstanding)}).`;
  }

  const paymentDate = String(values.paymentDate || '').trim();
  if (!paymentDate) {
    errors.paymentDate = 'Payment date is required.';
  } else if (!isValidISODate(paymentDate)) {
    errors.paymentDate = 'Enter payment date in YYYY-MM-DD format.';
  }

  const method = String(values.paymentMethod || '').trim();
  if (!PAYMENT_METHODS.includes(method)) {
    errors.paymentMethod = 'Select UPI, Cash, or Bank Transfer.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Record Payment form fields.
 */
export function validatePaymentForm(values = {}) {
  const errors = {};

  if (!String(values.tenantName || '').trim()) {
    errors.tenantName = 'Tenant name is required.';
  }
  if (!String(values.propertyName || '').trim()) {
    errors.propertyName = 'Property name is required.';
  }
  if (!String(values.flatNumber || '').trim()) {
    errors.flatNumber = 'Flat number is required.';
  }
  if (!String(values.billingMonth || '').trim()) {
    errors.billingMonth = 'Billing month is required (e.g., Dec 2026).';
  }

  const amount = Number(String(values.amount ?? '').trim());
  if (!String(values.amount ?? '').trim() || !Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter a valid payment amount greater than ₹0.';
  }

  const paymentDate = String(values.paymentDate || '').trim();
  if (!paymentDate) {
    errors.paymentDate = 'Payment date is required.';
  } else if (!isValidISODate(paymentDate)) {
    errors.paymentDate = 'Enter a valid date in YYYY-MM-DD format.';
  }

  if (!PAYMENT_METHODS.includes(values.paymentMethod)) {
    errors.paymentMethod = 'Select a valid payment method.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Add Rental Agreement form fields.
 */
export function validateAgreementForm(values = {}) {
  const errors = {};

  if (!String(values.agreementNumber || '').trim()) {
    errors.agreementNumber = 'Agreement number is required.';
  }
  if (!String(values.tenantName || '').trim()) {
    errors.tenantName = 'Tenant name is required.';
  }
  if (!String(values.propertyName || '').trim()) {
    errors.propertyName = 'Property name is required.';
  }
  if (!String(values.flatNumber || '').trim()) {
    errors.flatNumber = 'Flat number is required.';
  }

  const startDate = String(values.startDate || '').trim();
  const endDate = String(values.endDate || '').trim();
  const renewalDate = String(values.renewalDate || '').trim();

  if (!startDate) {
    errors.startDate = 'Start date is required.';
  } else if (!isValidISODate(startDate)) {
    errors.startDate = 'Enter start date in YYYY-MM-DD format.';
  }

  if (!endDate) {
    errors.endDate = 'End date is required.';
  } else if (!isValidISODate(endDate)) {
    errors.endDate = 'Enter end date in YYYY-MM-DD format.';
  } else if (isValidISODate(startDate) && endDate <= startDate) {
    errors.endDate = 'End date must be after start date.';
  }

  if (renewalDate && !isValidISODate(renewalDate)) {
    errors.renewalDate = 'Enter renewal date in YYYY-MM-DD format.';
  }

  const rent = Number(String(values.monthlyRent ?? '').trim());
  if (!String(values.monthlyRent ?? '').trim() || !Number.isFinite(rent) || rent <= 0) {
    errors.monthlyRent = 'Enter a valid monthly rent greater than ₹0.';
  }

  const depositRaw = String(values.securityDeposit ?? '').trim();
  const deposit = Number(depositRaw);
  if (depositRaw === '' || !Number.isFinite(deposit) || deposit < 0) {
    errors.securityDeposit = 'Enter a valid security deposit (₹0 or more).';
  }

  if (values.status !== undefined && !AGREEMENT_STATUSES.includes(values.status)) {
    errors.status = 'Select a valid agreement status.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Security Deposit Refund form and enforces remaining balance cap.
 */
export function validateRefundDepositForm(values = {}) {
  const errors = {};

  if (!String(values.tenantName || '').trim()) {
    errors.tenantName = 'Tenant name is required.';
  }

  const originalDeposit = Number(String(values.originalDeposit ?? '').trim());
  if (
    String(values.originalDeposit ?? '').trim() === '' ||
    !Number.isFinite(originalDeposit) ||
    originalDeposit < 0
  ) {
    errors.originalDeposit = 'Enter a valid original deposit amount (₹0 or more).';
  }

  const remainingSource =
    values.remainingRefundable !== undefined && values.remainingRefundable !== ''
      ? Number(values.remainingRefundable)
      : originalDeposit;
  const maxRefundable = Number.isFinite(remainingSource) ? Math.max(0, remainingSource) : 0;

  const refundAmount = Number(String(values.refundAmount ?? '').trim());
  if (
    !String(values.refundAmount ?? '').trim() ||
    !Number.isFinite(refundAmount) ||
    refundAmount <= 0
  ) {
    errors.refundAmount = 'Enter a refund amount greater than ₹0.';
  } else if (refundAmount > maxRefundable) {
    errors.refundAmount = `Refund amount cannot exceed remaining refundable deposit (₹${maxRefundable}).`;
  }

  const refundDate = String(values.refundDate || '').trim();
  if (!refundDate) {
    errors.refundDate = 'Refund date is required.';
  } else if (!isValidISODate(refundDate)) {
    errors.refundDate = 'Enter refund date in YYYY-MM-DD format.';
  }

  if (!PAYMENT_METHODS.includes(values.refundMethod)) {
    errors.refundMethod = 'Select a valid refund method.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Add/Edit Maintenance Request form fields.
 */
export function validateMaintenanceForm(values = {}) {
  const errors = {};

  if (!String(values.title || '').trim()) {
    errors.title = 'Request title is required.';
  }
  const hasProperty =
    Boolean(String(values.propertyId || '').trim()) ||
    Boolean(String(values.propertyName || '').trim());
  if (!hasProperty) {
    errors.property = 'Property is required.';
    errors.propertyName = 'Property is required.';
  }
  const hasFlat =
    Boolean(String(values.flatId || '').trim()) ||
    Boolean(String(values.flatNumber || '').trim());
  if (!hasFlat && !values.allowBuildingLevel) {
    errors.flat = 'Flat number is required.';
    errors.flatNumber = 'Flat number is required.';
  }
  if (!MAINTENANCE_CATEGORIES.includes(values.category)) {
    errors.category = 'Select a maintenance category.';
  }
  if (
    values.priority !== undefined &&
    values.priority !== '' &&
    !MAINTENANCE_PRIORITIES.includes(String(values.priority).trim().toUpperCase())
  ) {
    errors.priority = 'Select a valid priority (LOW, MEDIUM, HIGH, URGENT).';
  }
  if (!String(values.description || '').trim()) {
    errors.description = 'Description is required.';
  }

  const requestDate = String(values.requestDate || '').trim();
  if (!requestDate) {
    errors.requestDate = 'Request date is required.';
  } else if (!isValidISODate(requestDate)) {
    errors.requestDate = 'Enter request date in YYYY-MM-DD format.';
  }

  const expectedCompletionDate = String(values.expectedCompletionDate || '').trim();
  if (expectedCompletionDate) {
    if (!isValidISODate(expectedCompletionDate)) {
      errors.expectedCompletionDate =
        'Enter expected completion date in YYYY-MM-DD format.';
    } else if (isValidISODate(requestDate) && expectedCompletionDate < requestDate) {
      errors.expectedCompletionDate =
        'Expected completion date cannot be earlier than request date.';
    }
  }

  const costRaw = String(values.estimatedCost ?? '').trim();
  if (costRaw !== '') {
    const cost = Number(costRaw);
    if (!Number.isFinite(cost) || cost < 0) {
      errors.estimatedCost = 'Estimated cost must be ₹0 or greater.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Technician / Service Provider creation and editing forms.
 */
export function validateServiceProviderForm(values = {}) {
  const errors = {};
  const name = String(values.name || '').trim();
  const normalizedPhone = normalizeIndianMobile(values.phone || '');
  const phoneDigits = String(values.phone || '').replace(/[^\d]/g, '');

  if (!name || name.length < 2) {
    errors.name = 'Technician or provider name must be at least 2 characters.';
  }
  if (!String(values.phone || '').trim()) {
    errors.phone = 'Phone number is required.';
  } else if (
    !INDIAN_MOBILE_REGEX.test(normalizedPhone) &&
    (phoneDigits.length < 7 || phoneDigits.length > 15)
  ) {
    errors.phone = 'Enter a valid phone or 10-digit Indian mobile number.';
  }
  if (!MAINTENANCE_CATEGORIES.includes(values.serviceCategory)) {
    errors.serviceCategory = 'Select a service category.';
  }

  const assignedDate = String(values.assignedDate || '').trim();
  if (assignedDate && !isValidISODate(assignedDate)) {
    errors.assignedDate = 'Enter assigned date in YYYY-MM-DD format.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedPhone: INDIAN_MOBILE_REGEX.test(normalizedPhone)
      ? normalizedPhone
      : String(values.phone || '').trim(),
  };
}

/**
 * Validates an actual maintenance expense disbursement entry.
 */
export function validateMaintenanceExpenseForm(values = {}) {
  const errors = {};

  if (!String(values.description || '').trim()) {
    errors.description = 'Expense description is required.';
  }

  const amountRaw = String(values.amount ?? '').trim();
  const amount = Number(amountRaw);
  if (!amountRaw || !Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter a valid actual expense amount greater than ₹0.';
  }

  const paymentDate = String(values.paymentDate || '').trim();
  if (!paymentDate) {
    errors.paymentDate = 'Payment date is required.';
  } else if (!isValidISODate(paymentDate)) {
    errors.paymentDate = 'Enter payment date in YYYY-MM-DD format.';
  }

  if (!PAYMENT_METHODS.includes(values.paymentMethod)) {
    errors.paymentMethod = 'Select a valid payment method (Cash, UPI, Bank Transfer, Other).';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Add/Edit Expense form fields.
 */
export function validateExpenseForm(values = {}) {
  const errors = {};

  if (!String(values.title || '').trim()) {
    errors.title = 'Expense title is required.';
  }

  const rawCategory = String(values.category || '').trim();
  const matchedCategory = EXPENSE_CATEGORIES.find(
    (item) => item.toLowerCase() === rawCategory.toLowerCase()
  );
  if (!matchedCategory) {
    errors.category = 'Select an expense category.';
  }

  const hasProperty =
    Boolean(String(values.propertyId || '').trim()) ||
    Boolean(String(values.propertyName || '').trim());
  if (!hasProperty) {
    errors.property = 'Property is required.';
    errors.propertyName = 'Property is required.';
  }

  const expenseDate = String(values.expenseDate || '').trim();
  if (!expenseDate) {
    errors.expenseDate = 'Expense date is required.';
  } else if (!isValidISODate(expenseDate)) {
    errors.expenseDate = 'Enter expense date in YYYY-MM-DD format.';
  }

  const amount = Number(String(values.amount ?? '').trim());
  if (!String(values.amount ?? '').trim() || !Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter a valid expense amount greater than ₹0.';
  }

  if (values.paymentMethod !== undefined && String(values.paymentMethod).trim() !== '') {
    const validMethods = ['Cash', 'UPI', 'Bank Transfer', 'Other'];
    if (!validMethods.includes(String(values.paymentMethod).trim())) {
      errors.paymentMethod = 'Select Cash, UPI, Bank Transfer, or Other.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates property document metadata before persisting to local storage & SQLite.
 */
export function validatePropertyDocumentInput(values = {}) {
  const errors = {};
  const title = String(values.title || '').trim();
  const documentType = String(values.documentType || '').trim();
  const fileUri = String(values.fileUri || '').trim();

  if (!title) {
    errors.title = 'Document title is required.';
  }
  if (!PROPERTY_DOCUMENT_TYPES.includes(documentType)) {
    errors.documentType = 'Select a valid document category.';
  }
  if (!fileUri) {
    errors.fileUri = 'Select a document file to attach.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates Landlord Profile edit form fields.
 */
export function validateProfileForm(values = {}) {
  const errors = {};

  const fullName = String(values.fullName || '').trim();
  const rawMobile = String(values.mobile ?? values.phone ?? '').trim();
  const mobileNormalized = normalizeIndianMobile(rawMobile);
  const email = String(values.email || '').trim();
  const address = String(values.address || '').trim();
  const pinCode = String(values.pinCode ?? values.pincode ?? '').trim();

  if (!fullName) {
    errors.fullName = 'Landlord name is required.';
  } else if (fullName.length < 2) {
    errors.fullName = 'Name must be at least 2 characters.';
  }

  if (!rawMobile) {
    errors.mobile = 'Mobile number is required.';
  } else if (!INDIAN_MOBILE_REGEX.test(mobileNormalized)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number.';
  }

  if (email && !EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!address) {
    errors.address = 'Address is required.';
  } else if (address.length < 5) {
    errors.address = 'Enter a complete address.';
  }

  if (pinCode && !INDIAN_PIN_REGEX.test(pinCode)) {
    errors.pinCode = 'Enter a valid 6-digit Indian PIN code.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedMobile: mobileNormalized,
  };
}

/**
 * Validates optional rental business profile fields (individual landlords may leave fields blank).
 */
export function validateBusinessForm(values = {}) {
  const errors = {};
  const businessPhoneRaw = String(values.businessPhone || '').trim();
  const normalizedPhone = normalizeIndianMobile(businessPhoneRaw);
  const businessEmail = String(values.businessEmail || '').trim();

  if (businessPhoneRaw) {
    const digits = businessPhoneRaw.replace(/[^\d]/g, '');
    if (!INDIAN_MOBILE_REGEX.test(normalizedPhone) && (digits.length < 7 || digits.length > 15)) {
      errors.businessPhone = 'Enter a valid phone or 10-digit Indian mobile number.';
    }
  }

  if (businessEmail && !EMAIL_REGEX.test(businessEmail)) {
    errors.businessEmail = 'Enter a valid business email address.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedPhone: businessPhoneRaw
      ? INDIAN_MOBILE_REGEX.test(normalizedPhone)
        ? normalizedPhone
        : businessPhoneRaw
      : '',
  };
}
