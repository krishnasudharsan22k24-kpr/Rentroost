import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ConfirmationDialog,
  CustomButton,
  Header,
  SectionHeader,
  StatusBadge,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import { formatINR } from '../utils/formatters';

const DEFAULT_PREVIEW_PROPERTY = {
  id: 'ui-preview-property',
  name: 'Property UI Preview',
  propertyType: 'Apartment',
  address: 'Address not loaded (SQLite pending)',
  city: '—',
  state: '—',
  pinCode: '—',
  floors: 0,
  totalFlats: 0,
  occupiedFlats: 0,
  vacantFlats: 0,
  monthlyRentalValue: 0,
  description:
    'Connect SQLite in Modules 10–11 to load saved property records, units, and monthly rental summaries.',
};

/**
 * Property overview screen showing address, unit counts, INR rental summary,
 * and actions for Edit Property, Manage Flats, and Delete confirmation.
 */
export default function PropertyDetailsScreen({ navigation, route, property: propItem }) {
  const incomingProperty = propItem || route?.params?.property;
  const isPrototypePreview =
    Boolean(route?.params?.isPrototypePreview) || !incomingProperty;

  const property = {
    ...DEFAULT_PREVIEW_PROPERTY,
    ...(incomingProperty || {}),
  };

  const totalFlats = Math.max(0, Number(property.totalFlats) || 0);
  const occupiedFlats = Math.min(totalFlats, Math.max(0, Number(property.occupiedFlats) || 0));
  const vacantFlats =
    property.vacantFlats !== undefined
      ? Math.max(0, Number(property.vacantFlats) || 0)
      : Math.max(0, totalFlats - occupiedFlats);
  const occupancyPercent =
    totalFlats > 0 ? Math.round((occupiedFlats / totalFlats) * 100) : 0;

  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [deleteNotice, setDeleteNotice] = useState('');

  const fullAddress = [
    property.address,
    property.city,
    property.state,
    property.pinCode && property.pinCode !== '—' ? `PIN ${property.pinCode}` : '',
  ]
    .filter((part) => part && part !== '—')
    .join(', ');

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleConfirmDelete = () => {
    setDeleteDialogVisible(false);
    setDeleteNotice(
      `Delete confirmation verified for "${property.name}" (UI Prototype). Database deletion will be implemented in Modules 10–11.`
    );
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Property Details"
        subtitle={property.propertyType || 'Property Overview'}
        showBack
        onBackPress={handleBack}
        rightAction={
          isPrototypePreview ? (
            <StatusBadge status="In Progress" label="UI Preview" size="sm" />
          ) : null
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {deleteNotice ? (
          <View style={styles.noticeBanner}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={COLORS.primaryNavy}
              style={styles.noticeIcon}
            />
            <Text style={styles.noticeText}>{deleteNotice}</Text>
          </View>
        ) : null}

        {/* Hero Summary */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroIconBox}>
              <Ionicons name="business-outline" size={24} color={COLORS.white} />
            </View>
            <StatusBadge
              status={
                totalFlats === 0
                  ? 'Inactive'
                  : vacantFlats === 0
                  ? 'Occupied'
                  : 'Vacant'
              }
              size="sm"
            />
          </View>

          <Text style={styles.heroTitle}>{property.name}</Text>
          <Text style={styles.heroType}>{property.propertyType || 'Property'}</Text>

          <View style={styles.addressRow}>
            <Ionicons
              name="location-outline"
              size={15}
              color={COLORS.secondaryEmeraldSoft}
              style={styles.addressIcon}
            />
            <Text style={styles.addressText}>
              {fullAddress || property.address}
            </Text>
          </View>
        </View>

        {/* Unit & Floor Overview */}
        <SectionHeader title="Building & Flats Overview" subtitle={`${occupancyPercent}% occupied`} />
        <View style={styles.card}>
          <View style={styles.statsRow}>
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>Floors</Text>
              <Text style={styles.statValue}>{Number(property.floors) || 0}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>Total Flats</Text>
              <Text style={styles.statValue}>{totalFlats}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>Occupied</Text>
              <Text style={[styles.statValue, styles.occupiedValue]}>{occupiedFlats}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>Vacant</Text>
              <Text style={[styles.statValue, styles.vacantValue]}>{vacantFlats}</Text>
            </View>
          </View>

          <View style={styles.rentalBox}>
            <View>
              <Text style={styles.rentalLabel}>Monthly Rental Overview</Text>
              <Text style={styles.rentalSubtext}>Expected monthly portfolio rent</Text>
            </View>
            <Text style={styles.rentalAmount}>
              {formatINR(property.monthlyRentalValue)}
            </Text>
          </View>

          {property.description ? (
            <View style={styles.descriptionBlock}>
              <Text style={styles.descriptionLabel}>Description</Text>
              <Text style={styles.descriptionText}>{property.description}</Text>
            </View>
          ) : null}
        </View>

        {/* Property Actions */}
        <SectionHeader title="Property Actions" />
        <View style={styles.card}>
          <CustomButton
            title="Edit Property"
            variant="primary"
            leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.EDIT_PROPERTY, { property })
            }
            fullWidth
            style={styles.buttonGap}
          />

          <CustomButton
            title="Manage Flats"
            variant="secondary"
            leftIcon={<Ionicons name="layers-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.FLAT_MANAGEMENT, {
                property,
                flats: route?.params?.flats || [],
              })
            }
            fullWidth
            style={styles.buttonGap}
          />

          <CustomButton
            title="Delete Property"
            variant="danger"
            leftIcon={<Ionicons name="trash-outline" size={18} color={COLORS.white} />}
            onPress={() => setDeleteDialogVisible(true)}
            fullWidth
          />
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={deleteDialogVisible}
        title="Delete Property?"
        description={`Are you sure you want to delete "${property.name}"? Database deletion is not active yet in this UI milestone.`}
        cancelText="Cancel"
        confirmText="Delete Property"
        confirmVariant="danger"
        onCancel={() => setDeleteDialogVisible(false)}
        onConfirm={handleConfirmDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  noticeIcon: {
    marginRight: SPACING.SM,
  },
  noticeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
  heroCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XXL,
    ...SHADOWS.propertyCard,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  heroIconBox: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.primaryNavyLight,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    ...TYPOGRAPHY.mainHeading,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.white,
    marginBottom: 2,
  },
  heroType: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
    marginBottom: SPACING.MD,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  addressIcon: {
    marginRight: SPACING.XS + 2,
    marginTop: 2,
  },
  addressText: {
    ...TYPOGRAPHY.body,
    color: '#E2E8F0',
    flex: 1,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.divider,
    paddingVertical: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.border,
  },
  statLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  statValue: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 18,
    color: COLORS.primaryNavy,
  },
  occupiedValue: {
    color: COLORS.success,
  },
  vacantValue: {
    color: COLORS.warning,
  },
  rentalBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.secondaryEmeraldSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.LG,
    gap: SPACING.MD,
  },
  rentalLabel: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  rentalSubtext: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  rentalAmount: {
    ...TYPOGRAPHY.financialAmount,
    color: COLORS.primaryNavy,
  },
  descriptionBlock: {
    marginTop: SPACING.LG,
    paddingTop: SPACING.MD,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  descriptionLabel: {
    ...TYPOGRAPHY.label,
    color: COLORS.secondaryText,
    marginBottom: SPACING.XS,
  },
  descriptionText: {
    ...TYPOGRAPHY.bodySecondary,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
});
