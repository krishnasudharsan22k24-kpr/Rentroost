import { StyleSheet, Text, View } from 'react-native';
import { RADIUS, SPACING, getStatusBadgeTokens } from '../styles/theme';

const STATUS_MAP = {
  paid: { label: 'Paid', variant: 'success' },
  pending: { label: 'Pending', variant: 'warning' },
  unpaid: { label: 'Unpaid', variant: 'warning' },
  overdue: { label: 'Overdue', variant: 'error' },
  partial: { label: 'Partial', variant: 'warning' },
  'partially paid': { label: 'Partially Paid', variant: 'warning' },
  partially_paid: { label: 'Partially Paid', variant: 'warning' },
  occupied: { label: 'Occupied', variant: 'emerald' },
  vacant: { label: 'Vacant', variant: 'warning' },
  reserved: { label: 'Reserved', variant: 'primary' },
  'under maintenance': { label: 'Under Maintenance', variant: 'warning' },
  under_maintenance: { label: 'Under Maintenance', variant: 'warning' },
  maintenance: { label: 'Under Maintenance', variant: 'warning' },
  unavailable: { label: 'Unavailable', variant: 'neutral' },
  completed: { label: 'Completed', variant: 'success' },
  'in progress': { label: 'In Progress', variant: 'primary' },
  in_progress: { label: 'In Progress', variant: 'primary' },
  active: { label: 'Active', variant: 'emerald' },
  inactive: { label: 'Inactive', variant: 'neutral' },
  'notice period': { label: 'Notice Period', variant: 'warning' },
  notice_period: { label: 'Notice Period', variant: 'warning' },
  vacated: { label: 'Vacated', variant: 'neutral' },
  expired: { label: 'Expired', variant: 'error' },
  'expiring soon': { label: 'Expiring Soon', variant: 'warning' },
  expiring_soon: { label: 'Expiring Soon', variant: 'warning' },
  'lease expiry': { label: 'Lease Expiry', variant: 'warning' },
  lease_expiry: { label: 'Lease Expiry', variant: 'warning' },
  terminated: { label: 'Terminated', variant: 'neutral' },
  cancelled: { label: 'Cancelled', variant: 'neutral' },
  low: { label: 'LOW', variant: 'neutral' },
  medium: { label: 'MEDIUM', variant: 'primary' },
  high: { label: 'HIGH', variant: 'warning' },
  urgent: { label: 'URGENT', variant: 'error' },
  upcoming: { label: 'Upcoming', variant: 'primary' },
  'due date': { label: 'Due Date', variant: 'warning' },
  due_date: { label: 'Due Date', variant: 'warning' },
  'partial payment': { label: 'Partial Payment', variant: 'emerald' },
  partial_payment: { label: 'Partial Payment', variant: 'emerald' },
  scheduled: { label: 'Scheduled', variant: 'primary' },
  sent: { label: 'Sent', variant: 'success' },
  in_app_only: { label: 'In-App Alert', variant: 'neutral' },
};

/**
 * Semantic status pill supporting payment, occupancy, agreement, and maintenance states.
 */
export default function StatusBadge({
  status = 'Active',
  label,
  showDot = true,
  size = 'md',
  style,
}) {
  const normalizedKey = String(status || '').trim().toLowerCase();
  const matched = STATUS_MAP[normalizedKey] || {
    label: status || 'Unknown',
    variant: 'neutral',
  };

  const displayLabel = label || matched.label;
  const tokens = getStatusBadgeTokens(matched.variant);
  const isSmall = size === 'sm';

  return (
    <View
      style={[
        tokens.container,
        isSmall ? styles.smallContainer : null,
        style,
      ]}
      accessibilityRole="text"
      accessibilityLabel={`Status: ${displayLabel}`}
    >
      {showDot ? (
        <View
          style={[
            styles.dot,
            { backgroundColor: tokens.text.color },
          ]}
        />
      ) : null}
      <Text style={[tokens.text, isSmall ? styles.smallText : null]}>
        {displayLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.pill,
    marginRight: SPACING.XS + 2,
  },
  smallContainer: {
    paddingHorizontal: SPACING.SM,
    paddingVertical: 2,
  },
  smallText: {
    fontSize: 9,
    lineHeight: 12,
  },
});
