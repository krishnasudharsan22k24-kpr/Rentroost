# RentRoost SQLite Database Architecture

- **Database Filename:** `rentroost.db`
- **Engine & Driver:** SQLite via `expo-sqlite` (`~58.0.20`) in persistent device storage
- **Current Schema Version:** `10` (`PRAGMA user_version = 10`)

---

## Core Modules (`src/database/`)

- `schema.js` — Table DDL statements, `CHECK` and `UNIQUE` constraints, indexes, and versioned `MIGRATIONS`.
- `database.js` — Singleton database lifecycle (`initializeDatabase`, `getDatabase`, `closeDatabase`), `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, serialized transaction helper (`executeInTransaction`), and migration runner.
- `databaseOperations.js` — Parameterized CRUD utilities (`insertRecord`, `getRecords`, `getRecordById`, `updateRecord`, `deleteRecord`, `executeQuery`, `queryFirst`, `runStatement`, `runTransaction`, `checkDatabaseConnection`, `generateId`).
- `databaseHealth.js` — Non-destructive diagnostics (`runDatabaseHealthCheck`) checking connection, table existence, schema version, foreign key enforcement, and write/rollback behavior.
- `repositories/` — SQLite domain repositories (`propertyRepository.js`, `flatRepository.js`, `tenantRepository.js`, `tenantAssignmentRepository.js`, `agreementRepository.js`, `depositRepository.js`, `rentRepository.js`, `paymentRepository.js`, `receiptRepository.js`, `notificationRepository.js`, `serviceProviderRepository.js`, `maintenanceRepository.js`, `financialReportRepository.js`).
- `index.js` — Barrel export for database modules and repositories.

---

## Database Tables (23 Tables)

1. **`properties`** (extended in migration version `10`)
   - `id` (`TEXT PRIMARY KEY`), `property_name` (`NOT NULL`), `property_type`, `address` (`NOT NULL`), `city`, `state`, `pincode`, `number_of_floors` (`>= 0`), `total_flats` (`>= 0`), `description`, `image_uri`, `gallery_uris_json`, `amenities`, `purchase_date`, `notes`, `created_at`, `updated_at`
2. **`flats`** (extended in migration version `10`)
   - `id` (`TEXT PRIMARY KEY`), `property_id` (`NOT NULL`), `flat_number` (`NOT NULL`), `block_wing`, `floor_number` (`>= 0`), `flat_type`, `furnishing_status`, `monthly_rent` (`>= 0`), `security_deposit` (`>= 0`), `bedrooms` (`>= 0`), `bathrooms` (`>= 0`), `description`, `notes`, `status` (`'vacant' | 'occupied' | 'reserved' | 'maintenance' | 'under_maintenance' | 'unavailable' | 'inactive'`), `created_at`, `updated_at`
   - Constraint: `UNIQUE(property_id, flat_number)`
3. **`tenants`** (extended in migration version `9`)
   - `id` (`TEXT PRIMARY KEY`), `full_name` (`NOT NULL`), `phone` (`NOT NULL`), `email`, `permanent_address`, `profile_photo_uri`, `notes`, `emergency_contact`, `emergency_contact_name`, `emergency_contact_relationship`, `emergency_contact_phone`, `emergency_contact_alt_phone`, `joining_date`, `notice_date`, `expected_move_out_date`, `move_out_date`, `status` (`'upcoming' | 'active' | 'notice_period' | 'vacated' | 'inactive'`), `created_at`, `updated_at`
4. **`agreements`** (extended in migration version `3`)
   - `id` (`TEXT PRIMARY KEY`), `agreement_number` (`UNIQUE`), `tenant_id` (`NOT NULL`), `tenant_assignment_id`, `property_id` (`NOT NULL`), `flat_id` (`NOT NULL`), `start_date` (`NOT NULL`), `end_date` (`NOT NULL`, `>= start_date`), `monthly_rent` (`NOT NULL`, `>= 0`), `security_deposit` (`>= 0`), `renewal_date`, `document_uri`, `document_name`, `document_size`, `status`, `created_at`, `updated_at`
5. **`deposits`**
   - `id` (`TEXT PRIMARY KEY`), `agreement_id` (`UNIQUE NOT NULL`), `original_amount` (`NOT NULL`, `>= 0`), `received_date`, `description`, `created_at`, `updated_at`
   - Refundable balance is derived from `original_amount` minus recorded refunds.
6. **`payments`** (monthly rent obligations, extended in migration version `4`)
   - `id` (`TEXT PRIMARY KEY`), `tenant_id` (`NOT NULL`), `agreement_id` (`NOT NULL`), `property_id` (`NOT NULL`), `flat_id` (`NOT NULL`), `billing_month` (`NOT NULL`, `YYYY-MM` format check), `rent_month` (`1..12`), `rent_year`, `rent_due` (`NOT NULL`, `>= 0`), `paid_amount` (`>= 0`), `due_date` (`NOT NULL`), `status` (`'pending' | 'paid' | 'overdue' | 'partially paid' | 'partially_paid'`), `created_at`, `updated_at`
   - Constraints: `UNIQUE(agreement_id, billing_month)` and `UNIQUE(tenant_id, billing_month)`
7. **`payment_transactions`** (supports multiple partial payments per obligation, extended in migration version `4`)
   - `id` (`TEXT PRIMARY KEY`), `payment_id` (`NOT NULL`), `tenant_id` (`REFERENCES tenants(id)`), `amount` (`NOT NULL`, `> 0`), `payment_date` (`NOT NULL`), `payment_method`, `transaction_reference`, `receipt_number` (`UNIQUE`), `description`, `created_at`
8. **`maintenance`** (extended in migration version `7`)
   - `id` (`TEXT PRIMARY KEY`), `property_id` (`NOT NULL`), `flat_id`, `tenant_id`, `title` (`NOT NULL`), `category` (`NOT NULL`), `priority` (`'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'`), `description`, `request_date` (`NOT NULL`), `expected_completion_date`, `completion_date`, `assigned_technician_id`, `assigned_person`, `estimated_cost` (`>= 0`), `actual_cost` (`>= 0`), `completion_notes`, `notes`, `status` (`'PENDING' | 'IN_PROGRESS' | 'IN PROGRESS' | 'COMPLETED' | 'CANCELLED'`), `created_at`, `updated_at`
9. **`expenses`** (extended in migration version `10`)
   - `id` (`TEXT PRIMARY KEY`), `property_id`, `flat_id`, `maintenance_id`, `title` (`NOT NULL`), `category`, `amount` (`NOT NULL`, `>= 0`), `expense_date` (`NOT NULL`), `payment_method`, `description`, `attachment_uri`, `dedupe_key` (`UNIQUE`), `created_at`, `updated_at`
10. **`settings`**
    - `id` (`TEXT PRIMARY KEY`), `setting_key` (`UNIQUE NOT NULL`), `setting_value`, `updated_at`
11. **`landlord_profile`** (extended in migration version `8`)
    - `id` (`TEXT PRIMARY KEY`), `full_name`, `profile_photo_uri`, `phone`, `email`, `address`, `city`, `state`, `pincode`, `business_name`, `business_address`, `business_phone`, `business_email`, `business_logo_uri`, `business_notes`, `created_at`, `updated_at`
12. **`tenant_assignments`** (added in migration version `2`)
    - `id` (`TEXT PRIMARY KEY`), `tenant_id` (`NOT NULL`), `property_id` (`NOT NULL`), `flat_id` (`NOT NULL`), `joining_date` (`NOT NULL`), `monthly_rent` (`NOT NULL`, `> 0`), `security_deposit` (`>= 0`), `status` (`'active' | 'completed' | 'inactive'`), `end_date` (`>= joining_date`), `created_at`, `updated_at`
    - Partial unique indexes enforce at most one active tenant per flat and at most one active flat per tenant while preserving completed assignment history.
13. **`deposit_transactions`** (added in migration version `3`)
    - `id` (`TEXT PRIMARY KEY`), `deposit_id` (`NOT NULL`), `transaction_type` (`'received' | 'refund'`), `amount` (`NOT NULL`, `> 0`), `transaction_date` (`NOT NULL`), `payment_method`, `reference`, `description`, `created_at`
    - Records original deposit receipts and partial/full refunds against `deposits(id)` completely separate from rental income (`payments` / `payment_transactions`).
14. **`receipts`** (added in migration version `5`)
    - `id` (`TEXT PRIMARY KEY`), `receipt_number` (`UNIQUE NOT NULL`), `payment_transaction_id` (`UNIQUE NOT NULL`), `tenant_id` (`NOT NULL`), `rent_record_id` (`NOT NULL`), `property_id` (`NOT NULL`), `flat_id` (`NOT NULL`), `billing_month` (`NOT NULL`), `monthly_rent` (`>= 0`), `amount_received` (`> 0`), `total_paid_after_transaction` (`>= 0`), `outstanding_after_transaction` (`>= 0`), `payment_date` (`NOT NULL`), `payment_method` (`NOT NULL`), `transaction_reference`, `landlord_name`, `landlord_phone`, `landlord_email`, `property_address`, `pdf_file_path`, `generation_status` (`'pending' | 'generated' | 'failed'`), `generation_error`, `generated_at`, `created_at`, `updated_at`
15. **`notification_settings`** (added in migration version `6`, extended in version `9`)
    - `id` (`TEXT PRIMARY KEY`), `notifications_enabled` (`0 | 1`), `upcoming_reminder_enabled` (`0 | 1`), `due_date_reminder_enabled` (`0 | 1`), `overdue_reminder_enabled` (`0 | 1`), `partial_payment_notification_enabled` (`0 | 1`), `agreement_expiry_alerts` (`0 | 1`), `reminder_days_before` (`1 | 3 | 5 | 7`), `overdue_frequency` (`'every_day' | 'every_3_days' | 'every_7_days' | 'disabled'`), `reminder_time` (`HH:MM`), `sound_enabled` (`0 | 1`), `updated_at`
16. **`notification_history`** (added in migration version `6`, extended in version `9`)
    - `id` (`TEXT PRIMARY KEY`), `dedupe_key` (`UNIQUE`), `title` (`NOT NULL`), `message` (`NOT NULL`), `notification_type` (`'upcoming' | 'due_date' | 'overdue' | 'partial_payment' | 'lease_expiry'`), `tenant_id`, `rent_record_id`, `agreement_id`, `tenant_name`, `property_name`, `flat_number`, `scheduled_notification_id`, `scheduled_at`, `sent_at`, `status` (`'scheduled' | 'sent' | 'cancelled' | 'in_app_only'`), `read_status` (`0 | 1`), `created_at`, `updated_at`
17. **`service_providers`** (added in migration version `7`)
    - `id` (`TEXT PRIMARY KEY`), `name` (`NOT NULL`), `phone` (`NOT NULL`), `service_category` (`NOT NULL`), `assigned_date`, `notes`, `status` (`'active' | 'inactive'`), `created_at`, `updated_at`
18. **`maintenance_expenses`** (added in migration version `7`)
    - `id` (`TEXT PRIMARY KEY`), `maintenance_request_id` (`NOT NULL`), `property_id` (`NOT NULL`), `flat_id`, `amount` (`NOT NULL`, `> 0`), `estimated_cost` (`>= 0`), `description` (`NOT NULL`), `payment_date` (`NOT NULL`), `payment_method` (`'Cash' | 'UPI' | 'Bank Transfer' | 'Other'`), `vendor_name`, `notes`, `dedupe_key` (`UNIQUE`), `created_at`
19. **`maintenance_attachments`** (added in migration version `7`)
    - `id` (`TEXT PRIMARY KEY`), `maintenance_request_id` (`NOT NULL`), `photo_type` (`'before' | 'after' | 'reference'`), `file_uri` (`NOT NULL`), `file_name`, `mime_type`, `file_size`, `caption`, `created_at`
20. **`tenant_documents`** (added in migration version `9`)
    - `id` (`TEXT PRIMARY KEY`), `tenant_id` (`NOT NULL`), `document_type` (`'Rental Agreement' | 'Identity Document' | 'Address Proof' | 'Other'`), `title` (`NOT NULL`), `file_uri` (`NOT NULL`), `file_name`, `mime_type`, `file_size`, `notes`, `created_at`
21. **`tenant_activity_logs`** (added in migration version `9`)
    - `id` (`TEXT PRIMARY KEY`), `tenant_id` (`NOT NULL`), `event_type` (`NOT NULL`), `title` (`NOT NULL`), `description`, `event_date` (`NOT NULL`), `dedupe_key` (`UNIQUE`), `metadata_json`, `created_at`
22. **`property_documents`** (added in migration version `10`)
    - `id` (`TEXT PRIMARY KEY`), `property_id` (`NOT NULL`), `document_type` (`'Ownership Document' | 'Property Tax Receipt' | 'Maintenance Record' | 'Insurance Document' | 'Other'`), `title` (`NOT NULL`), `file_uri` (`NOT NULL`), `file_name`, `mime_type`, `file_size`, `notes`, `created_at`
23. **`property_activity_logs`** (added in migration version `10`)
    - `id` (`TEXT PRIMARY KEY`), `property_id` (`NOT NULL`), `event_type` (`NOT NULL`), `title` (`NOT NULL`), `description`, `event_date` (`NOT NULL`), `dedupe_key` (`UNIQUE`), `metadata_json`, `created_at`

---

## Relationships & Foreign Key Rules

- `flats.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `tenant_assignments.tenant_id` → `tenants(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `tenant_assignments.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `tenant_assignments.flat_id` → `flats(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `agreements.tenant_id` → `tenants(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `agreements.tenant_assignment_id` → `tenant_assignments(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `agreements.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `agreements.flat_id` → `flats(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `deposits.agreement_id` → `agreements(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `deposit_transactions.deposit_id` → `deposits(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `payments.tenant_id` → `tenants(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `payments.agreement_id` → `agreements(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `payments.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `payments.flat_id` → `flats(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `payment_transactions.payment_id` → `payments(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `payment_transactions.tenant_id` → `tenants(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `receipts.payment_transaction_id` → `payment_transactions(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `receipts.tenant_id` → `tenants(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `receipts.rent_record_id` → `payments(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `receipts.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `receipts.flat_id` → `flats(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `maintenance.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `maintenance.flat_id` → `flats(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `maintenance.tenant_id` → `tenants(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `maintenance.assigned_technician_id` → `service_providers(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`)
- `maintenance_expenses.maintenance_request_id` → `maintenance(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `maintenance_expenses.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `maintenance_expenses.flat_id` → `flats(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `maintenance_attachments.maintenance_request_id` → `maintenance(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`)
- `expenses.property_id` → `properties(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`)
- `expenses.flat_id` → `flats(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`)
- `expenses.maintenance_id` → `maintenance(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`)
- `property_documents.property_id` → `properties(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`)
- `property_activity_logs.property_id` → `properties(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`)
- `tenant_documents.tenant_id` → `tenants(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`)
- `tenant_activity_logs.tenant_id` → `tenants(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`)
- `notification_history.tenant_id` → `tenants(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`)
- `notification_history.rent_record_id` → `payments(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`)
- `notification_history.agreement_id` → `agreements(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`)

