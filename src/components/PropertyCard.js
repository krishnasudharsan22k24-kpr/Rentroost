import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CustomButton from './CustomButton';
import StatusBadge from './StatusBadge';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

/**
 * Reusable property summary card displaying unit occupancy, INR rental total,
 * occupancy progress indicator, optional cover thumbnail, and View Details navigation action.
 */
export default function PropertyCard({ property = {}, onPressDetails, style }) {
  const {
    name = 'Unnamed Property',
    address = '',
    city = '',
    propertyType = '',
    imageUri = '',
    totalFlats = 0,
    effectiveTotalFlats,
    occupiedFlats = 0,
    reservedFlats = 0,
    vacantFlats,
    monthlyRentalValue = 0,
  } = property;

  const safeTotal = Math.max(0, Number(effectiveTotalFlats ?? totalFlats) || 0);
  const safeOccupied = Math.min(safeTotal, Math.max(0, Number(occupiedFlats) || 0));
  const safeReserved = Math.max(0, Number(reservedFlats) || 0);
  const safeVacant =
    vacantFlats !== undefined
      ? Math.max(0, Number(vacantFlats) || 0)
      : Math.max(0, safeTotal - safeOccupied - safeReserved);

  const occupancyPercent =
    property.occupancyPercentage !== undefined
      ? Math.max(0, Number(property.occupancyPercentage) || 0)
      : safeTotal > 0
      ? Math.round((safeOccupied / safeTotal) * 100)
      : 0;

  const occupancyStatus =
    safeTotal === 0
      ? 'Unavailable'
      : safeVacant === 0 && safeReserved === 0
      ? 'Occupied'
      : safeReserved > 0 && safeVacant === 0 && safeOccupied === 0
      ? 'Reserved'
      : 'Vacant';

  const fullLocation = [address, city].filter(Boolean).join(', ') || 'Address not specified';

  return (
    <TouchableOpacity
      style={[styles.card, style]}
      onPress={onPressDetails}
      disabled={typeof onPressDetails !== 'function'}
      activeOpacity={0.88}
      accessibilityRole={typeof onPressDetails === 'function' ? 'button' : 'none'}
      accessibilityLabel={`${name}, ${fullLocation}`}
    >
      <View style={styles.headerRow}>
        {imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.thumbnail}
            resizeMode="cover"
            accessibilityLabel={`${name} photo`}
          />
        ) : (
          <View style={styles.iconBox}>
            <Ionicons name="business-outline" size={22} color={COLORS.primaryNavy} />
          </View>
        )}

        <View style={styles.titleBlock}>
          <Text style={styles.propertyName} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.addressRow}>
            <Ionicons
              name="location-outline"
              size={13}
              color={COLORS.secondaryText}
              style={styles.locationIcon}
            />
            <Text style={styles.addressText} numberOfLines={1}>
              {fullLocation}
            </Text>
          </View>
        </View>

        <StatusBadge status={occupancyStatus} size="sm" />
      </View>

      <View style={styles.typeStrip}>
        {propertyType ? (
          <Text style={styles.propertyTypeText}>{propertyType}</Text>
        ) : null}
        {safeReserved > 0 ? (
          <Text style={styles.reservedChip}>{safeReserved} Reserved</Text>
        ) : null}
      </View>

      <View style={styles.metricsStrip}>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>Total</Text>
          <Text style={styles.metricValue}>{safeTotal}</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>Occupied</Text>
          <Text style={[styles.metricValue, styles.occupiedValue]}>{safeOccupied}</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>Vacant</Text>
          <Text style={[styles.metricValue, styles.vacantValue]}>{safeVacant}</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>Monthly Rent</Text>
          <Text style={[styles.metricValue, styles.rentValue]} numberOfLines={1}>
            {formatINR(monthlyRentalValue)}
          </Text>
        </View>
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressLabelRow}>
          <Text style={styles.progressLabel}>Occupancy Progress</Text>
          <Text style={styles.progressPercent}>{occupancyPercent}%</Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${occupancyPercent}%` },
            ]}
          />
        </View>
      </View>

      {typeof onPressDetails === 'function' ? (
        <CustomButton
          title="View Details"
          variant="outlined"
          onPress={onPressDetails}
          fullWidth
          style={styles.detailsButton}
        />
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    ...COMPONENT_STYLES.propertyCard,
    ...SHADOWS.propertyCard,
    marginBottom: SPACING.LG,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnail: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
  },
  typeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  reservedChip: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primaryNavy,
    backgroundColor: COLORS.primaryNavySoft,
    paddingHorizontal: SPACING.SM,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  titleBlock: {
    flex: 1,
  },
  propertyName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
    marginBottom: 2,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationIcon: {
    marginRight: 3,
  },
  addressText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
  },
  propertyTypeText: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: SPACING.MD,
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.divider,
    paddingVertical: SPACING.MD,
    paddingHorizontal: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: COLORS.border,
  },
  metricLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  metricValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
    color: COLORS.primaryText,
  },
  occupiedValue: {
    color: COLORS.success,
  },
  vacantValue: {
    color: COLORS.warning,
  },
  rentValue: {
    color: COLORS.primaryNavy,
  },
  progressSection: {
    marginBottom: SPACING.MD,
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.XS + 2,
  },
  progressLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  progressPercent: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  progressTrack: {
    height: 7,
    backgroundColor: COLORS.divider,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.secondaryEmerald,
    borderRadius: RADIUS.pill,
  },
  detailsButton: {
    minHeight: 42,
  },
});
