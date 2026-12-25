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
  EDIT_FLAT: 'EditFlat',
  TENANT_DETAILS: 'TenantDetails',
  ADD_TENANT: 'AddTenant',
  EDIT_TENANT: 'EditTenant',
  PROPERTY_SELECTION: 'PropertySelection',
  FLAT_SELECTION: 'FlatSelection',
  RECORD_PAYMENT: 'RecordPayment',
  PAYMENT_DETAILS: 'PaymentDetails',
  PAYMENT_HISTORY: 'PaymentHistory',
  PAYMENT_SUCCESS: 'PaymentSuccess',
  RECEIPT_HISTORY: 'ReceiptHistory',
  RECEIPT_DETAILS: 'ReceiptDetails',
  AGREEMENTS: 'Agreements',
  ADD_AGREEMENT: 'AddAgreement',
  EDIT_AGREEMENT: 'EditAgreement',
  AGREEMENT_DETAILS: 'AgreementDetails',
  DEPOSITS: 'Deposits',
  DEPOSIT_DETAILS: 'DepositDetails',
  REFUND_DEPOSIT: 'RefundDeposit',
  MAINTENANCE: 'Maintenance',
  ADD_MAINTENANCE: 'AddMaintenance',
  MAINTENANCE_DETAILS: 'MaintenanceDetails',
  MAINTENANCE_HISTORY: 'MaintenanceHistory',
  SERVICE_PROVIDERS: 'ServiceProviders',
  EXPENSES: 'Expenses',
  ADD_EXPENSE: 'AddExpense',
  EXPENSE_DETAILS: 'ExpenseDetails',
  SETTINGS: 'Settings',
  NOTIFICATION_SETTINGS: 'NotificationSettings',
  NOTIFICATION_HISTORY: 'NotificationHistory',
  LANDLORD_PROFILE: 'LandlordProfile',
  EDIT_PROFILE: 'EditProfile',
  BUSINESS_INFO: 'BusinessInfo',
  APPEARANCE_SETTINGS: 'AppearanceSettings',
  BACKUP_RESTORE: 'BackupRestore',
  ABOUT_RENTROOST: 'AboutRentRoost',
};

export const ROUTES = {
  ...TAB_ROUTES,
  ...STACK_ROUTES,
};

export default ROUTES;
