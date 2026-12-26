import { initializeDatabase } from '../database';
import {
  executeQuery,
  generateId,
  queryFirst,
  runStatement,
} from '../databaseOperations';
import { TABLE_NAMES } from '../schema';

function safeJsonParse(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function mapPropertyActivityRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    propertyId: row.property_id,
    eventType: row.event_type,
    title: row.title,
    description: row.description || '',
    eventDate: row.event_date,
    dedupeKey: row.dedupe_key || '',
    metadata: safeJsonParse(row.metadata_json),
    createdAt: row.created_at,
  };
}

/**
 * Records a timestamped property lifecycle/financial event idempotently using dedupeKey.
 */
export async function recordPropertyActivity(
  {
    propertyId,
    eventType = 'update',
    title,
    description = '',
    eventDate = '',
    dedupeKey = '',
    metadata = null,
  },
  dbOverride = null
) {
  if (!propertyId || !String(title || '').trim()) {
    return null;
  }

  if (!dbOverride) {
    await initializeDatabase();
  }

  const nowIso = new Date().toISOString();
  const normalizedDate = String(eventDate || '').trim() || nowIso.slice(0, 10);
  const normalizedDedupe = String(dedupeKey || '').trim() || null;
  const trimmedTitle = String(title || '').trim();
  const trimmedDesc = String(description || '').trim();
  const metadataJson = metadata ? JSON.stringify(metadata) : null;

  if (normalizedDedupe) {
    const existing = await queryFirst(
      `SELECT * FROM ${TABLE_NAMES.PROPERTY_ACTIVITY_LOGS} WHERE dedupe_key = ? LIMIT 1;`,
      [normalizedDedupe],
      dbOverride
    );
    if (existing) {
      return mapPropertyActivityRow(existing);
    }
  }

  const id = generateId('pal');
  await runStatement(
    `INSERT INTO ${TABLE_NAMES.PROPERTY_ACTIVITY_LOGS} (
      id, property_id, event_type, title, description, event_date, dedupe_key, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(dedupe_key) DO NOTHING;`,
    [
      id,
      propertyId,
      String(eventType || 'update').trim(),
      trimmedTitle,
      trimmedDesc,
      normalizedDate,
      normalizedDedupe,
      metadataJson,
      nowIso,
    ],
    dbOverride
  );

  const saved = normalizedDedupe
    ? await queryFirst(
        `SELECT * FROM ${TABLE_NAMES.PROPERTY_ACTIVITY_LOGS} WHERE dedupe_key = ? LIMIT 1;`,
        [normalizedDedupe],
        dbOverride
      )
    : await queryFirst(
        `SELECT * FROM ${TABLE_NAMES.PROPERTY_ACTIVITY_LOGS} WHERE id = ? LIMIT 1;`,
        [id],
        dbOverride
      );

  return mapPropertyActivityRow(saved);
}

/**
 * Returns chronological activity history (newest first) for a property by merging explicit
 * property_activity_logs entries with existing historical SQLite records (deduplicated).
 */
