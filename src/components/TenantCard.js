import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import StatusBadge from './StatusBadge';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

/**
 * Extracts 1-2 uppercase initials from a tenant's full name.
 */
export function getInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'TR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Reusable tenant profile card displaying initials avatar, contact info,
 * assigned property/flat, monthly INR rent, and Active/Inactive status.
 */
export default function TenantCard({ tenant = {}, onPress, style }) {
  const {
    fullName = 'Unnamed Tenant',
    mobile = '',
    email = '',
    propertyName = '',
    flatNumber = '',
    lastPropertyName = '',
    lastFlatNumber = '',
    monthlyRent = 0,
    status = 'Active',
  } = tenant;

  const initials = getInitials(fullName);
  const hasCurrentUnit = Boolean(propertyName && flatNumber && flatNumber !== '—');
  const unitSummary = hasCurrentUnit
    ? `${propertyName} • Flat ${flatNumber}`
    : lastPropertyName && lastFlatNumber
    ? `Former: ${lastPropertyName} • Flat ${lastFlatNumber}`
    : propertyName || 'No flat currently assigned';

  return (
    <TouchableOpacity
      style={[styles.card, style]}
      onPress={onPress}
      disabled={typeof onPress !== 'function'}
      activeOpacity={0.86}
      accessibilityRole={typeof onPress === 'function' ? 'button' : 'none'}
      accessibilityLabel={`${fullName}, ${unitSummary}`}
    >
      <View style={styles.topRow}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>

        <View style={styles.identityBlock}>
          <Text style={styles.tenantName} numberOfLines={1}>
            {fullName}
          </Text>
          <View style={styles.inlineMeta}>
            <Ionicons
              name="call-outline"
              size={13}
              color={COLORS.secondaryText}
              style={styles.metaIcon}
            />
            <Text style={styles.metaText} numberOfLines={1}>
              {mobile || 'No mobile number'}
            </Text>
          </View>
          {email ? (
            <View style={styles.inlineMeta}>
              <Ionicons
                name="mail-outline"
                size={13}
                color={COLORS.secondaryText}
                style={styles.metaIcon}
              />
              <Text style={styles.metaText} numberOfLines={1}>
                {email}
              </Text>
            </View>
          ) : null}
        </View>

        <StatusBadge status={status} size="sm" />
      </View>

      <View style={styles.rentalStrip}>
        <View style={styles.rentalLeft}>
          <View style={styles.inlineMeta}>
            <Ionicons
              name="business-outline"
              size={14}
              color={COLORS.primaryNavy}
              style={styles.metaIcon}
            />
            <Text style={styles.propertyText} numberOfLines={1}>
              {unitSummary}
            </Text>
          </View>
        </View>

        <View style={styles.rentalRight}>
          <Text style={styles.rentLabel}>Monthly Rent</Text>
          <Text style={styles.rentAmount}>{formatINR(monthlyRent)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    ...COMPONENT_STYLES.propertyCard,
    ...SHADOWS.propertyCard,
    marginBottom: SPACING.MD,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavySoft,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  identityBlock: {
    flex: 1,
  },
  tenantName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
    marginBottom: 2,
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  metaIcon: {
    marginRight: 5,
  },
  metaText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
  },
  rentalStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.divider,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  rentalLeft: {
    flex: 1,
  },
  propertyText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  rentalRight: {
    alignItems: 'flex-end',
  },
  rentLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
  },
  rentAmount: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
});
