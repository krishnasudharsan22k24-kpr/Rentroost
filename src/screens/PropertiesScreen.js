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
  CustomButton,
  DashboardCard,
  EmptyState,
  Header,
  LoadingIndicator,
  PropertyCard,
  SearchBar,
  SectionHeader,
} from '../components';
import { getPortfolioOverviewAnalytics, searchProperties } from '../database';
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
import { PROPERTY_TYPES } from '../utils/validators';

const OCCUPANCY_FILTERS = [
  'All',
  'Fully Occupied',
  'Partially Occupied',
  'Has Vacant Flats',
  'Reserved',
];

const SORT_OPTIONS = [
  { key: 'newest', label: 'Default' },
  { key: 'name_asc', label: 'A–Z' },
  { key: 'occupancy_desc', label: 'Occupancy %' },
  { key: 'rent_desc', label: 'Highest Rent' },
];

/**
 * Advanced Property Portfolio Overview & Listing screen connected to SQLite.
 * Displays portfolio occupancy KPIs, financial performance, upcoming move-ins/move-outs,
 * property comparison metrics, search/filter/sort controls, and property summary cards.
 */
export default function PropertiesScreen({ navigation, route, properties: propOverride }) {
  const isControlled = Array.isArray(propOverride);

  const [searchQuery, setSearchQuery] = useState('');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState('All');
  const [occupancyFilter, setOccupancyFilter] = useState('All');
  const [vacantOnly, setVacantOnly] = useState(false);
  const [sortBy, setSortBy] = useState('newest');
  const [portfolioPeriod, setPortfolioPeriod] = useState('THIS_MONTH');
  const [showComparison, setShowComparison] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [propertyList, setPropertyList] = useState(isControlled ? propOverride : []);
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const requestSeqRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const filterStateRef = useRef({});
  filterStateRef.current = {
    searchQuery,
    propertyTypeFilter,
    occupancyFilter,
    vacantOnly,
    sortBy,
    portfolioPeriod,
  };

  const loadPortfolio = useCallback(
    async ({ isRefresh = false, override } = {}) => {
      const state = override || filterStateRef.current;

      if (isControlled) {
        const q = String(state.searchQuery || '').trim().toLowerCase();
        let filtered = [...propOverride];
        if (q) {
          filtered = filtered.filter((item) =>
            [item.name, item.address, item.city, item.state, item.pinCode, item.propertyType]
              .filter(Boolean)
              .some((field) => String(field).toLowerCase().includes(q))
          );
        }
        if (state.propertyTypeFilter !== 'All') {
          filtered = filtered.filter(
            (item) =>
              String(item.propertyType || '').toLowerCase() ===
              state.propertyTypeFilter.toLowerCase()
          );
        }
        if (state.vacantOnly) {
          filtered = filtered.filter((item) => (Number(item.vacantFlats) || 0) > 0);
        }
        setPropertyList(filtered);
        setLoading(false);
        return;
      }

      const seq = ++requestSeqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const [rows, overview] = await Promise.all([
          searchProperties({
            query: state.searchQuery,
            propertyType: state.propertyTypeFilter,
            occupancyStatus: state.occupancyFilter,
            vacantOnly: state.vacantOnly,
            sortBy: state.sortBy,
          }),
          getPortfolioOverviewAnalytics({ period: state.portfolioPeriod }),
        ]);

        if (seq === requestSeqRef.current) {
          hasLoadedOnceRef.current = true;
          setPropertyList(rows);
          setPortfolio(overview);
        }
      } catch (error) {
        if (seq === requestSeqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load properties from SQLite database.'
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlled, propOverride]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadPortfolio();
  }, [
    searchQuery,
    propertyTypeFilter,
    occupancyFilter,
    vacantOnly,
    sortBy,
    portfolioPeriod,
    loadPortfolio,
  ]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadPortfolio();
    });
    return unsubscribe;
  }, [navigation, loadPortfolio]);

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setPropertyTypeFilter('All');
    setOccupancyFilter('All');
    setVacantOnly(false);
    setSortBy('newest');
  };

  const hasFiltersActive =
    Boolean(searchQuery.trim()) ||
    propertyTypeFilter !== 'All' ||
    occupancyFilter !== 'All' ||
    vacantOnly ||
    sortBy !== 'newest';

  const maxComparisonValue = Math.max(
    1,
    ...(portfolio?.propertyComparison || []).map((c) =>
      Math.max(c.expectedRent || 0, c.collectedRent || 0, c.expenses || 0)
    )
  );

  return (
    <View style={styles.screen}>
      <Header
        title="Properties"
        subtitle="Portfolio Overview & Units"
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerSecondaryButton}
              onPress={() => goTo(STACK_ROUTES.EXPENSES)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Property Expenses"
            >
              <Ionicons name="receipt-outline" size={18} color={COLORS.primaryNavy} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerAddButton}
              onPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Add Property"
            >
              <Ionicons name="add-outline" size={20} color={COLORS.white} />
              <Text style={styles.headerAddText}>Add</Text>
            </TouchableOpacity>
          </View>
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
            onRefresh={() => loadPortfolio({ isRefresh: true })}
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
              onPress={() => loadPortfolio()}
              accessibilityRole="button"
              accessibilityLabel="Retry loading properties"
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Portfolio Dashboard Overview */}
        {!isControlled && portfolio ? (
          <View style={styles.portfolioSection}>
            <View style={styles.portfolioHeaderRow}>
              <View>
                <Text style={styles.portfolioTitle}>Portfolio Dashboard</Text>
                <Text style={styles.portfolioPeriodLabel}>
                  {portfolio.periodInfo?.label || 'Current Month'}
                </Text>
              </View>
              <View style={styles.periodPillGroup}>
                <TouchableOpacity
                  style={[
                    styles.periodPill,
                    portfolioPeriod === 'THIS_MONTH' ? styles.periodPillActive : null,
                  ]}
                  onPress={() => setPortfolioPeriod('THIS_MONTH')}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.periodPillText,
                      portfolioPeriod === 'THIS_MONTH'
                        ? styles.periodPillTextActive
                        : null,
                    ]}
                  >
                    Month
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.periodPill,
                    portfolioPeriod === 'THIS_YEAR' ? styles.periodPillActive : null,
                  ]}
                  onPress={() => setPortfolioPeriod('THIS_YEAR')}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.periodPillText,
                      portfolioPeriod === 'THIS_YEAR'
                        ? styles.periodPillTextActive
                        : null,
                    ]}
                  >
                    Year
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.kpiGridRow}>
              <DashboardCard
                title="Properties"
                value={String(portfolio.totalProperties)}
                subtitle={`${portfolio.totalFlats} Total Flats`}
                iconName="business-outline"
                style={styles.kpiHalfCard}
              />
              <DashboardCard
                title="Occupancy"
                value={`${portfolio.occupancyPercentage}%`}
                subtitle={`${portfolio.occupiedFlats} Occ • ${portfolio.vacantFlats} Vac${
                  portfolio.reservedFlats > 0 ? ` • ${portfolio.reservedFlats} Res` : ''
                }`}
                iconName="key-outline"
                accentColor={COLORS.secondaryEmerald}
                style={styles.kpiHalfCard}
              />
            </View>

            <View style={styles.kpiGridRow}>
              <DashboardCard
                title="Expected Rent"
                value={formatINR(portfolio.totalExpectedMonthlyRent)}
                subtitle="Configured / billed"
                iconName="cash-outline"
                style={styles.kpiHalfCard}
              />
              <DashboardCard
                title="Collected Rent"
                value={formatINR(portfolio.actualCollectedRent)}
                subtitle={`Outst: ${formatINR(portfolio.outstandingRent)}`}
                iconName="checkmark-done-outline"
                accentColor={COLORS.success}
                style={styles.kpiHalfCard}
              />
            </View>

            <View style={styles.financeStrip}>
              <View style={styles.financeStripCell}>
                <Text style={styles.financeStripLabel}>Property Expenses</Text>
                <Text style={[styles.financeStripVal, { color: COLORS.error }]}>
                  {formatINR(portfolio.totalExpenses)}
                </Text>
              </View>
              <View style={styles.financeStripDivider} />
              <View style={styles.financeStripCell}>
                <Text style={styles.financeStripLabel}>Net Rental Income</Text>
                <Text style={[styles.financeStripVal, { color: COLORS.primaryNavy }]}>
                  {formatINR(portfolio.netRentalIncome)}
                </Text>
              </View>
            </View>

            {(portfolio.upcomingMoveIns.length > 0 ||
              portfolio.upcomingMoveOuts.length > 0) ? (
              <View style={styles.movementAlertBox}>
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={COLORS.primaryNavy}
                  style={styles.bannerIcon}
                />
                <Text style={styles.movementAlertText}>
                  {portfolio.upcomingMoveIns.length > 0
                    ? `${portfolio.upcomingMoveIns.length} upcoming move-in(s)`
                    : ''}
                  {portfolio.upcomingMoveIns.length > 0 &&
                  portfolio.upcomingMoveOuts.length > 0
                    ? '  •  '
                    : ''}
                  {portfolio.upcomingMoveOuts.length > 0
                    ? `${portfolio.upcomingMoveOuts.length} upcoming move-out / notice(s)`
                    : ''}
                </Text>
              </View>
            ) : null}

            {(portfolio.propertyComparison || []).length > 1 ? (
              <View style={styles.comparisonContainer}>
                <TouchableOpacity
                  style={styles.comparisonToggle}
                  onPress={() => setShowComparison((prev) => !prev)}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                >
                  <View style={styles.comparisonToggleLeft}>
                    <Ionicons
                      name="bar-chart-outline"
                      size={16}
                      color={COLORS.primaryNavy}
                    />
                    <Text style={styles.comparisonToggleTitle}>
                      Compare Properties ({portfolio.propertyComparison.length})
                    </Text>
                  </View>
                  <Ionicons
                    name={showComparison ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={COLORS.secondaryText}
                  />
                </TouchableOpacity>

                {showComparison
                  ? portfolio.propertyComparison.map((item) => {
                      const colPct = Math.min(
                        100,
                        Math.round((item.collectedRent / maxComparisonValue) * 100)
                      );
                      const expPct = Math.min(
                        100,
                        Math.round((item.expectedRent / maxComparisonValue) * 100)
                      );
                      return (
                        <TouchableOpacity
                          key={item.propertyId}
                          style={styles.compareRow}
                          onPress={() =>
                            goTo(STACK_ROUTES.PROPERTY_DETAILS, {
                              propertyId: item.propertyId,
                            })
                          }
                          activeOpacity={0.8}
                        >
                          <View style={styles.compareHeader}>
                            <Text style={styles.compareName} numberOfLines={1}>
                              {item.propertyName}
                            </Text>
                            <Text style={styles.compareOcc}>
                              {item.occupancyPercentage}% Occ
                            </Text>
                          </View>
                          <View style={styles.compareBarTrack}>
                            <View
                              style={[
                                styles.compareBarExpected,
                                { width: `${expPct}%` },
                              ]}
                            />
                            <View
                              style={[
                                styles.compareBarCollected,
                                { width: `${colPct}%` },
                              ]}
                            />
                          </View>
                          <View style={styles.compareMetaGrid}>
                            <Text style={styles.compareMetaText}>
                              Exp: {formatINR(item.expectedRent)}
                            </Text>
                            <Text style={styles.compareMetaText}>
                              Coll: {formatINR(item.collectedRent)}
                            </Text>
                            <Text style={styles.compareMetaText}>
                              Expns: {formatINR(item.expenses)}
                            </Text>
                            <Text
                              style={[
                                styles.compareMetaText,
                                { fontWeight: '700', color: COLORS.primaryNavy },
                              ]}
                            >
                              Net: {formatINR(item.netIncome)}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  : null}
              </View>
            ) : null}
          </View>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search properties by name, address, city, or PIN..."
          style={styles.searchBar}
        />

        {/* Quick Filter & Sort Controls */}
        <View style={styles.controlsToolbar}>
          <TouchableOpacity
            style={[
              styles.toolChip,
              vacantOnly ? styles.toolChipActive : null,
            ]}
            onPress={() => setVacantOnly((prev) => !prev)}
            accessibilityRole="button"
            accessibilityState={{ selected: vacantOnly }}
          >
            <Ionicons
              name="home-outline"
              size={14}
              color={vacantOnly ? COLORS.white : COLORS.primaryNavy}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.toolChipText,
                vacantOnly ? styles.toolChipTextActive : null,
              ]}
            >
              Vacant Flats Only
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.toolChip,
              showFilters ? styles.toolChipActive : null,
            ]}
            onPress={() => setShowFilters((prev) => !prev)}
            accessibilityRole="button"
          >
            <Ionicons
              name="options-outline"
              size={14}
              color={showFilters ? COLORS.white : COLORS.primaryNavy}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.toolChipText,
                showFilters ? styles.toolChipTextActive : null,
              ]}
            >
              Filters & Sort
            </Text>
          </TouchableOpacity>
        </View>

        {showFilters ? (
          <View style={styles.filterDrawer}>
            <Text style={styles.filterLabel}>Property Type</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipScrollRow}
            >
              {['All', ...PROPERTY_TYPES].map((typeOpt) => {
                const selected = propertyTypeFilter === typeOpt;
                return (
                  <TouchableOpacity
                    key={typeOpt}
                    style={[
                      styles.filterPill,
                      selected ? styles.filterPillSelected : null,
                    ]}
                    onPress={() => setPropertyTypeFilter(typeOpt)}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        selected ? styles.filterPillTextSelected : null,
                      ]}
                    >
                      {typeOpt}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.filterLabel}>Occupancy Status</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipScrollRow}
            >
              {OCCUPANCY_FILTERS.map((occOpt) => {
                const selected = occupancyFilter === occOpt;
                return (
                  <TouchableOpacity
                    key={occOpt}
                    style={[
                      styles.filterPill,
                      selected ? styles.filterPillSelected : null,
                    ]}
                    onPress={() => setOccupancyFilter(occOpt)}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        selected ? styles.filterPillTextSelected : null,
                      ]}
                    >
                      {occOpt}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.filterLabel}>Sort Order</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipScrollRow}
            >
              {SORT_OPTIONS.map((opt) => {
                const selected = sortBy === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.filterPill,
                      selected ? styles.filterPillSelected : null,
                    ]}
                    onPress={() => setSortBy(opt.key)}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        selected ? styles.filterPillTextSelected : null,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.primaryActionsRow}>
          <CustomButton
            title="Add Property"
            variant="primary"
            leftIcon={<Ionicons name="add-outline" size={18} color={COLORS.white} />}
            onPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
            style={styles.flexHalf}
          />
          <CustomButton
            title="Expenses"
            variant="outlined"
            leftIcon={
              <Ionicons name="wallet-outline" size={18} color={COLORS.primaryNavy} />
            }
            onPress={() => goTo(STACK_ROUTES.EXPENSES)}
            style={styles.flexHalf}
          />
        </View>

        <SectionHeader
          title="Your Properties"
          subtitle={`${propertyList.length} ${
            propertyList.length === 1 ? 'property' : 'properties'
          }`}
          actionLabel={hasFiltersActive ? 'Reset' : undefined}
          onActionPress={hasFiltersActive ? resetAllFilters : undefined}
        />

        {loading ? (
          <LoadingIndicator message="Loading saved properties..." />
        ) : propertyList.length > 0 ? (
          propertyList.map((item, index) => (
            <PropertyCard
              key={item.id || `property-${index}`}
              property={item}
              onPressDetails={() =>
                goTo(STACK_ROUTES.PROPERTY_DETAILS, {
                  propertyId: item.id,
                  property: item,
                })
              }
            />
          ))
        ) : hasFiltersActive ? (
          <EmptyState
            iconName="search"
            title="No matching properties"
            description="No saved properties matched your active search, type, or occupancy filters."
            actionLabel="Reset Filters"
            onActionPress={resetAllFilters}
            style={styles.emptyCard}
          />
        ) : (
          <EmptyState
            iconName="business-outline"
            title="No properties found."
            description="Add your first rental property to manage flats, tenants, documents, expenses, and monthly rent in one place."
            actionLabel="Add Property"
            onActionPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
            style={styles.emptyCard}
          />
        )}
      </ScrollView>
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.XS,
  },
  headerSecondaryButton: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginBottom: SPACING.LG,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  bannerIcon: {
    marginRight: SPACING.SM,
  },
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
  portfolioSection: {
    marginBottom: SPACING.LG,
  },
  portfolioHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  portfolioTitle: {
    ...TYPOGRAPHY.sectionHeading,
    fontSize: 16,
    color: COLORS.primaryNavy,
  },
  portfolioPeriodLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  periodPillGroup: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 2,
  },
  periodPill: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS,
    borderRadius: RADIUS.pill,
  },
  periodPillActive: {
    backgroundColor: COLORS.primaryNavy,
  },
  periodPillText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.secondaryText,
  },
  periodPillTextActive: {
    color: COLORS.white,
  },
  kpiGridRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  kpiHalfCard: {
    flex: 1,
    marginBottom: 0,
  },
  financeStrip: {
    ...COMPONENT_STYLES.whiteCard,
    ...SHADOWS.card,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  financeStripCell: {
    flex: 1,
    alignItems: 'center',
  },
  financeStripDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.divider,
  },
  financeStripLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
  },
  financeStripVal: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 16,
    marginTop: 2,
  },
  movementAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  movementAlertText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
  comparisonContainer: {
    ...COMPONENT_STYLES.whiteCard,
    padding: SPACING.MD,
  },
  comparisonToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  comparisonToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.XS + 2,
  },
  comparisonToggleTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  compareRow: {
    marginTop: SPACING.MD,
    paddingTop: SPACING.MD,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  compareHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  compareName: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryNavy,
    flex: 1,
  },
  compareOcc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  compareBarTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginBottom: 4,
    position: 'relative',
  },
  compareBarExpected: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.border,
    borderRadius: RADIUS.pill,
  },
  compareBarCollected: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.secondaryEmerald,
    borderRadius: RADIUS.pill,
  },
  compareMetaGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.XS,
  },
  compareMetaText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
  },
  searchBar: {
    marginBottom: SPACING.SM,
  },
  controlsToolbar: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  toolChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  toolChipActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  toolChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  toolChipTextActive: {
    color: COLORS.white,
  },
  filterDrawer: {
    ...COMPONENT_STYLES.whiteCard,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  filterLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: SPACING.XS,
    marginTop: SPACING.XS,
  },
  chipScrollRow: {
    gap: SPACING.XS,
    paddingBottom: SPACING.XS,
  },
  filterPill: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
  },
  filterPillSelected: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  filterPillText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  filterPillTextSelected: {
    color: COLORS.white,
  },
  primaryActionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.XL,
  },
  flexHalf: {
    flex: 1,
  },
  emptyCard: {
    marginBottom: SPACING.LG,
  },
});