export async function getPropertyActivityTimeline(propertyId) {
  if (!propertyId) return [];
  await initializeDatabase();

  const [
    loggedRows,
    propertyRow,
    flatRows,
    assignmentRows,
    agreementRows,
    maintenanceRows,
    expenseRows,
    maintExpenseRows,
    docRows,
  ] = await Promise.all([
    executeQuery(
      `SELECT * FROM ${TABLE_NAMES.PROPERTY_ACTIVITY_LOGS}
       WHERE property_id = ?
       ORDER BY event_date DESC, created_at DESC;`,
      [propertyId]
    ),
    queryFirst(
      `SELECT id, property_name, property_type, total_flats, created_at, updated_at
       FROM ${TABLE_NAMES.PROPERTIES}
       WHERE id = ? LIMIT 1;`,
      [propertyId]
    ),
    executeQuery(
      `SELECT id, flat_number, block_wing, floor_number, status, created_at, updated_at
       FROM ${TABLE_NAMES.FLATS}
       WHERE property_id = ?;`,
      [propertyId]
    ),
    executeQuery(
      `SELECT ta.*, t.full_name AS tenant_name, f.flat_number AS flat_number
       FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
       LEFT JOIN ${TABLE_NAMES.TENANTS} t ON t.id = ta.tenant_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = ta.flat_id
       WHERE ta.property_id = ?;`,
      [propertyId]
    ),
    executeQuery(
      `SELECT a.*, t.full_name AS tenant_name, f.flat_number AS flat_number
       FROM ${TABLE_NAMES.AGREEMENTS} a
       LEFT JOIN ${TABLE_NAMES.TENANTS} t ON t.id = a.tenant_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
       WHERE a.property_id = ?;`,
      [propertyId]
    ),
    executeQuery(
      `SELECT m.*, f.flat_number AS flat_number
       FROM ${TABLE_NAMES.MAINTENANCE} m
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = m.flat_id
       WHERE m.property_id = ?;`,
      [propertyId]
    ),
    executeQuery(
      `SELECT e.*, f.flat_number AS flat_number
       FROM ${TABLE_NAMES.EXPENSES} e
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = e.flat_id
       WHERE e.property_id = ? AND e.maintenance_id IS NULL;`,
      [propertyId]
    ),
    executeQuery(
      `SELECT me.*, f.flat_number AS flat_number, m.title AS maintenance_title
       FROM ${TABLE_NAMES.MAINTENANCE_EXPENSES} me
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = me.flat_id
       LEFT JOIN ${TABLE_NAMES.MAINTENANCE} m ON m.id = me.maintenance_request_id
       WHERE me.property_id = ?;`,
      [propertyId]
    ),
    executeQuery(
      `SELECT * FROM ${TABLE_NAMES.PROPERTY_DOCUMENTS} WHERE property_id = ?;`,
      [propertyId]
    ),
  ]);

  const eventsByKey = new Map();
  const addUnique = (key, item) => {
    if (!key) {
      eventsByKey.set(`${item.eventType}:${item.id}`, item);
      return;
    }
    if (!eventsByKey.has(key)) {
      eventsByKey.set(key, item);
    }
  };

  for (const row of loggedRows) {
    const mapped = mapPropertyActivityRow(row);
    addUnique(mapped.dedupeKey || `log:${mapped.id}`, mapped);
  }

  if (propertyRow) {
    const createdDate = String(propertyRow.created_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    addUnique(`property_created:${propertyRow.id}`, {
      id: `derived_prop_create_${propertyRow.id}`,
      propertyId,
      eventType: 'property_created',
      title: 'Property Added',
      description: `${propertyRow.property_name} (${propertyRow.property_type || 'Property'}) added to portfolio.`,
      eventDate: createdDate,
      createdAt: propertyRow.created_at || createdDate,
    });
  }

  for (const f of flatRows) {
    const unitLabel = f.block_wing ? `${f.block_wing} - ${f.flat_number}` : `Flat ${f.flat_number}`;
    const createdDate = String(f.created_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    addUnique(`flat_added:${f.id}`, {
      id: `derived_flat_add_${f.id}`,
      propertyId,
      eventType: 'flat_added',
      title: `Unit ${unitLabel} Added`,
      description: `Floor ${Number(f.floor_number) || 0} • Monthly Rent ₹${Math.round(Number(f.monthly_rent) || 0)}.`,
      eventDate: createdDate,
      createdAt: f.created_at || createdDate,
    });
  }

  for (const a of assignmentRows) {
    const tenantLabel = a.tenant_name || 'Tenant';
    const flatLabel = a.flat_number ? `Flat ${a.flat_number}` : 'Unit';
    addUnique(`assignment_move_in:${a.id}`, {
      id: `derived_assign_in_${a.id}`,
      propertyId,
      eventType: 'tenant_move_in',
      title: `Tenant Move-In: ${tenantLabel}`,
      description: `${tenantLabel} assigned to ${flatLabel} (₹${Math.round(Number(a.monthly_rent) || 0)}/mo).`,
      eventDate: a.joining_date || String(a.created_at || '').slice(0, 10),
      createdAt: a.created_at || a.joining_date,
    });
    if (a.end_date) {
      addUnique(`assignment_move_out:${a.id}`, {
        id: `derived_assign_out_${a.id}`,
        propertyId,
        eventType: 'tenant_move_out',
        title: `Tenant Move-Out: ${tenantLabel}`,
        description: `Occupancy ended for ${flatLabel} on ${a.end_date}.`,
        eventDate: a.end_date,
        createdAt: a.updated_at || a.end_date,
      });
    }
  }

  for (const ag of agreementRows) {
    const tenantLabel = ag.tenant_name || 'Tenant';
    const flatLabel = ag.flat_number ? `Flat ${ag.flat_number}` : 'Unit';
    addUnique(`agreement_created:${ag.id}`, {
      id: `derived_agr_create_${ag.id}`,
      propertyId,
      eventType: 'agreement_created',
      title: `Lease Created: ${ag.agreement_number || 'Agreement'}`,
      description: `${tenantLabel} • ${flatLabel} (${ag.start_date} to ${ag.end_date}).`,
      eventDate: ag.start_date || String(ag.created_at || '').slice(0, 10),
      createdAt: ag.created_at || ag.start_date,
    });
    if (String(ag.status || '').toLowerCase() === 'terminated') {
      addUnique(`agreement_terminated:${ag.id}`, {
        id: `derived_agr_term_${ag.id}`,
        propertyId,
        eventType: 'agreement_terminated',
        title: `Lease Terminated: ${ag.agreement_number || 'Agreement'}`,
        description: `${tenantLabel} • ${flatLabel} agreement terminated.`,
        eventDate: String(ag.updated_at || ag.end_date || '').slice(0, 10),
        createdAt: ag.updated_at || ag.end_date,
      });
    }
  }

  for (const m of maintenanceRows) {
    if (String(m.status || '').toUpperCase() === 'COMPLETED' && m.completion_date) {
      addUnique(`maintenance_completed:${m.id}`, {
        id: `derived_maint_done_${m.id}`,
        propertyId,
        eventType: 'maintenance_completed',
        title: `Maintenance Completed: ${m.title}`,
        description: `${m.category}${m.flat_number ? ` • Flat ${m.flat_number}` : ''} resolved.`,
        eventDate: m.completion_date,
        createdAt: m.updated_at || m.completion_date,
      });
    }
  }

  for (const e of expenseRows) {
    addUnique(`expense_recorded:${e.id}`, {
      id: `derived_exp_rec_${e.id}`,
      propertyId,
      eventType: 'expense_recorded',
      title: `Expense Recorded: ${e.title}`,
      description: `${e.category || 'Expense'} • ₹${Math.round(Number(e.amount) || 0)}${e.flat_number ? ` • Flat ${e.flat_number}` : ''}.`,
      eventDate: e.expense_date,
      createdAt: e.created_at || e.expense_date,
    });
  }

  for (const me of maintExpenseRows) {
    addUnique(`maint_expense_recorded:${me.id}`, {
      id: `derived_mexp_rec_${me.id}`,
      propertyId,
      eventType: 'maintenance_expense_recorded',
      title: `Maintenance Paid: ${me.maintenance_title || me.description}`,
      description: `₹${Math.round(Number(me.amount) || 0)} via ${me.payment_method || 'Cash'}${me.flat_number ? ` • Flat ${me.flat_number}` : ''}.`,
      eventDate: me.payment_date,
      createdAt: me.created_at || me.payment_date,
    });
  }

  for (const d of docRows) {
    addUnique(`property_doc_added:${d.id}`, {
      id: `derived_pdoc_add_${d.id}`,
      propertyId,
      eventType: 'document_added',
      title: `Document Attached: ${d.title}`,
      description: `${d.document_type} added to property vault.`,
      eventDate: String(d.created_at || '').slice(0, 10),
      createdAt: d.created_at,
    });
  }

  return Array.from(eventsByKey.values()).sort((a, b) => {
    const dateCmp = String(b.eventDate || '').localeCompare(String(a.eventDate || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}
