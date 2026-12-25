import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ConfirmationDialog,
  CustomButton,
  EmptyState,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  deleteProperty,
  getFlatStatistics,
  getPropertyById,
  getPropertyMaintenanceSummary,
} from '../database';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';

/**
 * SQLite-backed property overview screen displaying address, floors, flat counts,
 * live flat statistics, INR rental totals, and Edit/Manage Flats/Delete actions.
 */
export default function PropertyDetailsScreen({ navigation, route, property: propItem }) {
  const incomingProperty = propItem || route?.params?.property || null;
  const propertyId = route?.params?.propertyId || incomingProperty?.id || '';

  const [property, setProperty] = useState(incomingProperty);
  const [flatStats, setFlatStats] = useState(null);
  const [maintenanceSummary, setMaintenanceSummary] = useState(null);
  const [loading, setLoading] = useState(Boolean(propertyId));
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const hasLoadedRef = useRef(false);

  const loadPropertyDetails = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!propertyId) {
        setLoading(false);
        if (!incomingProperty) {
          setLoadError('No property selected.');
        }
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setLoadError('');

      try {
        const [savedProperty, stats, maintSummary] = await Promise.all([
          getPropertyById(propertyId),
          getFlatStatistics(propertyId),
          getPropertyMaintenanceSummary(propertyId),
        ]);

        if (!savedProperty) {
          setProperty(null);
          setFlatStats(null);
          setMaintenanceSummary(null);
          setLoadError('Property record was not found in SQLite storage.');
          return;
        }

        hasLoadedRef.current = true;
        setProperty(savedProperty);
        setFlatStats(stats);
        setMaintenanceSummary(maintSummary);
      } catch (error) {
        setLoadError(
          error?.message || 'Unable to load property details from database.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [propertyId, incomingProperty]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadPropertyDetails();
  }, [propertyId]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadPropertyDetails();
    });
    return unsubscribe;
  }, [navigation, loadPropertyDetails]);

  const handleBack = () => {
    if (deleting) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleConfirmDelete = async () => {
    if (!property?.id || deleting) return;
    setDeleting(true);
    setDeleteError('');

    try {
      await deleteProperty(property.id);
      setDeleteDialogVisible(false);

      const successMessage = `Property "${property.name}" deleted successfully.`;
      if (navigation && typeof navigation.navigate === 'function') {
        navigation.navigate(STACK_ROUTES.MAIN_TABS, {
          screen: TAB_ROUTES.PROPERTIES,
          params: { successMessage },
        });
      } else {
        navigation?.goBack?.();
      }
    } catch (error) {
      setDeleteDialogVisible(false);
      setDeleteError(
        error?.message || 'Unable to delete this property safely.'
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Property Details"
          subtitle="Loading Property"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading property details..." />
      </View>
    );
  }

  if (loadError || !property) {
    return (
      <View style={styles.screen}>
        <Header
          title="Property Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="business-outline"
            title="Property Not Found"
            description={loadError || 'This property could not be loaded.'}
            actionLabel="Back to Properties"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const totalFlats = Math.max(0, Number(property.totalFlats) || 0);
  const addedFlats =
    flatStats?.totalFlats ?? Math.max(0, Number(property.addedFlatsCount) || 0);
  const occupiedFlats =
    flatStats?.occupiedFlats ?? Math.max(0, Number(property.occupiedFlats) || 0);
  const vacantFlats =
    property.vacantFlats !== undefined
      ? Math.max(0, Number(property.vacantFlats) || 0)
      : Math.max(0, Math.max(totalFlats, addedFlats) - occupiedFlats);
  const monthlyRentalValue =
    flatStats?.expectedMonthlyRent ?? Number(property.monthlyRentalValue || 0);
  const effectiveDenominator = Math.max(totalFlats, addedFlats);
  const occupancyPercent =
    effectiveDenominator > 0
      ? Math.round((occupiedFlats / effectiveDenominator) * 100)
      : 0;

  const fullAddress = [
    property.address,
    property.city,
    property.state,
    property.pinCode ? `PIN ${property.pinCode}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View style={styles.screen}>
      <Header
        title="Property Details"
        subtitle={property.propertyType || 'Property Overview'}
        showBack
        onBackPress={handleBack}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadPropertyDetails({ isRefresh: true })}
            colors={[COLORS.primaryNavy]}
            tintColor={COLORS.primaryNavy}
          />
        }
      >
        {feedbackMessage ? (
          <View style={styles.successBanner} accessibilityRole="text">
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={styles.noticeIcon}
            />
            <Text style={styles.successText}>{feedbackMessage}</Text>
            <TouchableOpacity
              onPress={() => setFeedbackMessage('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss update notice"
            >
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {deleteError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color={COLORS.error}
              style={styles.noticeIcon}
            />
            <Text style={styles.errorText}>{deleteError}</Text>
            <TouchableOpacity
              onPress={() => setDeleteError('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss delete restriction message"
            >
              <Text style={styles.errorDismiss}>Close</Text>
            </TouchableOpacity>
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
                effectiveDenominator === 0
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

        {/* Building & Flats Overview */}
        <SectionHeader
          title="Building & Flats Overview"
          subtitle={`${addedFlats} of ${totalFlats} configured flats added • ${occupancyPercent}% occupied`}
        />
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

          <View style={styles.addressMetaGrid}>
            <View style={styles.metaColumn}>
              <Text style={styles.metaLabel}>City / State</Text>
              <Text style={styles.metaValue}>
                {[property.city, property.state].filter(Boolean).join(', ') || '—'}
              </Text>
            </View>
            <View style={styles.metaColumn}>
              <Text style={styles.metaLabel}>PIN Code</Text>
              <Text style={styles.metaValue}>{property.pinCode || '—'}</Text>
            </View>
          </View>

          <View style={styles.rentalBox}>
            <View style={styles.rentalTextWrap}>
              <Text style={styles.rentalLabel}>Monthly Rental Overview</Text>
              <Text style={styles.rentalSubtext}>
                Combined expected rent across {addedFlats} registered{' '}
                {addedFlats === 1 ? 'flat' : 'flats'}
              </Text>
            </View>
            <Text style={styles.rentalAmount}>
              {formatINR(monthlyRentalValue)}
            </Text>
          </View>

          {property.description ? (
            <View style={styles.descriptionBlock}>
              <Text style={styles.descriptionLabel}>Description</Text>
              <Text style={styles.descriptionText}>{property.description}</Text>
            </View>
          ) : null}
        </View>

        {/* Maintenance & Repair Expenses */}
        <SectionHeader
          title="Maintenance & Repairs"
          subtitle={`${maintenanceSummary?.totalRequests || 0} logged`}
          actionLabel="Full History"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.MAINTENANCE_HISTORY, {
              propertyId: property.id,
            })
          }
        />
        <View style={styles.card}>
          <View style={styles.statsRow}>
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>Total</Text>
              <Text style={styles.statValue}>
                {maintenanceSummary?.totalRequests || 0}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>Pending</Text>
              <Text style={[styles.statValue, styles.vacantValue]}>
                {maintenanceSummary?.pendingCount || 0}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>Done</Text>
              <Text style={[styles.statValue, styles.occupiedValue]}>
                {maintenanceSummary?.completedCount || 0}
              </Text>
            </View>
          </View>

          <View style={styles.maintExpenseRow}>
            <Text style={styles.metaLabel}>Actual Maintenance Expenses</Text>
            <Text style={styles.maintExpenseAmount}>
              {formatINR(maintenanceSummary?.totalActualExpenses || 0)}
            </Text>
          </View>

          {(maintenanceSummary?.requests || []).slice(0, 3).map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.maintItemRow}
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.MAINTENANCE_DETAILS, {
                  maintenanceId: item.id,
                  maintenance: item,
                })
              }
              activeOpacity={0.8}
            >
              <View style={styles.rentalTextWrap}>
                <Text style={styles.maintItemTitle}>{item.title}</Text>
                <Text style={styles.maintItemMeta}>
                  {item.flatNumber ? `Flat ${item.flatNumber} • ` : ''}
                  {item.category} • {formatShortDate(item.requestDate)}
                </Text>
              </View>
              <StatusBadge
                status={item.status || 'PENDING'}
                label={item.statusLabel}
                size="sm"
              />
            </TouchableOpacity>
          ))}

          <CustomButton
            title="Log Maintenance Request"
            variant="outlined"
            size="sm"
            leftIcon={
              <Ionicons name="construct-outline" size={16} color={COLORS.primaryNavy} />
            }
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.ADD_MAINTENANCE, {
                propertyId: property.id,
              })
            }
            style={styles.maintBtnGap}
          />
        </View>

        {/* Property Actions */}
        <SectionHeader title="Property Actions" />
        <View style={styles.card}>
          <CustomButton
            title="Edit Property"
            variant="primary"
            leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.EDIT_PROPERTY, {
                propertyId: property.id,
                property,
              })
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
                propertyId: property.id,
                property,
              })
            }
            fullWidth
            style={styles.buttonGap}
          />

          <CustomButton
            title="Delete Property"
            variant="danger"
            leftIcon={<Ionicons name="trash-outline" size={18} color={COLORS.white} />}
            onPress={() => {
              setDeleteError('');
              setDeleteDialogVisible(true);
            }}
            fullWidth
          />
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={deleteDialogVisible}
        title="Delete Property?"
        description={`Are you sure you want to delete "${property.name}"? Properties with occupied flats, rental agreements, payments, maintenance, or expenses are protected and cannot be deleted. Unassigned vacant flats under this property will also be removed.`}
        cancelText="Cancel"
        confirmText="Delete Property"
        confirmVariant="danger"
        loading={deleting}
        onCancel={() => !deleting && setDeleteDialogVisible(false)}
        onConfirm={handleConfirmDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  centerWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.success,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.error,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  noticeIcon: {
    marginRight: SPACING.SM,
  },
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  dismissText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '700',
    marginLeft: SPACING.SM,
  },
  errorDismiss: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '700',
    marginLeft: SPACING.SM,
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
    marginBottom: SPACING.MD,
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
  addressMetaGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
    paddingVertical: SPACING.SM,
    marginBottom: SPACING.MD,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  metaColumn: {
    flex: 1,
  },
  metaLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  metaValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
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
  rentalTextWrap: {
    flex: 1,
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
  maintExpenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  maintExpenseAmount: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.error,
  },
  maintItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.SM,
    marginTop: SPACING.SM,
    gap: SPACING.SM,
  },
  maintItemTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  maintItemMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  maintBtnGap: {
    marginTop: SPACING.MD,
  },
});
