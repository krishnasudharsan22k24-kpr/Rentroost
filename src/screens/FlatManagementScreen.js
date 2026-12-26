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
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  deleteFlat,
  getFlatStatistics,
  getPropertyById,
  getPropertyMaintenanceSummary,
  groupFlatsByBlockAndFloor,
  searchFlats,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

const FILTER_OPTIONS = [
  'All',
  'Occupied',
  'Vacant',
  'Reserved',
  'Under Maintenance',
  'Unavailable',
];

/**
 * SQLite-backed flat management screen for a selected property.
 * Supports search, occupancy filtering, capacity overview, Add, Edit, and safe Delete.
 */
export default function FlatManagementScreen({
  navigation,
  route,
  property: propItem,
  flats: propFlats,
}) {
  const isControlledFlats = Array.isArray(propFlats);
  const initialProperty = propItem || route?.params?.property || null;
  const propertyId = route?.params?.propertyId || initialProperty?.id || '';

  const [propertyRecord, setPropertyRecord] = useState(
    initialProperty || { id: propertyId, name: 'Selected Property', totalFlats: 0 }
  );
  const [flatsList, setFlatsList] = useState(isControlledFlats ? propFlats : []);
  const [flatMaintMap, setFlatMaintMap] = useState({});
  const [flatStats, setFlatStats] = useState({
    totalFlats: isControlledFlats ? propFlats.length : 0,
    occupiedFlats: 0,
    vacantFlats: 0,
    expectedMonthlyRent: 0,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [groupByFloor, setGroupByFloor] = useState(true);
  const [loading, setLoading] = useState(!isControlledFlats && Boolean(propertyId));
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const [flatPendingDelete, setFlatPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filtersRef = useRef({ searchQuery, activeFilter });
  filtersRef.current = { searchQuery, activeFilter };

  const loadFlats = useCallback(
    async (
      queryText = filtersRef.current.searchQuery,
      statusFilter = filtersRef.current.activeFilter,
      { isRefresh = false } = {}
    ) => {
      if (isControlledFlats) {
        const q = String(queryText || '').trim().toLowerCase();
        const filtered = propFlats.filter((flat) => {
          const st = String(flat.status || (flat.tenantName ? 'Occupied' : 'Vacant'));
          const matchesFilter =
            statusFilter === 'All' || st.toLowerCase() === statusFilter.toLowerCase();
          if (!matchesFilter) return false;
          if (!q) return true;
          return [
            flat.flatNumber,
            flat.floorNumber !== undefined ? `floor ${flat.floorNumber}` : '',
            flat.tenantName,
          ]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(q));
        });
        setFlatsList(filtered);
        setLoading(false);
        return;
      }

      if (!propertyId) {
        setLoading(false);
        setErrorMessage('Property ID is required to manage flats.');
        return;
      }

      const seq = ++requestSeqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const [propRow, matchedFlats, stats, maintSummary] = await Promise.all([
          getPropertyById(propertyId),
          searchFlats({
            query: queryText,
            propertyId,
            status: statusFilter,
          }),
          getFlatStatistics(propertyId),
          getPropertyMaintenanceSummary(propertyId).catch(() => null),
        ]);

        if (seq !== requestSeqRef.current) return;

        if (propRow) {
          setPropertyRecord(propRow);
        }
        setFlatsList(matchedFlats);
        setFlatStats(stats);
        setFlatMaintMap(maintSummary?.flatSummaryMap || {});
        hasLoadedRef.current = true;
      } catch (error) {
        if (seq === requestSeqRef.current) {
          setErrorMessage(error?.message || 'Unable to load flats from SQLite database.');
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlledFlats, propFlats, propertyId]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadFlats(searchQuery, activeFilter);
  }, [searchQuery, activeFilter, loadFlats]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadFlats(filtersRef.current.searchQuery, filtersRef.current.activeFilter);
    });
    return unsubscribe;
  }, [navigation, loadFlats]);

  const handleBack = () => {
    if (deleting) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleAddFlat = () => {
    navigation?.navigate(STACK_ROUTES.ADD_FLAT, {
      propertyId: propertyRecord?.id || propertyId,
      property: propertyRecord,
    });
  };

  const handleEditFlat = (flat) => {
    navigation?.navigate(STACK_ROUTES.EDIT_FLAT, {
      flatId: flat.id,
      flat,
      property: propertyRecord,
    });
  };

  const handleConfirmDeleteFlat = async () => {
    if (!flatPendingDelete?.id || deleting) return;
    setDeleting(true);
    setErrorMessage('');

    const targetFlatNumber = flatPendingDelete.flatNumber;
    const targetId = flatPendingDelete.id;

    try {
      await deleteFlat(targetId);
      setFlatPendingDelete(null);
      setFeedbackMessage(`Flat "${targetFlatNumber}" deleted successfully.`);
      await loadFlats(searchQuery, activeFilter);
    } catch (error) {
      setFlatPendingDelete(null);
      setErrorMessage(error?.message || 'Unable to delete flat safely.');
    } finally {
      setDeleting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveFilter('All');
  };

  const totalRegistered = isControlledFlats ? flatsList.length : flatStats.totalFlats;
  const configuredCapacity = Math.max(0, Number(propertyRecord?.totalFlats) || 0);
  const isAtCapacity =
    !isControlledFlats &&
    configuredCapacity > 0 &&
    totalRegistered >= configuredCapacity;
  const hasFiltersActive = Boolean(searchQuery.trim()) || activeFilter !== 'All';

  return (
    <View style={styles.screen}>
      <Header
        title="Manage Flats"
        subtitle={propertyRecord?.name || 'Property Units'}
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={handleAddFlat}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Flat"
          >
            <Ionicons name="add-outline" size={20} color={COLORS.white} />
            <Text style={styles.headerAddText}>Add</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadFlats(searchQuery, activeFilter, { isRefresh: true })}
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
              style={styles.bannerIcon}
            />
            <Text style={styles.successText}>{feedbackMessage}</Text>
            <TouchableOpacity
              onPress={() => setFeedbackMessage('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss notification"
            >
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <TouchableOpacity
              onPress={() => setErrorMessage('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss error"
            >
              <Text style={styles.errorDismiss}>Close</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {!isControlledFlats && propertyId ? (
          <View style={styles.capacityCard}>
            <View style={styles.capacityRow}>
              <Text style={styles.capacityLabel}>Registered Flats</Text>
              <Text style={styles.capacityValue}>
                {totalRegistered} / {configuredCapacity}
              </Text>
            </View>
            <View style={styles.capacityRow}>
              <Text style={styles.capacityMeta}>
                {flatStats.occupiedFlats} Occupied • {flatStats.vacantFlats} Vacant
                {flatStats.reservedFlats > 0 ? ` • ${flatStats.reservedFlats} Reserved` : ''}
                {flatStats.maintenanceFlats > 0
                  ? ` • ${flatStats.maintenanceFlats} Maint`
                  : ''}
              </Text>
              <Text style={styles.capacityRent}>
                {formatINR(flatStats.expectedMonthlyRent)}/mo
              </Text>
            </View>
            {isAtCapacity ? (
              <Text style={styles.capacityLimitNote}>
                Configured capacity reached. Edit property details to increase Total Flats.
              </Text>
            ) : null}
          </View>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search by flat number, floor, or tenant..."
          style={styles.searchSpacing}
        />

        {/* Occupancy Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_OPTIONS.map((option) => {
            const selected = activeFilter === option;
            return (
              <TouchableOpacity
                key={option}
                style={[styles.filterChip, selected ? styles.filterChipSelected : null]}
                onPress={() => setActiveFilter(option)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Filter flats by ${option}`}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    selected ? styles.filterChipTextSelected : null,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <CustomButton
          title={isAtCapacity ? 'Add Flat (Capacity Full)' : 'Add Flat'}
          variant={isAtCapacity ? 'outlined' : 'primary'}
          leftIcon={
            <Ionicons
              name="add-outline"
              size={20}
              color={isAtCapacity ? COLORS.primaryNavy : COLORS.white}
            />
          }
          onPress={handleAddFlat}
          fullWidth
          style={styles.addFlatButton}
        />

        <SectionHeader
          title="Flats List"
          subtitle={`${flatsList.length} ${flatsList.length === 1 ? 'flat' : 'flats'}`}
          actionLabel={groupByFloor ? 'Ungroup' : 'Group Floor/Block'}
          onActionPress={() => setGroupByFloor((prev) => !prev)}
        />

        {loading ? (
          <LoadingIndicator message="Loading saved flats..." />
        ) : flatsList.length > 0 ? (
          (groupByFloor
            ? groupFlatsByBlockAndFloor(flatsList)
            : [{ key: '__ALL__', title: '', flats: flatsList }]
          ).map((group) => (
            <View key={group.key}>
              {group.title ? (
                <View style={styles.groupHeaderRow}>
                  <Text style={styles.groupHeaderTitle}>{group.title}</Text>
                  <Text style={styles.groupHeaderCount}>
                    {group.flats.length} {group.flats.length === 1 ? 'unit' : 'units'}
                  </Text>
                </View>
              ) : null}

              {group.flats.map((flat, index) => {
                const occupancyStatus =
                  flat.status || (flat.tenantName ? 'Occupied' : 'Vacant');
                const floorText =
                  Number(flat.floorNumber) === 0
                    ? 'Ground Floor'
                    : `Floor ${flat.floorNumber ?? '—'}`;
                const unitSpec = [
                  flat.blockWing || null,
                  flat.flatType || null,
                  flat.bedrooms !== undefined ? `${flat.bedrooms} BHK` : null,
                  flat.bathrooms !== undefined ? `${flat.bathrooms} Bath` : null,
                  flat.furnishingStatus || null,
                ]
                  .filter(Boolean)
                  .join(' • ');

                return (
                  <View key={flat.id || `flat-${index}`} style={styles.flatCard}>
                    <View style={styles.flatTopRow}>
                      <View style={styles.flatIdentity}>
                        <View style={styles.flatIconBox}>
                          <Ionicons name="home-outline" size={18} color={COLORS.primaryNavy} />
                        </View>
                        <View style={styles.flatTitleWrap}>
                          <Text style={styles.flatNumber}>Flat {flat.flatNumber}</Text>
                          <Text style={styles.floorLabel}>
                            {unitSpec ? `${floorText} • ${unitSpec}` : floorText}
                          </Text>
                        </View>
                      </View>

                      <StatusBadge status={occupancyStatus} size="sm" />
                    </View>

                    <View style={styles.flatBottomRow}>
                      <View style={styles.tenantWrap}>
                        <Text style={styles.metaCaption}>Tenant</Text>
                        <Text style={styles.tenantName} numberOfLines={1}>
                          {flat.tenantName ||
                            (occupancyStatus === 'Reserved'
                              ? 'Reserved unit'
                              : occupancyStatus === 'Under Maintenance'
                              ? 'Under maintenance'
                              : occupancyStatus === 'Unavailable'
                              ? 'Temporarily unavailable'
                              : 'Vacant — No tenant assigned')}
                        </Text>
                        {flat.hasUpcomingMoveIn && flat.tenantJoiningDate ? (
                          <Text style={styles.moveNoticeText}>
                            Upcoming move-in: {flat.tenantJoiningDate}
                          </Text>
                        ) : flat.hasUpcomingMoveOut && flat.expectedMoveOutDate ? (
                          <Text style={styles.moveOutNoticeText}>
                            Upcoming move-out: {flat.expectedMoveOutDate}
                          </Text>
                        ) : null}
                      </View>

                      <View style={styles.rentWrap}>
                        <Text style={styles.metaCaption}>Monthly Rent</Text>
                        <Text style={styles.rentAmount}>
                          {formatINR(flat.monthlyRent)}
                        </Text>
                        {Number(flat.securityDeposit) > 0 ? (
                          <Text style={styles.depositSubText}>
                            Dep {formatINR(flat.securityDeposit)}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    {flat.description || flat.notes ? (
                      <Text style={styles.flatDescription} numberOfLines={2}>
                        {flat.description || flat.notes}
                      </Text>
                    ) : null}

                    {flat.id ? (
                      <TouchableOpacity
                        style={styles.flatMaintBar}
                        onPress={() =>
                          navigation?.navigate(STACK_ROUTES.MAINTENANCE_HISTORY, {
                            propertyId,
                            flatId: flat.id,
                          })
                        }
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={`Maintenance summary for Flat ${flat.flatNumber}`}
                      >
                        <Text style={styles.flatMaintText}>
                          Maintenance:{' '}
                          {(flatMaintMap[flat.id]?.totalRequests || 0) === 0
                            ? '0 requests'
                            : `${flatMaintMap[flat.id].totalRequests} req (${flatMaintMap[flat.id].pendingCount} open • ${flatMaintMap[flat.id].completedCount} done) • ${formatINR(flatMaintMap[flat.id].totalActualExpenses)}`}
                        </Text>
                        <Text style={styles.flatMaintLink}>History</Text>
                      </TouchableOpacity>
                    ) : null}

                    {flat.id ? (
                      <View style={styles.flatActionsRow}>
                        <CustomButton
                          title="Edit Flat"
                          variant="outlined"
                          leftIcon={
                            <Ionicons
                              name="create-outline"
                              size={16}
                              color={COLORS.primaryNavy}
                            />
                          }
                          onPress={() => handleEditFlat(flat)}
                          style={styles.flatEditButton}
                          textStyle={styles.flatActionText}
                        />
                        <TouchableOpacity
                          style={styles.flatDeleteButton}
                          onPress={() => setFlatPendingDelete(flat)}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete Flat ${flat.flatNumber}`}
                        >
                          <Ionicons name="trash-outline" size={18} color={COLORS.error} />
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))
        ) : totalRegistered === 0 && !hasFiltersActive ? (
          <EmptyState
            iconName="layers-outline"
            title="No flats added yet"
            description={`No flat units are saved for "${propertyRecord?.name || 'this property'}" yet. Add your first flat to configure rent and rooms.`}
            actionLabel="Add Flat"
            onActionPress={handleAddFlat}
          />
        ) : (
          <EmptyState
            iconName="funnel-outline"
            title="No matching flats"
            description="No flats match your current search or occupancy filter."
            actionLabel="Reset Filters"
            onActionPress={handleResetFilters}
          />
        )}
      </ScrollView>

      <ConfirmationDialog
        visible={Boolean(flatPendingDelete)}
        title="Delete Flat?"
        description={
          flatPendingDelete
            ? `Are you sure you want to delete Flat "${flatPendingDelete.flatNumber}"? Occupied flats or units linked to agreements or payments cannot be deleted.`
            : ''
        }
        cancelText="Cancel"
        confirmText="Delete Flat"
        confirmVariant="danger"
        loading={deleting}
        onCancel={() => !deleting && setFlatPendingDelete(null)}
        onConfirm={handleConfirmDeleteFlat}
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
  headerAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavy,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
  },
  headerAddText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.white,
    fontWeight: '700',
    marginLeft: 2,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.success,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.error,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  bannerIcon: {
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
  capacityCard: {
    ...COMPONENT_STYLES.whiteCard,
    backgroundColor: COLORS.primaryNavySoft,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  capacityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  capacityLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  capacityValue: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  capacityMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  capacityRent: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  capacityLimitNote: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: '600',
    marginTop: SPACING.XS,
  },
  searchSpacing: {
    marginBottom: SPACING.MD,
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.LG,
  },
  filterChip: {
    flex: 1,
    paddingVertical: SPACING.SM,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    alignItems: 'center',
  },
  filterChipSelected: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  filterChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  filterChipTextSelected: {
    color: COLORS.white,
  },
  addFlatButton: {
    marginBottom: SPACING.XL,
  },
  flatCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  flatTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
    gap: SPACING.SM,
  },
  flatIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  flatIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.MD,
  },
  flatTitleWrap: {
    flex: 1,
  },
  flatNumber: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  floorLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  flatBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.MD,
  },
  tenantWrap: {
    flex: 1,
  },
  rentWrap: {
    alignItems: 'flex-end',
  },
  metaCaption: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  tenantName: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
  rentAmount: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  flatDescription: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: SPACING.SM,
  },
  flatActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    marginTop: SPACING.MD,
  },
  flatEditButton: {
    flex: 1,
    minHeight: 40,
    paddingVertical: SPACING.SM,
  },
  flatActionText: {
    fontSize: 13,
  },
  flatDeleteButton: {
    width: 42,
    height: 40,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    borderColor: COLORS.error,
    backgroundColor: COLORS.errorSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flatMaintBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.small,
    borderWidth: 1,
    borderColor: COLORS.divider,
    paddingHorizontal: SPACING.SM,
    paddingVertical: SPACING.XS + 2,
    marginTop: SPACING.SM,
    gap: SPACING.SM,
  },
  flatMaintText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    flex: 1,
  },
  flatMaintLink: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.SM,
    marginBottom: SPACING.SM,
    paddingHorizontal: SPACING.XS,
  },
  groupHeaderTitle: {
    ...TYPOGRAPHY.label,
    fontSize: 11,
    color: COLORS.primaryNavy,
  },
  groupHeaderCount: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
  },
  moveNoticeText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    marginTop: 2,
  },
  moveOutNoticeText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: '600',
    marginTop: 2,
  },
  depositSubText: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
});
