/**
 * Centralized route names for RentRoost bottom tabs and root stack screens.
 */

export const TAB_ROUTES = {
  HOME: 'Home',
  PROPERTIES: 'Properties',
  TENANTS: 'Tenants',
  PAYMENTS: 'Payments',
  REPORTS: 'Reports',
};

export const STACK_ROUTES = {
  MAIN_TABS: 'MainTabs',
  PROPERTY_DETAILS: 'PropertyDetails',
  ADD_PROPERTY: 'AddProperty',
  EDIT_PROPERTY: 'EditProperty',
  FLAT_MANAGEMENT: 'FlatManagement',
  ADD_FLAT: 'AddFlat',
  TENANT_DETAILS: 'TenantDetails',
  ADD_TENANT: 'AddTenant',
  EDIT_TENANT: 'EditTenant',
  PROPERTY_SELECTION: 'PropertySelection',
  FLAT_SELECTION: 'FlatSelection',
  AGREEMENTS: 'Agreements',
  MAINTENANCE: 'Maintenance',
  SETTINGS: 'Settings',
  PAYMENT_DETAILS: 'PaymentDetails',
};

export const ROUTES = {
  ...TAB_ROUTES,
  ...STACK_ROUTES,
};

export default ROUTES;