`ON DELETE RESTRICT` prevents accidental cascade deletion of flats, agreements, deposits, rent obligations, payment transactions, and property expenses.

---

## Startup Initialization Flow

1. `src/App.js` invokes `initializeDatabase()` on startup inside `SafeAreaProvider` and `ErrorBoundary`.
2. While initialization runs, `LoadingIndicator` renders a centered startup indicator.
3. `initializeDatabase()` opens `rentroost.db`, enables `PRAGMA foreign_keys = ON` and `WAL` journal mode, checks `PRAGMA user_version`, and applies pending migrations atomically.
4. Once `initializeDatabase()` succeeds, `AppNavigator` mounts (single `NavigationContainer`).
5. On failure, an error card with a **Retry Initialization** button allows re-running `initializeDatabase()`.

---

## Migration Process & Adding Future Tables

Migrations are tracked using SQLite `PRAGMA user_version` in `src/database/schema.js`.

To add a future table (for example, `audit_log` in version `9`):
1. Increment `LATEST_SCHEMA_VERSION` in `src/database/schema.js` from `8` to `9`.
2. Append a new entry to `MIGRATIONS`:
   ```js
   {
     version: 9,
     name: 'add_audit_log_table',
     statements: [
       `CREATE TABLE IF NOT EXISTS audit_log (...);`,
       `CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at);`,
     ],
   }
   ```
3. Do not edit or drop existing Version 1-8 tables unless writing an explicit additive/alter migration step. Each migration runs inside a transaction and updates `PRAGMA user_version` only after all statements succeed.

---

## Health Check Utility

Call `runDatabaseHealthCheck()` from `src/database/databaseHealth.js` during development diagnostics to verify connection availability, schema version, foreign key enforcement, existence of all 23 tables, and a temporary write/read/rollback transaction probe (which leaves zero test records in `rentroost.db`).
