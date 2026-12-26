/**
 * RentRoost SQLite Database Schema & Versioned Migrations
 * Database File: rentroost.db
 */

export const DATABASE_NAME = 'rentroost.db';
export const LATEST_SCHEMA_VERSION = 10;

export const TABLE_NAMES = {
  PROPERTIES: 'properties',
  PROPERTY_DOCUMENTS: 'property_documents',
  PROPERTY_ACTIVITY_LOGS: 'property_activity_logs',
  FLATS: 'flats',
  TENANTS: 'tenants',
  TENANT_ASSIGNMENTS: 'tenant_assignments',
  TENANT_DOCUMENTS: 'tenant_documents',
  TENANT_ACTIVITY_LOGS: 'tenant_activity_logs',
  AGREEMENTS: 'agreements',
  DEPOSITS: 'deposits',
  DEPOSIT_TRANSACTIONS: 'deposit_transactions',
  PAYMENTS: 'payments',
  PAYMENT_TRANSACTIONS: 'payment_transactions',
  RECEIPTS: 'receipts',
  NOTIFICATION_SETTINGS: 'notification_settings',
  NOTIFICATION_HISTORY: 'notification_history',
  MAINTENANCE: 'maintenance',
  SERVICE_PROVIDERS: 'service_providers',
  MAINTENANCE_EXPENSES: 'maintenance_expenses',
  MAINTENANCE_ATTACHMENTS: 'maintenance_attachments',
  EXPENSES: 'expenses',
  SETTINGS: 'settings',
  LANDLORD_PROFILE: 'landlord_profile',
};

export const ALL_TABLES = Object.values(TABLE_NAMES);

