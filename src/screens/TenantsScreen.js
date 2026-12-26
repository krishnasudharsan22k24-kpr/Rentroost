import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  CustomButton,
  EmptyState,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  TenantCard,
} from '../components';
import {
  getAllProperties,
  getFlatsByPropertyId,
  getTenantStatistics,
  searchTenants,
  syncUpcomingTenantStatuses,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import { TENANT_STATUS_FILTERS } from '../utils/validators';

const EXPIRY_FILTER_OPTIONS = [
  { key: 'all', label: 'All Leases' },
  { key: 'within_30', label: 'Expiring <=30d' },
  { key: 'within_60', label: '<=60d' },
  { key: 'within_90', label: '<=90d' },
  { key: 'expired', label: 'Expired' },
];

const SORT_OPTIONS = [
  { key: 'default', label: 'Default' },
  { key: 'alphabetical_asc', label: 'A–Z' },
  { key: 'latest_move_in', label: 'Latest Move-In' },
];

/**
 * SQLite-backed tenant dashboard & directory screen with lifecycle summary cards,
 * search, property/flat/status/lease-expiry filters, sorting, and profile navigation.
 */
export default function TenantsScreen({ navigation, route, tenants: propOverride }) {
  const controlledList = Array.isArray(propOverride)
    ? propOverride
    : Array.isArray(route?.params?.tenants)
    ? route.params.tenants
    : null;
  const isControlled = Array.isArray(controlledList);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [selectedFlatId, setSelectedFlatId] = useState('');
  const [expiryFilter, setExpiryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('default');
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const [tenantList, setTenantList] = useState(isControlled ? controlledList : []);
  const [stats, setStats] = useState({
    totalTenants: isControlled ? controlledList.length : 0,
    activeTenants: 0,
    upcomingTenants: 0,
    noticePeriodTenants: 0,
    vacatedTenants: 0,
    agreementsExpiringSoon: 0,
  });
  const [properties, setProperties] = useState([]);
  const [propertyFlats, setPropertyFlats] = useState([]);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filterStateRef = useRef({
    searchQuery,
    activeFilter,
    selectedPropertyId,
    selectedFlatId,
    expiryFilter,
    sortBy,
  });
  filterStateRef.current = {
    searchQuery,
    activeFilter,
    selectedPropertyId,
    selectedFlatId,
    expiryFilter,
    sortBy,
  };

  const loadTenants = useCallback(
    async (
      {
        query = filterStateRef.current.searchQuery,
        status = filterStateRef.current.activeFilter,
        propertyId = filterStateRef.current.selectedPropertyId,
        flatId = filterStateRef.current.selectedFlatId,
        agreementExpiry = filterStateRef.current.expiryFilter,
        sortMode = filterStateRef.current.sortBy,
      } = {},
      { isRefresh = false } = {}
    ) => {
      if (isControlled) {
        setLoading(false);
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
        await syncUpcomingTenantStatuses().catch(() => {});

        const [rows, tenantStats, allProps, flatsForProp] = await Promise.all([
          searchTenants({
            query,
            status,
            propertyId,
            flatId,
            agreementExpiry,
            sortBy: sortMode,
          }),
          getTenantStatistics(),
          getAllProperties(),
          propertyId ? getFlatsByPropertyId(propertyId) : Promise.resolve([]),
        ]);

        if (seq === requestSeqRef.current) {
          hasLoadedRef.current = true;
          setTenantList(rows);
          setStats(tenantStats);
          setProperties(allProps || []);
          setPropertyFlats(flatsForProp || []);
        }
      } catch (error) {
        if (seq === requestSeqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load tenants from SQLite database.'
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlled]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadTenants({
      query: searchQuery,
      status: activeFilter,
      propertyId: selectedPropertyId,
      flatId: selectedFlatId,
      agreementExpiry: expiryFilter,
      sortMode: sortBy,
    });
  }, [
    searchQuery,
    activeFilter,
    selectedPropertyId,
    selectedFlatId,
    expiryFilter,
    sortBy,
    loadTenants,
  ]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadTenants({
        query: filterStateRef.current.searchQuery,
        status: filterStateRef.current.activeFilter,
        propertyId: filterStateRef.current.selectedPropertyId,
        flatId: filterStateRef.current.selectedFlatId,
        agreementExpiry: filterStateRef.current.expiryFilter,
        sortMode: filterStateRef.current.sortBy,
      });
    });
    return unsubscribe;
  }, [navigation, loadTenants]);

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveFilter('All');
    setSelectedPropertyId('');
    setSelectedFlatId('');
    setExpiryFilter('all');
    setSortBy('default');
  };

  const handleSelectPropertyFilter = (propId) => {
    if (selectedPropertyId === propId) {
      setSelectedPropertyId('');
      setSelectedFlatId('');
    } else {
      setSelectedPropertyId(propId);
      setSelectedFlatId('');
    }
  };

  const displayedTenants = useMemo(() => {
    if (!isControlled) return tenantList;
    const q = String(searchQuery || '').trim().toLowerCase();
    const list = controlledList.filter((item) => {
      const st = String(item.status || 'Active');
      const matchesStatus =
        activeFilter === 'All' || st.toLowerCase() === activeFilter.toLowerCase();
      if (!matchesStatus) return false;
      if (selectedPropertyId && item.propertyId !== selectedPropertyId) return false;
      if (selectedFlatId && item.flatId !== selectedFlatId) return false;
      if (!q) return true;
      return [
        item.fullName,
        item.mobile,
        item.propertyName,
        item.flatNumber !== undefined ? `flat ${item.flatNumber}` : '',
        item.flatNumber,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });

    if (sortBy === 'alphabetical_asc') {
      return [...list].sort((a, b) =>
        String(a.fullName || '').localeCompare(String(b.fullName || ''))
      );
    }
    if (sortBy === 'latest_move_in') {
      return [...list].sort((a, b) =>
        String(b.joiningDate || '').localeCompare(String(a.joiningDate || ''))
      );
    }
    return list;
  }, [
    isControlled,
    controlledList,
    tenantList,
    searchQuery,
    activeFilter,
    selectedPropertyId,
    selectedFlatId,
    sortBy,
  ]);

  const controlledSummary = useMemo(() => {
    if (!isControlled) return stats;
    const countBy = (target) =>
      controlledList.filter(
        (t) => String(t.status || 'Active').toLowerCase() === target
      ).length;
    return {
      totalTenants: controlledList.length,
      activeTenants: countBy('active'),
      upcomingTenants: countBy('upcoming'),
      noticePeriodTenants: countBy('notice period'),
      vacatedTenants: countBy('vacated'),
      agreementsExpiringSoon: controlledList.filter(
        (t) => t.leaseExpiryBucket === 'within_30'
      ).length,
    };
  }, [isControlled, controlledList, stats]);

  const hasFiltersActive =
    Boolean(searchQuery.trim()) ||
    activeFilter !== 'All' ||
    Boolean(selectedPropertyId) ||
    Boolean(selectedFlatId) ||
    expiryFilter !== 'all' ||
    sortBy !== 'default';

  return (
    <View style={styles.screen}>
      <Header
        title="Tenants"
        subtitle="Lifecycle, Profiles & Lease Directory"
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() => goTo(STACK_ROUTES.ADD_TENANT)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Tenant"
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
            onRefresh={() => loadTenants(undefined, { isRefresh: true })}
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
            <Text style={styles.successBannerText}>{feedbackMessage}</Text>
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
            <Text style={styles.errorBannerText}>{errorMessage}</Text>
            <TouchableOpacity
              onPress={() => loadTenants()}
              accessibilityRole="button"
              accessibilityLabel="Retry loading tenants"
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* TENANT DASHBOARD SUMMARY CARDS */}
        <View style={styles.summaryGrid}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Total Tenants</Text>
            <Text style={styles.summaryVal}>{controlledSummary.totalTenants}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Active</Text>
            <Text style={[styles.summaryVal, { color: COLORS.secondaryEmerald }]}>
              {controlledSummary.activeTenants}
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Upcoming</Text>
            <Text style={[styles.summaryVal, { color: COLORS.primaryNavy }]}>
              {controlledSummary.upcomingTenants}
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Notice Period</Text>
            <Text style={[styles.summaryVal, { color: COLORS.warning }]}>
              {controlledSummary.noticePeriodTenants}
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Vacated</Text>
            <Text style={[styles.summaryVal, { color: COLORS.secondaryText }]}>
              {controlledSummary.vacatedTenants}
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Expiring Soon</Text>
            <Text
              style={[
                styles.summaryVal,
                {
                  color:
                    controlledSummary.agreementsExpiringSoon > 0
                      ? COLORS.error
                      : COLORS.primaryNavy,
                },
              ]}
            >
              {controlledSummary.agreementsExpiringSoon}
            </Text>
          </View>
        </View>

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search name, phone, property, or flat..."
          style={styles.searchSpacing}
        />

        {/* LIFECYCLE STATUS FILTER CHIPS */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalChips}
        >
          {TENANT_STATUS_FILTERS.map((option) => {
            const selected = activeFilter === option;
            return (
              <TouchableOpacity
                key={option}
                style={[styles.filterChip, selected ? styles.filterChipSelected : null]}
                onPress={() => setActiveFilter(option)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Filter tenants by ${option}`}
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

        {/* FILTER & SORT DRAWER TOGGLE */}
        <View style={styles.filterToggleRow}>
          <TouchableOpacity
            style={styles.advancedToggleBtn}
            onPress={() => setFiltersExpanded((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="Toggle Property, Flat, Expiry and Sort Filters"
          >
            <Ionicons
              name="options-outline"
              size={16}
              color={COLORS.primaryNavy}
              style={styles.bannerIcon}
            />
            <Text style={styles.advancedToggleText}>
              {filtersExpanded ? 'Hide Advanced Filters' : 'Property, Flat, Lease & Sort'}
            </Text>
          </TouchableOpacity>

          {hasFiltersActive ? (
            <TouchableOpacity
              onPress={handleResetFilters}
              accessibilityRole="button"
              accessibilityLabel="Clear all filters"
            >
              <Text style={styles.resetLink}>Reset</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {filtersExpanded ? (
          <View style={styles.advancedCard}>
            {/* Property Filter */}
            {properties.length > 0 ? (
              <>
                <Text style={styles.filterGroupLabel}>Property</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.subChipRow}
                >
                  <TouchableOpacity
                    style={[
                      styles.subChip,
                      !selectedPropertyId ? styles.subChipSelected : null,
                    ]}
                    onPress={() => handleSelectPropertyFilter('')}
                  >
                    <Text
                      style={[
                        styles.subChipText,
                        !selectedPropertyId ? styles.subChipTextSelected : null,
                      ]}
                    >
                      All Properties
                    </Text>
                  </TouchableOpacity>
                  {properties.map((p) => {
                    const sel = selectedPropertyId === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.subChip, sel ? styles.subChipSelected : null]}
                        onPress={() => handleSelectPropertyFilter(p.id)}
                      >
                        <Text
                          style={[
                            styles.subChipText,
                            sel ? styles.subChipTextSelected : null,
                          ]}
                        >
                          {p.propertyName}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}

            {/* Flat Filter */}
            {selectedPropertyId && propertyFlats.length > 0 ? (
              <>
                <Text style={styles.filterGroupLabel}>Flat</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.subChipRow}
                >
                  <TouchableOpacity
                    style={[
                      styles.subChip,
                      !selectedFlatId ? styles.subChipSelected : null,
                    ]}
                    onPress={() => setSelectedFlatId('')}
                  >
                    <Text
                      style={[
                        styles.subChipText,
                        !selectedFlatId ? styles.subChipTextSelected : null,
                      ]}
                    >
                      All Flats
                    </Text>
                  </TouchableOpacity>
                  {propertyFlats.map((f) => {
                    const sel = selectedFlatId === f.id;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        style={[styles.subChip, sel ? styles.subChipSelected : null]}
                        onPress={() => setSelectedFlatId(sel ? '' : f.id)}
                      >
                        <Text
                          style={[
                            styles.subChipText,
                            sel ? styles.subChipTextSelected : null,
                          ]}
                        >
                          Flat {f.flatNumber}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            ) : null}

            {/* Agreement Expiry Filter */}
            <Text style={styles.filterGroupLabel}>Agreement Expiry</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.subChipRow}
            >
              {EXPIRY_FILTER_OPTIONS.map((opt) => {
                const sel = expiryFilter === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.subChip, sel ? styles.subChipSelected : null]}
                    onPress={() => setExpiryFilter(opt.key)}
                  >
                    <Text
                      style={[
                        styles.subChipText,
                        sel ? styles.subChipTextSelected : null,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Sorting */}
            <Text style={styles.filterGroupLabel}>Sort Order</Text>
            <View style={styles.sortRow}>
              {SORT_OPTIONS.map((opt) => {
                const sel = sortBy === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.subChip, sel ? styles.subChipSelected : null]}
                    onPress={() => setSortBy(opt.key)}
                  >
                    <Text
                      style={[
                        styles.subChipText,
                        sel ? styles.subChipTextSelected : null,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}

        <CustomButton
          title="Add Tenant"
          variant="primary"
          leftIcon={<Ionicons name="person-add-outline" size={18} color={COLORS.white} />}
          onPress={() => goTo(STACK_ROUTES.ADD_TENANT)}
          fullWidth
          style={styles.addButton}
        />

        <SectionHeader
          title="Tenant Directory"
          subtitle={`${displayedTenants.length} ${
            displayedTenants.length === 1 ? 'tenant' : 'tenants'
          }`}
        />

        {loading ? (
          <LoadingIndicator message="Loading saved tenants..." />
        ) : displayedTenants.length > 0 ? (
          displayedTenants.map((tenant, idx) => (
            <TenantCard
              key={tenant.id || `tenant-${idx}`}
              tenant={tenant}
              onPress={() =>
                goTo(STACK_ROUTES.TENANT_DETAILS, {
                  tenantId: tenant.id,
                  tenant,
                })
              }
            />
          ))
        ) : hasFiltersActive ? (
          <EmptyState
            iconName="search"
            title="No matching tenants"
            description="No tenant profiles matched your search or filter selections."
            actionLabel="Reset Filters"
            onActionPress={handleResetFilters}
            style={styles.emptyCard}
          />
        ) : (
          <EmptyState
            iconName="people-outline"
            title="No tenants found."
            description="Register a tenant and assign them to a vacant flat to track rent, documents, and occupancy."
            actionLabel="Add Tenant"
            onActionPress={() => goTo(STACK_ROUTES.ADD_TENANT)}
            style={styles.emptyCard}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...COMPONENT_STYLES.screenContainer },
  scroll: { flex: 1 },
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
    borderWidth: 1,
    borderColor: COLORS.success,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  bannerIcon: { marginRight: SPACING.SM },
  successBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  errorBannerText: {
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
  retryText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '700',
    marginLeft: SPACING.SM,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginBottom: SPACING.LG,
  },
  summaryCard: {
    width: '31.5%',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    ...SHADOWS.card,
  },
  summaryLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontSize: 11,
  },
  summaryVal: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
    marginTop: 2,
  },
  searchSpacing: { marginBottom: SPACING.MD },
  horizontalChips: {
    flexDirection: 'row',
    gap: SPACING.SM,
    paddingBottom: SPACING.MD,
  },
  filterChip: {
    paddingVertical: SPACING.SM,
    paddingHorizontal: SPACING.MD,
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
  filterChipTextSelected: { color: COLORS.white },
  filterToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  advancedToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.XS,
  },
  advancedToggleText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  resetLink: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '700',
  },
  advancedCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
    padding: SPACING.MD,
  },
  filterGroupLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '700',
    marginBottom: SPACING.XS,
    marginTop: SPACING.XS,
  },
  subChipRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    paddingBottom: SPACING.SM,
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginTop: 2,
  },
  subChip: {
    paddingVertical: 5,
    paddingHorizontal: SPACING.MD,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
  },
  subChipSelected: {
    backgroundColor: COLORS.secondaryEmerald,
    borderColor: COLORS.secondaryEmerald,
  },
  subChipText: {
    ...TYPOGRAPHY.caption,
    fontSize: 12,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  subChipTextSelected: { color: COLORS.white },
  addButton: { marginBottom: SPACING.XL },
  emptyCard: { marginBottom: SPACING.LG },
});
