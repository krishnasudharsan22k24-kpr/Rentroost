import { executeQuery, generateId, runStatement } from '../databaseOperations';
import { TABLE_NAMES } from '../schema';
import { formatINR } from '../../utils/formatters';

function normalizeISODatePart(val = '') {
  const s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

/**
 * Inserts an idempotent tenant activity event (uses UNIQUE dedupe_key ON CONFLICT DO NOTHING
 * so retried operations never create duplicate timeline entries).
 */
export async function recordTenantActivity(
  {
    tenantId,
    eventType = 'info',
    title,
    description = '',
    eventDate,
    dedupeKey = null,
    metadata = null,
  } = {},
  dbOverride = null
) {
  const tId = String(tenantId || '').trim();
  const cleanTitle = String(title || '').trim();
  if (!tId || !cleanTitle) return null;

  const id = generateId('tact');
  const nowIso = new Date().toISOString();
  const normalizedDate = normalizeISODatePart(eventDate || nowIso);
  const metadataJson = metadata ? JSON.stringify(metadata) : null;

  await runStatement(
    `INSERT INTO ${TABLE_NAMES.TENANT_ACTIVITY_LOGS} (
       id, tenant_id, event_type, title, description, event_date, dedupe_key, metadata_json, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(dedupe_key) DO NOTHING;`,
    [
      id,
      tId,
      String(eventType || 'info').trim(),
      cleanTitle,
      String(description || '').trim() || null,
      normalizedDate,
      dedupeKey ? String(dedupeKey).trim() : null,
      metadataJson,
      nowIso,
    ],
    dbOverride
  );

  return { id, tenantId: tId, eventType, title: cleanTitle, eventDate: normalizedDate };
}

/**
 * Builds a unified chronological activity timeline for a tenant by combining idempotent
 * lifecycle logs with existing agreement, assignment, payment, deposit, and maintenance records.
 */
export async function getTenantActivityTimeline(tenantId) {
  const tId = String(tenantId || '').trim();
  if (!tId) return [];

  const [
    activityLogs,
    assignmentRows,
    agreementRows,
    paymentTxRows,
    depositTxRows,
    maintenanceRows,
  ] = await Promise.all([
    executeQuery(
      `SELECT * FROM ${TABLE_NAMES.TENANT_ACTIVITY_LOGS}
       WHERE tenant_id = ?
       ORDER BY date(event_date) DESC, datetime(created_at) DESC;`,
      [tId]
    ),
    executeQuery(
      `SELECT ta.*, p.property_name, f.flat_number
       FROM ${TABLE_NAMES.TENANT_ASSIGNMENTS} ta
       INNER JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = ta.property_id
       INNER JOIN ${TABLE_NAMES.FLATS} f ON f.id = ta.flat_id
       WHERE ta.tenant_id = ?
       ORDER BY date(ta.joining_date) DESC;`,
      [tId]
    ),
    executeQuery(
      `SELECT a.*, p.property_name, f.flat_number
       FROM ${TABLE_NAMES.AGREEMENTS} a
       LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = a.property_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = a.flat_id
       WHERE a.tenant_id = ?
       ORDER BY datetime(a.created_at) DESC;`,
      [tId]
    ),
    executeQuery(
      `SELECT pt.*, pay.rent_due, pay.billing_month, pay.paid_amount, pay.status AS rent_status
       FROM ${TABLE_NAMES.PAYMENT_TRANSACTIONS} pt
       INNER JOIN ${TABLE_NAMES.PAYMENTS} pay ON pay.id = pt.payment_id
       WHERE COALESCE(pt.tenant_id, pay.tenant_id) = ?
       ORDER BY date(pt.payment_date) DESC, datetime(pt.created_at) DESC;`,
      [tId]
    ),
    executeQuery(
      `SELECT dt.*, d.original_amount, a.agreement_number
       FROM ${TABLE_NAMES.DEPOSIT_TRANSACTIONS} dt
       INNER JOIN ${TABLE_NAMES.DEPOSITS} d ON d.id = dt.deposit_id
       INNER JOIN ${TABLE_NAMES.AGREEMENTS} a ON a.id = d.agreement_id
       WHERE a.tenant_id = ?
       ORDER BY date(dt.transaction_date) DESC, datetime(dt.created_at) DESC;`,
      [tId]
    ),
    executeQuery(
      `SELECT m.*, p.property_name, f.flat_number
       FROM ${TABLE_NAMES.MAINTENANCE} m
       LEFT JOIN ${TABLE_NAMES.PROPERTIES} p ON p.id = m.property_id
       LEFT JOIN ${TABLE_NAMES.FLATS} f ON f.id = m.flat_id
       WHERE m.tenant_id = ?
       ORDER BY date(m.request_date) DESC, datetime(m.created_at) DESC;`,
      [tId]
    ),
  ]);

  const events = [];

  for (const log of activityLogs) {
    let tone = 'primary';
    let icon = 'time-outline';
    if (log.event_type === 'tenant_added') {
      tone = 'emerald';
      icon = 'person-add-outline';
    } else if (log.event_type === 'notice_started') {
      tone = 'warning';
      icon = 'alert-circle-outline';
    } else if (log.event_type === 'tenant_vacated') {
      tone = 'error';
      icon = 'log-out-outline';
    } else if (log.event_type === 'tenant_updated') {
      tone = 'primary';
      icon = 'create-outline';
    } else if (
      log.event_type === 'document_added' ||
      log.event_type === 'document_removed'
    ) {
      tone = 'primary';
      icon = 'document-attach-outline';
    }

    events.push({
      id: `log_${log.id}`,
      eventType: log.event_type,
      title: log.title,
      description: log.description || '',
      eventDate: normalizeISODatePart(log.event_date),
      sortTime: log.created_at || log.event_date,
      icon,
      tone,
      source: 'activity_log',
    });
  }

  for (const asgn of assignmentRows) {
    events.push({
      id: `asgn_start_${asgn.id}`,
      eventType: 'flat_assigned',
      title: `Assigned to ${asgn.property_name} • Flat ${asgn.flat_number}`,
      description: `Monthly rent ${formatINR(asgn.monthly_rent)} • Deposit ${formatINR(asgn.security_deposit)}`,
      eventDate: normalizeISODatePart(asgn.joining_date),
      sortTime: asgn.created_at || asgn.joining_date,
      icon: 'home-outline',
      tone: 'emerald',
      source: 'tenant_assignments',
    });

    if (asgn.end_date) {
      events.push({
        id: `asgn_end_${asgn.id}`,
        eventType: 'tenancy_ended',
        title: `Tenancy Ended at ${asgn.property_name} • Flat ${asgn.flat_number}`,
        description: `Unit occupancy closed on ${normalizeISODatePart(asgn.end_date)}`,
        eventDate: normalizeISODatePart(asgn.end_date),
        sortTime: asgn.updated_at || asgn.end_date,
        icon: 'checkmark-done-outline',
        tone: 'neutral',
        source: 'tenant_assignments',
      });
    }
  }

  for (const ag of agreementRows) {
    events.push({
      id: `agr_created_${ag.id}`,
      eventType: 'agreement_created',
      title: `Agreement Created${ag.agreement_number ? ` (${ag.agreement_number})` : ''}`,
      description: `${ag.property_name || 'Property'} • Flat ${ag.flat_number || '-'} • Term ${normalizeISODatePart(ag.start_date)} to ${normalizeISODatePart(ag.end_date)}`,
      eventDate: normalizeISODatePart(ag.start_date || ag.created_at),
      sortTime: ag.created_at || ag.start_date,
      icon: 'document-text-outline',
      tone: 'primary',
      source: 'agreements',
    });
  }

  for (const tx of paymentTxRows) {
    const amount = Number(tx.amount) || 0;
    const rentDue = Number(tx.rent_due) || 0;
    const isPartial = rentDue > 0 && amount < rentDue;
    events.push({
      id: `pay_tx_${tx.id}`,
      eventType: isPartial ? 'partial_payment' : 'rent_payment',
      title: isPartial ? 'Partial Payment Received' : 'Rent Payment Received',
      description: `${formatINR(amount)} via ${tx.payment_method || 'Payment'} (${tx.billing_month || ''})${tx.receipt_number ? ` • ${tx.receipt_number}` : ''}`,
      eventDate: normalizeISODatePart(tx.payment_date || tx.created_at),
      sortTime: tx.created_at || tx.payment_date,
      icon: 'wallet-outline',
      tone: isPartial ? 'warning' : 'success',
      source: 'payment_transactions',
    });
  }

  for (const dt of depositTxRows) {
    const isRefund = String(dt.transaction_type || '').toLowerCase() === 'refund';
    events.push({
      id: `dep_tx_${dt.id}`,
      eventType: isRefund ? 'deposit_refund' : 'deposit_received',
      title: isRefund ? 'Security Deposit Refunded' : 'Security Deposit Recorded',
      description: `${formatINR(dt.amount)} (${dt.agreement_number || 'Agreement'})`,
      eventDate: normalizeISODatePart(dt.transaction_date || dt.created_at),
      sortTime: dt.created_at || dt.transaction_date,
      icon: 'shield-checkmark-outline',
      tone: isRefund ? 'warning' : 'emerald',
      source: 'deposit_transactions',
    });
  }

  for (const m of maintenanceRows) {
    events.push({
      id: `maint_${m.id}`,
      eventType: 'maintenance_created',
      title: `Maintenance Request: ${m.title}`,
      description: `${m.category || 'Maintenance'} • Priority ${m.priority || 'MEDIUM'} • Status ${m.status || 'PENDING'}`,
      eventDate: normalizeISODatePart(m.request_date || m.created_at),
      sortTime: m.created_at || m.request_date,
      icon: 'construct-outline',
      tone: m.priority === 'URGENT' ? 'error' : 'warning',
      source: 'maintenance',
    });
  }

  return events.sort((a, b) => {
    const dateCmp = String(b.eventDate || '').localeCompare(String(a.eventDate || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b.sortTime || '').localeCompare(String(a.sortTime || ''));
  });
}