const CREATE_TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS properties (
    id TEXT PRIMARY KEY NOT NULL,
    property_name TEXT NOT NULL CHECK(length(trim(property_name)) > 0),
    property_type TEXT,
    address TEXT NOT NULL CHECK(length(trim(address)) > 0),
    city TEXT,
    state TEXT,
    pincode TEXT,
    number_of_floors INTEGER DEFAULT 1 CHECK(number_of_floors IS NULL OR number_of_floors >= 0),
    total_flats INTEGER DEFAULT 0 CHECK(total_flats IS NULL OR total_flats >= 0),
    description TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS flats (
    id TEXT PRIMARY KEY NOT NULL,
    property_id TEXT NOT NULL,
    flat_number TEXT NOT NULL CHECK(length(trim(flat_number)) > 0),
    floor_number INTEGER DEFAULT 0 CHECK(floor_number IS NULL OR floor_number >= 0),
    monthly_rent REAL DEFAULT 0 CHECK(monthly_rent IS NULL OR monthly_rent >= 0),
    bedrooms INTEGER DEFAULT 1 CHECK(bedrooms IS NULL OR bedrooms >= 0),
    bathrooms INTEGER DEFAULT 1 CHECK(bathrooms IS NULL OR bathrooms >= 0),
    description TEXT,
    status TEXT NOT NULL DEFAULT 'vacant' CHECK(lower(status) IN ('vacant', 'occupied', 'maintenance', 'inactive')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (property_id, flat_number),
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE
  );`,

  `CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY NOT NULL,
    full_name TEXT NOT NULL CHECK(length(trim(full_name)) > 0),
    phone TEXT NOT NULL CHECK(length(trim(phone)) > 0),
    email TEXT,
    emergency_contact TEXT,
    joining_date TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK(lower(status) IN ('active', 'inactive')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS agreements (
    id TEXT PRIMARY KEY NOT NULL,
    agreement_number TEXT UNIQUE,
    tenant_id TEXT NOT NULL,
    property_id TEXT NOT NULL,
    flat_id TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    monthly_rent REAL NOT NULL CHECK(monthly_rent >= 0),
    security_deposit REAL NOT NULL DEFAULT 0 CHECK(security_deposit >= 0),
    renewal_date TEXT,
    document_uri TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK(lower(status) IN ('active', 'expired', 'expiring soon', 'expiring_soon', 'terminated')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK(end_date >= start_date),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (flat_id) REFERENCES flats(id) ON DELETE RESTRICT ON UPDATE CASCADE
  );`,

  `CREATE TABLE IF NOT EXISTS deposits (
    id TEXT PRIMARY KEY NOT NULL,
    agreement_id TEXT UNIQUE NOT NULL,
    original_amount REAL NOT NULL CHECK(original_amount >= 0),
    received_date TEXT,
    description TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (agreement_id) REFERENCES agreements(id) ON DELETE RESTRICT ON UPDATE CASCADE
  );`,

  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY NOT NULL,
    tenant_id TEXT NOT NULL,
    agreement_id TEXT NOT NULL,
    property_id TEXT NOT NULL,
    flat_id TEXT NOT NULL,
    billing_month TEXT NOT NULL CHECK(
      billing_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'
      AND CAST(substr(billing_month, 6, 2) AS INTEGER) BETWEEN 1 AND 12
    ),
    rent_due REAL NOT NULL CHECK(rent_due >= 0),
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(lower(status) IN ('pending', 'paid', 'overdue', 'partially paid', 'partially_paid')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (agreement_id, billing_month),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (agreement_id) REFERENCES agreements(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (flat_id) REFERENCES flats(id) ON DELETE RESTRICT ON UPDATE CASCADE
  );`,

  `CREATE TABLE IF NOT EXISTS payment_transactions (
    id TEXT PRIMARY KEY NOT NULL,
    payment_id TEXT NOT NULL,
    amount REAL NOT NULL CHECK(amount > 0),
    payment_date TEXT NOT NULL,
    payment_method TEXT,
    transaction_reference TEXT,
    receipt_number TEXT UNIQUE,
    description TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT ON UPDATE CASCADE
  );`,

  `CREATE TABLE IF NOT EXISTS maintenance (
    id TEXT PRIMARY KEY NOT NULL,
    property_id TEXT NOT NULL,
    flat_id TEXT,
    tenant_id TEXT,
    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    category TEXT,
    description TEXT,
    request_date TEXT,
    estimated_cost REAL NOT NULL DEFAULT 0 CHECK(estimated_cost >= 0),
    actual_cost REAL NOT NULL DEFAULT 0 CHECK(actual_cost >= 0),
    assigned_person TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(lower(status) IN ('pending', 'in progress', 'in_progress', 'completed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (flat_id) REFERENCES flats(id) ON DELETE SET NULL ON UPDATE CASCADE,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE SET NULL ON UPDATE CASCADE
  );`,

  `CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY NOT NULL,
    property_id TEXT,
    maintenance_id TEXT,
    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    category TEXT,
    amount REAL NOT NULL CHECK(amount >= 0),
    expense_date TEXT NOT NULL,
    description TEXT,
    attachment_uri TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (maintenance_id) REFERENCES maintenance(id) ON DELETE SET NULL ON UPDATE CASCADE
  );`,

  `CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY NOT NULL,
    setting_key TEXT UNIQUE NOT NULL CHECK(length(trim(setting_key)) > 0),
    setting_value TEXT,
    updated_at TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS landlord_profile (
    id TEXT PRIMARY KEY NOT NULL,
    full_name TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    business_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
];

const CREATE_INDEX_STATEMENTS = [
  'CREATE INDEX IF NOT EXISTS idx_properties_name ON properties(property_name);',
  'CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);',
  'CREATE INDEX IF NOT EXISTS idx_flats_property_id ON flats(property_id);',
  'CREATE INDEX IF NOT EXISTS idx_flats_status ON flats(status);',
  'CREATE INDEX IF NOT EXISTS idx_tenants_full_name ON tenants(full_name);',
  'CREATE INDEX IF NOT EXISTS idx_tenants_phone ON tenants(phone);',
  'CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);',
  'CREATE INDEX IF NOT EXISTS idx_agreements_tenant_id ON agreements(tenant_id);',
  'CREATE INDEX IF NOT EXISTS idx_agreements_property_id ON agreements(property_id);',
  'CREATE INDEX IF NOT EXISTS idx_agreements_flat_id ON agreements(flat_id);',
  'CREATE INDEX IF NOT EXISTS idx_agreements_status ON agreements(status);',
  'CREATE INDEX IF NOT EXISTS idx_deposits_agreement_id ON deposits(agreement_id);',
  'CREATE INDEX IF NOT EXISTS idx_payments_tenant_id ON payments(tenant_id);',
  'CREATE INDEX IF NOT EXISTS idx_payments_agreement_id ON payments(agreement_id);',
  'CREATE INDEX IF NOT EXISTS idx_payments_property_id ON payments(property_id);',
  'CREATE INDEX IF NOT EXISTS idx_payments_flat_id ON payments(flat_id);',
  'CREATE INDEX IF NOT EXISTS idx_payments_billing_month ON payments(billing_month);',
  'CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);',
  'CREATE INDEX IF NOT EXISTS idx_payment_transactions_payment_id ON payment_transactions(payment_id);',
  'CREATE INDEX IF NOT EXISTS idx_payment_transactions_date ON payment_transactions(payment_date);',
  'CREATE INDEX IF NOT EXISTS idx_maintenance_property_id ON maintenance(property_id);',
  'CREATE INDEX IF NOT EXISTS idx_maintenance_status ON maintenance(status);',
  'CREATE INDEX IF NOT EXISTS idx_expenses_property_id ON expenses(property_id);',
  'CREATE INDEX IF NOT EXISTS idx_expenses_maintenance_id ON expenses(maintenance_id);',
  'CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);',
  'CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(setting_key);',
];

/**
 * Ordered list of schema migrations.
 * Future schema updates append a new object with an incremented integer version.
 */
export const MIGRATIONS = [
  {
    version: 1,
    name: 'initial_rentroost_schema',
    statements: [...CREATE_TABLE_STATEMENTS, ...CREATE_INDEX_STATEMENTS],
  },
  {
    version: 2,
    name: 'add_tenant_assignments_table',
    statements: [
      `CREATE TABLE IF NOT EXISTS tenant_assignments (
        id TEXT PRIMARY KEY NOT NULL,
        tenant_id TEXT NOT NULL,
        property_id TEXT NOT NULL,
        flat_id TEXT NOT NULL,
        joining_date TEXT NOT NULL,
        monthly_rent REAL NOT NULL CHECK(monthly_rent > 0),
        security_deposit REAL NOT NULL DEFAULT 0 CHECK(security_deposit >= 0),
        status TEXT NOT NULL DEFAULT 'active' CHECK(lower(status) IN ('active', 'completed', 'inactive')),
        end_date TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK(end_date IS NULL OR end_date >= joining_date),
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (flat_id) REFERENCES flats(id) ON DELETE RESTRICT ON UPDATE CASCADE
      );`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_assignments_active_flat
        ON tenant_assignments(flat_id) WHERE lower(status) = 'active';`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_assignments_active_tenant
        ON tenant_assignments(tenant_id) WHERE lower(status) = 'active';`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_assignments_tenant_id
        ON tenant_assignments(tenant_id);`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_assignments_property_id
        ON tenant_assignments(property_id);`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_assignments_flat_id
        ON tenant_assignments(flat_id);`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_assignments_status
        ON tenant_assignments(status);`,
    ],
  },
  {
    version: 3,
    name: 'add_agreement_assignment_fk_and_deposit_transactions',
    statements: [
      `ALTER TABLE agreements ADD COLUMN tenant_assignment_id TEXT REFERENCES tenant_assignments(id) ON DELETE RESTRICT ON UPDATE CASCADE;`,
      `ALTER TABLE agreements ADD COLUMN document_name TEXT;`,
      `ALTER TABLE agreements ADD COLUMN document_size INTEGER CHECK(document_size IS NULL OR document_size >= 0);`,
      `CREATE INDEX IF NOT EXISTS idx_agreements_tenant_assignment_id ON agreements(tenant_assignment_id);`,
      `CREATE TABLE IF NOT EXISTS deposit_transactions (
        id TEXT PRIMARY KEY NOT NULL,
        deposit_id TEXT NOT NULL,
        transaction_type TEXT NOT NULL CHECK(lower(transaction_type) IN ('received', 'refund')),
        amount REAL NOT NULL CHECK(amount > 0),
        transaction_date TEXT NOT NULL,
        payment_method TEXT,
        reference TEXT,
        description TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (deposit_id) REFERENCES deposits(id) ON DELETE RESTRICT ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_deposit_transactions_deposit_id
        ON deposit_transactions(deposit_id);`,
      `CREATE INDEX IF NOT EXISTS idx_deposit_transactions_type
        ON deposit_transactions(transaction_type);`,
      `CREATE INDEX IF NOT EXISTS idx_deposit_transactions_date
        ON deposit_transactions(transaction_date);`,
    ],
  },
  {
    version: 4,
    name: 'add_rent_tracking_columns_and_unique_tenant_month',
    statements: [
      `ALTER TABLE payments ADD COLUMN rent_month INTEGER CHECK(rent_month IS NULL OR (rent_month BETWEEN 1 AND 12));`,
      `ALTER TABLE payments ADD COLUMN rent_year INTEGER CHECK(rent_year IS NULL OR (rent_year BETWEEN 1950 AND 2100));`,
      `ALTER TABLE payments ADD COLUMN paid_amount REAL NOT NULL DEFAULT 0 CHECK(paid_amount >= 0);`,
      `ALTER TABLE payment_transactions ADD COLUMN tenant_id TEXT REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE;`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_tenant_billing_month
        ON payments(tenant_id, billing_month);`,
      `CREATE INDEX IF NOT EXISTS idx_payments_due_date
        ON payments(due_date);`,
      `CREATE INDEX IF NOT EXISTS idx_payment_transactions_tenant_id
        ON payment_transactions(tenant_id);`,
      `UPDATE payments
       SET rent_month = CAST(substr(billing_month, 6, 2) AS INTEGER),
           rent_year = CAST(substr(billing_month, 1, 4) AS INTEGER)
       WHERE rent_month IS NULL OR rent_year IS NULL;`,
      `UPDATE payments
       SET paid_amount = COALESCE(
         (SELECT SUM(pt.amount) FROM payment_transactions pt WHERE pt.payment_id = payments.id),
         0
       );`,
      `UPDATE payment_transactions
       SET tenant_id = (SELECT p.tenant_id FROM payments p WHERE p.id = payment_transactions.payment_id)
       WHERE tenant_id IS NULL;`,
    ],
  },
  {
    version: 5,
    name: 'add_receipts_table',
    statements: [
      `CREATE TABLE IF NOT EXISTS receipts (
        id TEXT PRIMARY KEY NOT NULL,
        receipt_number TEXT UNIQUE NOT NULL CHECK(length(trim(receipt_number)) > 0),
        payment_transaction_id TEXT UNIQUE NOT NULL,
        tenant_id TEXT NOT NULL,
        rent_record_id TEXT NOT NULL,
        property_id TEXT NOT NULL,
        flat_id TEXT NOT NULL,
        billing_month TEXT NOT NULL,
        monthly_rent REAL NOT NULL CHECK(monthly_rent >= 0),
        amount_received REAL NOT NULL CHECK(amount_received > 0),
        total_paid_after_transaction REAL NOT NULL CHECK(total_paid_after_transaction >= 0),
        outstanding_after_transaction REAL NOT NULL CHECK(outstanding_after_transaction >= 0),
        payment_date TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        transaction_reference TEXT,
        landlord_name TEXT,
        landlord_phone TEXT,
        landlord_email TEXT,
        property_address TEXT,
        pdf_file_path TEXT,
        generation_status TEXT NOT NULL DEFAULT 'pending' CHECK(lower(generation_status) IN ('pending', 'generated', 'failed')),
        generation_error TEXT,
        generated_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (payment_transaction_id) REFERENCES payment_transactions(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (rent_record_id) REFERENCES payments(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (flat_id) REFERENCES flats(id) ON DELETE RESTRICT ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_receipts_receipt_number
        ON receipts(receipt_number);`,
      `CREATE INDEX IF NOT EXISTS idx_receipts_payment_transaction_id
        ON receipts(payment_transaction_id);`,
      `CREATE INDEX IF NOT EXISTS idx_receipts_tenant_id
        ON receipts(tenant_id);`,
      `CREATE INDEX IF NOT EXISTS idx_receipts_rent_record_id
        ON receipts(rent_record_id);`,
      `CREATE INDEX IF NOT EXISTS idx_receipts_billing_month
        ON receipts(billing_month);`,
      `CREATE INDEX IF NOT EXISTS idx_receipts_generation_status
        ON receipts(generation_status);`,
    ],
  },
  {
    version: 6,
    name: 'add_notification_settings_and_history_tables',
    statements: [
      `CREATE TABLE IF NOT EXISTS notification_settings (
        id TEXT PRIMARY KEY NOT NULL,
        notifications_enabled INTEGER NOT NULL DEFAULT 1 CHECK(notifications_enabled IN (0, 1)),
        upcoming_reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK(upcoming_reminder_enabled IN (0, 1)),
        due_date_reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK(due_date_reminder_enabled IN (0, 1)),
        overdue_reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK(overdue_reminder_enabled IN (0, 1)),
        partial_payment_notification_enabled INTEGER NOT NULL DEFAULT 1 CHECK(partial_payment_notification_enabled IN (0, 1)),
        reminder_days_before INTEGER NOT NULL DEFAULT 3 CHECK(reminder_days_before IN (1, 3, 5, 7)),
        overdue_frequency TEXT NOT NULL DEFAULT 'every_3_days' CHECK(lower(overdue_frequency) IN ('every_day', 'every_3_days', 'every_7_days', 'disabled')),
        reminder_time TEXT NOT NULL DEFAULT '09:00',
        sound_enabled INTEGER NOT NULL DEFAULT 1 CHECK(sound_enabled IN (0, 1)),
        updated_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS notification_history (
        id TEXT PRIMARY KEY NOT NULL,
        dedupe_key TEXT UNIQUE,
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        message TEXT NOT NULL CHECK(length(trim(message)) > 0),
        notification_type TEXT NOT NULL CHECK(lower(notification_type) IN ('upcoming', 'due_date', 'overdue', 'partial_payment')),
        tenant_id TEXT,
        rent_record_id TEXT,
        tenant_name TEXT,
        property_name TEXT,
        flat_number TEXT,
        scheduled_notification_id TEXT,
        scheduled_at TEXT,
        sent_at TEXT,
        status TEXT NOT NULL DEFAULT 'scheduled' CHECK(lower(status) IN ('scheduled', 'sent', 'cancelled', 'in_app_only')),
        read_status INTEGER NOT NULL DEFAULT 0 CHECK(read_status IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE SET NULL ON UPDATE CASCADE,
        FOREIGN KEY (rent_record_id) REFERENCES payments(id) ON DELETE SET NULL ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_type
        ON notification_history(notification_type);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_tenant
        ON notification_history(tenant_id);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_rent_record
        ON notification_history(rent_record_id);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_scheduled_id
        ON notification_history(scheduled_notification_id);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_status
        ON notification_history(status);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_read
        ON notification_history(read_status);`,
    ],
  },
  {
    version: 7,
    name: 'add_maintenance_management_tables',
    disableForeignKeys: true,
    statements: [
      `CREATE TABLE IF NOT EXISTS service_providers (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL CHECK(length(trim(name)) > 0),
        phone TEXT NOT NULL CHECK(length(trim(phone)) > 0),
        service_category TEXT NOT NULL,
        assigned_date TEXT,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK(lower(status) IN ('active', 'inactive')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS maintenance_v7 (
        id TEXT PRIMARY KEY NOT NULL,
        property_id TEXT NOT NULL,
        flat_id TEXT,
        tenant_id TEXT,
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        category TEXT NOT NULL DEFAULT 'General Maintenance',
        priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK(upper(priority) IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
        description TEXT,
        request_date TEXT NOT NULL,
        expected_completion_date TEXT,
        completion_date TEXT,
        assigned_technician_id TEXT,
        assigned_person TEXT,
        estimated_cost REAL NOT NULL DEFAULT 0 CHECK(estimated_cost >= 0),
        actual_cost REAL NOT NULL DEFAULT 0 CHECK(actual_cost >= 0),
        completion_notes TEXT,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK(upper(status) IN ('PENDING', 'IN_PROGRESS', 'IN PROGRESS', 'COMPLETED', 'CANCELLED')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (flat_id) REFERENCES flats(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (assigned_technician_id) REFERENCES service_providers(id) ON DELETE SET NULL ON UPDATE CASCADE
      );`,
      `INSERT INTO maintenance_v7 (
        id, property_id, flat_id, tenant_id, title, category, priority,
        description, request_date, estimated_cost, actual_cost, assigned_person,
        status, created_at, updated_at
      )
      SELECT
        id,
        property_id,
        flat_id,
        tenant_id,
        title,
        COALESCE(NULLIF(trim(category), ''), 'General Maintenance'),
        'MEDIUM',
        description,
        COALESCE(NULLIF(trim(request_date), ''), substr(created_at, 1, 10)),
        COALESCE(estimated_cost, 0),
        COALESCE(actual_cost, 0),
        assigned_person,
        CASE
          WHEN lower(trim(COALESCE(status, 'pending'))) IN ('in progress', 'in_progress') THEN 'IN_PROGRESS'
          WHEN lower(trim(COALESCE(status, 'pending'))) = 'completed' THEN 'COMPLETED'
          WHEN lower(trim(COALESCE(status, 'pending'))) = 'cancelled' THEN 'CANCELLED'
          ELSE 'PENDING'
        END,
        created_at,
        updated_at
      FROM maintenance;`,
      `DROP TABLE maintenance;`,
      `ALTER TABLE maintenance_v7 RENAME TO maintenance;`,
      `CREATE TABLE IF NOT EXISTS maintenance_expenses (
        id TEXT PRIMARY KEY NOT NULL,
        maintenance_request_id TEXT NOT NULL,
        property_id TEXT NOT NULL,
        flat_id TEXT,
        amount REAL NOT NULL CHECK(amount > 0),
        estimated_cost REAL NOT NULL DEFAULT 0 CHECK(estimated_cost >= 0),
        description TEXT NOT NULL CHECK(length(trim(description)) > 0),
        payment_date TEXT NOT NULL,
        payment_method TEXT NOT NULL CHECK(payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Other')),
        vendor_name TEXT,
        notes TEXT,
        dedupe_key TEXT UNIQUE,
        created_at TEXT NOT NULL,
        FOREIGN KEY (maintenance_request_id) REFERENCES maintenance(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
        FOREIGN KEY (flat_id) REFERENCES flats(id) ON DELETE RESTRICT ON UPDATE CASCADE
      );`,
      `CREATE TABLE IF NOT EXISTS maintenance_attachments (
        id TEXT PRIMARY KEY NOT NULL,
        maintenance_request_id TEXT NOT NULL,
        photo_type TEXT NOT NULL DEFAULT 'reference' CHECK(lower(photo_type) IN ('before', 'after', 'reference')),
        file_uri TEXT NOT NULL CHECK(length(trim(file_uri)) > 0),
        file_name TEXT,
        mime_type TEXT,
        file_size INTEGER DEFAULT 0 CHECK(file_size IS NULL OR file_size >= 0),
        caption TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (maintenance_request_id) REFERENCES maintenance(id) ON DELETE CASCADE ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_maintenance_property_id ON maintenance(property_id);`,
      `CREATE INDEX IF NOT EXISTS idx_maintenance_flat_id ON maintenance(flat_id);`,
      `CREATE INDEX IF NOT EXISTS idx_maintenance_tenant_id ON maintenance(tenant_id);`,
      `CREATE INDEX IF NOT EXISTS idx_maintenance_status ON maintenance(status);`,
      `CREATE INDEX IF NOT EXISTS idx_maintenance_priority ON maintenance(priority);`,
      `CREATE INDEX IF NOT EXISTS idx_maintenance_request_date ON maintenance(request_date);`,
      `CREATE INDEX IF NOT EXISTS idx_maintenance_technician_id ON maintenance(assigned_technician_id);`,
      `CREATE INDEX IF NOT EXISTS idx_service_providers_category ON service_providers(service_category);`,
      `CREATE INDEX IF NOT EXISTS idx_service_providers_status ON service_providers(status);`,
      `CREATE INDEX IF NOT EXISTS idx_maint_expenses_request_id ON maintenance_expenses(maintenance_request_id);`,
      `CREATE INDEX IF NOT EXISTS idx_maint_expenses_property_id ON maintenance_expenses(property_id);`,
      `CREATE INDEX IF NOT EXISTS idx_maint_expenses_flat_id ON maintenance_expenses(flat_id);`,
      `CREATE INDEX IF NOT EXISTS idx_maint_expenses_payment_date ON maintenance_expenses(payment_date);`,
      `CREATE INDEX IF NOT EXISTS idx_maint_attachments_request_id ON maintenance_attachments(maintenance_request_id);`,
      `CREATE INDEX IF NOT EXISTS idx_maint_attachments_type ON maintenance_attachments(photo_type);`,
    ],
  },
  {
    version: 8,
    name: 'extend_landlord_profile_for_business_and_photos',
    statements: [
      `ALTER TABLE landlord_profile ADD COLUMN profile_photo_uri TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN city TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN state TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN pincode TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN business_address TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN business_phone TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN business_email TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN business_logo_uri TEXT;`,
      `ALTER TABLE landlord_profile ADD COLUMN business_notes TEXT;`,
    ],
  },
  {
    version: 9,
    name: 'add_advanced_tenant_profile_lifecycle_documents_timeline',
    disableForeignKeys: true,
    statements: [
      `CREATE TABLE IF NOT EXISTS tenants_v9 (
        id TEXT PRIMARY KEY NOT NULL,
        full_name TEXT NOT NULL CHECK(length(trim(full_name)) > 0),
        phone TEXT NOT NULL CHECK(length(trim(phone)) > 0),
        email TEXT,
        permanent_address TEXT,
        profile_photo_uri TEXT,
        notes TEXT,
        emergency_contact TEXT,
        emergency_contact_name TEXT,
        emergency_contact_relationship TEXT,
        emergency_contact_phone TEXT,
        emergency_contact_alt_phone TEXT,
        joining_date TEXT,
        notice_date TEXT,
        expected_move_out_date TEXT,
        move_out_date TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK(lower(status) IN ('upcoming', 'active', 'notice_period', 'vacated', 'inactive')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `INSERT INTO tenants_v9 (
        id, full_name, phone, email, emergency_contact, joining_date, status, created_at, updated_at
      )
      SELECT
        id,
        full_name,
        phone,
        email,
        emergency_contact,
        joining_date,
        CASE
          WHEN lower(trim(COALESCE(status, 'active'))) = 'inactive' THEN 'inactive'
          WHEN lower(trim(COALESCE(status, 'active'))) = 'upcoming' THEN 'upcoming'
          WHEN lower(trim(COALESCE(status, 'active'))) IN ('notice_period', 'notice period') THEN 'notice_period'
          WHEN lower(trim(COALESCE(status, 'active'))) = 'vacated' THEN 'vacated'
          ELSE 'active'
        END,
        created_at,
        updated_at
      FROM tenants;`,
      `DROP TABLE tenants;`,
      `ALTER TABLE tenants_v9 RENAME TO tenants;`,
      `CREATE INDEX IF NOT EXISTS idx_tenants_full_name ON tenants(full_name);`,
      `CREATE INDEX IF NOT EXISTS idx_tenants_phone ON tenants(phone);`,
      `CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);`,
      `CREATE INDEX IF NOT EXISTS idx_tenants_joining_date ON tenants(joining_date);`,
      `CREATE TABLE IF NOT EXISTS tenant_documents (
        id TEXT PRIMARY KEY NOT NULL,
        tenant_id TEXT NOT NULL,
        document_type TEXT NOT NULL CHECK(document_type IN ('Rental Agreement', 'Identity Document', 'Address Proof', 'Other')),
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        file_uri TEXT NOT NULL CHECK(length(trim(file_uri)) > 0),
        file_name TEXT,
        mime_type TEXT,
        file_size INTEGER DEFAULT 0 CHECK(file_size IS NULL OR file_size >= 0),
        notes TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_documents_tenant_id ON tenant_documents(tenant_id);`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_documents_type ON tenant_documents(document_type);`,
      `CREATE TABLE IF NOT EXISTS tenant_activity_logs (
        id TEXT PRIMARY KEY NOT NULL,
        tenant_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        description TEXT,
        event_date TEXT NOT NULL,
        dedupe_key TEXT UNIQUE,
        metadata_json TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_activity_tenant_id ON tenant_activity_logs(tenant_id);`,
      `CREATE INDEX IF NOT EXISTS idx_tenant_activity_date ON tenant_activity_logs(event_date);`,
      `ALTER TABLE notification_settings ADD COLUMN agreement_expiry_alerts INTEGER NOT NULL DEFAULT 1 CHECK(agreement_expiry_alerts IN (0, 1));`,
      `CREATE TABLE IF NOT EXISTS notification_history_v9 (
        id TEXT PRIMARY KEY NOT NULL,
        dedupe_key TEXT UNIQUE,
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        message TEXT NOT NULL CHECK(length(trim(message)) > 0),
        notification_type TEXT NOT NULL CHECK(lower(notification_type) IN ('upcoming', 'due_date', 'overdue', 'partial_payment', 'lease_expiry')),
        tenant_id TEXT,
        rent_record_id TEXT,
        agreement_id TEXT,
        tenant_name TEXT,
        property_name TEXT,
        flat_number TEXT,
        scheduled_notification_id TEXT,
        scheduled_at TEXT,
        sent_at TEXT,
        status TEXT NOT NULL DEFAULT 'scheduled' CHECK(lower(status) IN ('scheduled', 'sent', 'cancelled', 'in_app_only')),
        read_status INTEGER NOT NULL DEFAULT 0 CHECK(read_status IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE SET NULL ON UPDATE CASCADE,
        FOREIGN KEY (rent_record_id) REFERENCES payments(id) ON DELETE SET NULL ON UPDATE CASCADE,
        FOREIGN KEY (agreement_id) REFERENCES agreements(id) ON DELETE SET NULL ON UPDATE CASCADE
      );`,
      `INSERT INTO notification_history_v9 (
        id, dedupe_key, title, message, notification_type, tenant_id, rent_record_id,
        tenant_name, property_name, flat_number, scheduled_notification_id, scheduled_at,
        sent_at, status, read_status, created_at, updated_at
      )
      SELECT
        id, dedupe_key, title, message, notification_type, tenant_id, rent_record_id,
        tenant_name, property_name, flat_number, scheduled_notification_id, scheduled_at,
        sent_at, status, read_status, created_at, updated_at
      FROM notification_history;`,
      `DROP TABLE notification_history;`,
      `ALTER TABLE notification_history_v9 RENAME TO notification_history;`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_type ON notification_history(notification_type);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_tenant ON notification_history(tenant_id);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_rent_record ON notification_history(rent_record_id);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_agreement ON notification_history(agreement_id);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_scheduled_id ON notification_history(scheduled_notification_id);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_status ON notification_history(status);`,
      `CREATE INDEX IF NOT EXISTS idx_notification_history_read ON notification_history(read_status);`,
    ],
  },
  {
    version: 10,
    name: 'add_advanced_property_flat_documents_expenses_activity',
    disableForeignKeys: true,
    statements: [
      `ALTER TABLE properties ADD COLUMN image_uri TEXT;`,
      `ALTER TABLE properties ADD COLUMN gallery_uris_json TEXT;`,
      `ALTER TABLE properties ADD COLUMN amenities TEXT;`,
      `ALTER TABLE properties ADD COLUMN purchase_date TEXT;`,
      `ALTER TABLE properties ADD COLUMN notes TEXT;`,
      `CREATE INDEX IF NOT EXISTS idx_properties_type ON properties(property_type);`,
      `CREATE TABLE IF NOT EXISTS flats_v10 (
        id TEXT PRIMARY KEY NOT NULL,
        property_id TEXT NOT NULL,
        flat_number TEXT NOT NULL CHECK(length(trim(flat_number)) > 0),
        block_wing TEXT,
        floor_number INTEGER DEFAULT 0 CHECK(floor_number IS NULL OR floor_number >= 0),
        flat_type TEXT,
        furnishing_status TEXT,
        monthly_rent REAL DEFAULT 0 CHECK(monthly_rent IS NULL OR monthly_rent >= 0),
        security_deposit REAL DEFAULT 0 CHECK(security_deposit IS NULL OR security_deposit >= 0),
        bedrooms INTEGER DEFAULT 1 CHECK(bedrooms IS NULL OR bedrooms >= 0),
        bathrooms INTEGER DEFAULT 1 CHECK(bathrooms IS NULL OR bathrooms >= 0),
        description TEXT,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'vacant' CHECK(lower(status) IN ('vacant', 'occupied', 'reserved', 'maintenance', 'under maintenance', 'under_maintenance', 'unavailable', 'inactive')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (property_id, flat_number),
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT ON UPDATE CASCADE
      );`,
      `INSERT INTO flats_v10 (
        id, property_id, flat_number, floor_number, monthly_rent, bedrooms, bathrooms,
        description, status, created_at, updated_at
      )
      SELECT
        id,
        property_id,
        flat_number,
        floor_number,
        monthly_rent,
        bedrooms,
        bathrooms,
        description,
        CASE
          WHEN lower(trim(COALESCE(status, 'vacant'))) = 'occupied' THEN 'occupied'
          WHEN lower(trim(COALESCE(status, 'vacant'))) = 'reserved' THEN 'reserved'
          WHEN lower(trim(COALESCE(status, 'vacant'))) IN ('maintenance', 'under maintenance', 'under_maintenance') THEN 'maintenance'
          WHEN lower(trim(COALESCE(status, 'vacant'))) IN ('unavailable', 'inactive') THEN 'inactive'
          ELSE 'vacant'
        END,
        created_at,
        updated_at
      FROM flats;`,
      `DROP TABLE flats;`,
      `ALTER TABLE flats_v10 RENAME TO flats;`,
      `CREATE INDEX IF NOT EXISTS idx_flats_property_id ON flats(property_id);`,
      `CREATE INDEX IF NOT EXISTS idx_flats_status ON flats(status);`,
      `CREATE INDEX IF NOT EXISTS idx_flats_block_floor ON flats(property_id, block_wing, floor_number);`,
      `ALTER TABLE expenses ADD COLUMN flat_id TEXT REFERENCES flats(id) ON DELETE SET NULL ON UPDATE CASCADE;`,
      `ALTER TABLE expenses ADD COLUMN payment_method TEXT DEFAULT 'Cash';`,
      `ALTER TABLE expenses ADD COLUMN dedupe_key TEXT;`,
      `CREATE INDEX IF NOT EXISTS idx_expenses_property_id ON expenses(property_id);`,
      `CREATE INDEX IF NOT EXISTS idx_expenses_flat_id ON expenses(flat_id);`,
      `CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_dedupe_key ON expenses(dedupe_key);`,
      `CREATE TABLE IF NOT EXISTS property_documents (
        id TEXT PRIMARY KEY NOT NULL,
        property_id TEXT NOT NULL,
        document_type TEXT NOT NULL CHECK(document_type IN ('Ownership Document', 'Property Tax Receipt', 'Maintenance Record', 'Insurance Document', 'Other')),
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        file_uri TEXT NOT NULL CHECK(length(trim(file_uri)) > 0),
        file_name TEXT,
        mime_type TEXT,
        file_size INTEGER DEFAULT 0 CHECK(file_size IS NULL OR file_size >= 0),
        notes TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_property_documents_property_id ON property_documents(property_id);`,
      `CREATE INDEX IF NOT EXISTS idx_property_documents_type ON property_documents(document_type);`,
      `CREATE TABLE IF NOT EXISTS property_activity_logs (
        id TEXT PRIMARY KEY NOT NULL,
        property_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        title TEXT NOT NULL CHECK(length(trim(title)) > 0),
        description TEXT,
        event_date TEXT NOT NULL,
        dedupe_key TEXT UNIQUE,
        metadata_json TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE ON UPDATE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_property_activity_property_id ON property_activity_logs(property_id);`,
      `CREATE INDEX IF NOT EXISTS idx_property_activity_date ON property_activity_logs(event_date);`,
    ],
  },
];
