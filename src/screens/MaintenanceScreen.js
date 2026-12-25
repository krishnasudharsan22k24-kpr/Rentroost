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
  DashboardCard,
  EmptyState,
  FilterChipRow,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  getMaintenanceDashboardStats,
  getMaintenanceRequests,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import {
  MAINTENANCE_STATUS_FILTERS,
  normalizeMaintenanceStatus,
} from '../utils/validators';

const EMPTY_STATS = {
  totalRequests: 0,
  pendingCount: 0,
  inProgressCount: 0,
  completedCount: 0,
  cancelledCount: 0,
  urgentCount: 0,
  totalExpenses: 0,
  currentMonthExpenses: 0,
  currentYearExpenses: 0,
  expenseSummary: {
    propertyWiseExpenses: [],
    flatWiseExpenses: [],
  },
};

/**
 * SQLite-backed Maintenance Dashboard showing live KPIs, actual maintenance expense totals
 * (current month/year/property/flat), filters, and recent maintenance requests.
 */
export default function MaintenanceScreen({ navigation, route, requests }) {
  const isControlled =
    Array.isArray(requests) || Array.isArray(route?.params?.requests);
  const controlledList = useMemo(() => {
    if (Array.isArray(requests)) return requests;
    if (Array.isArray(route?.params?.requests)) return route.params.requests;
    return [];
  }, [requests, route?.params?.requests]);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeStatus, setActiveStatus] = useState('All');
  const [urgentOnly, setUrgentOnly] = useState(false);

  const [dbRequests, setDbRequests] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [showExpenseBreakdown, setShowExpenseBreakdown] = useState(false);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const hasLoadedRef = useRef(false);

  const loadMaintenanceDashboard = useCallback(
    async ({
      status = activeStatus,
      query = searchQuery,
      urgent = urgentOnly,
      isRefresh = false,
    } = {}) => {
      if (isControlled) return;

      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const [summary, items] = await Promise.all([
          getMaintenanceDashboardStats(),
          getMaintenanceRequests({
            status,
            priority: urgent ? 'URGENT' : 'All',
            query,
          }),
        ]);
        hasLoadedRef.current = true;
        setStats(summary || EMPTY_STATS);
        setDbRequests(Array.isArray(items) ? items : []);
      } catch (error) {
        setErrorMessage(
          error?.message || 'Unable to load maintenance requests from SQLite.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isControlled, activeStatus, searchQuery, urgentOnly]
  );

  useEffect(() => {
    loadMaintenanceDashboard();
  }, [loadMaintenanceDashboard]);

  useEffect(() => {
    if (isControlled || !navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    return navigation.addListener('focus', () => {
      loadMaintenanceDashboard({ isRefresh: true });
    });
  }, [navigation, isControlled, loadMaintenanceDashboard]);

  const controlledFiltered = useMemo(() => {
    if (!isControlled) return [];
    const q = searchQuery.trim().toLowerCase();
    return controlledList.filter((item) => {
      const normalizedStatus = normalizeMaintenanceStatus(item.status || 'PENDING');
      const targetFilter =
        activeStatus === 'All' ? 'All' : normalizeMaintenanceStatus(activeStatus);
      const matchesStatus = activeStatus === 'All' || normalizedStatus === targetFilter;
      if (!matchesStatus) return false;
      if (urgentOnly && String(item.priority || '').toUpperCase() !== 'URGENT') {
        return false;
      }
      if (!q) return true;
      return [
        item.title,
        item.tenantName,
        item.propertyName,
        item.flatNumber,
        item.category,
        item.assignedPerson,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [isControlled, controlledList, activeStatus, urgentOnly, searchQuery]);

  const displayedRequests = isControlled ? controlledFiltered : dbRequests;

  const displayStats = useMemo(() => {
    if (!isControlled) return stats;
    return {
      ...EMPTY_STATS,
      totalRequests: controlledList.length,
      pendingCount: controlledList.filter(
        (r) => normalizeMaintenanceStatus(r.status) === 'PENDING'
      ).length,
      inProgressCount: controlledList.filter(
        (r) => normalizeMaintenanceStatus(r.status) === 'IN_PROGRESS'
      ).length,
      completedCount: controlledList.filter(
        (r) => normalizeMaintenanceStatus(r.status) === 'COMPLETED'
      ).length,
      urgentCount: controlledList.filter(
        (r) => String(r.priority || '').toUpperCase() === 'URGENT'
      ).length,
      totalExpenses: controlledList.reduce(
        (sum, r) => sum + (Number(r.actualCost) || 0),
        0
      ),
    };
  }, [isControlled, stats, controlledList]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  const hasFiltersActive =
    Boolean(searchQuery.trim()) || activeStatus !== 'All' || urgentOnly;
  const propertyExpenses =
    displayStats.expenseSummary?.propertyWiseExpenses || [];
  const flatExpenses = displayStats.expenseSummary?.flatWiseExpenses || [];

  return (
    <View style={styles.screen}>
      <Header
        title="Maintenance"
        subtitle="Repairs, Technicians & Expenses"
        showBack
        onBackPress={handleBack}
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => goTo(STACK_ROUTES.SERVICE_PROVIDERS)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Service Providers"
            >
              <Ionicons name="people-outline" size={18} color={COLORS.primaryNavy} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerAddButton}
              onPress={() => goTo(STACK_ROUTES.ADD_MAINTENANCE)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Add Maintenance Request"
            >
              <Ionicons name="add-outline" size={20} color={COLORS.white} />
              <Text style={styles.headerAddText}>Add</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {loading ? (
        <LoadingIndicator message="Loading maintenance records..." fullScreen />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadMaintenanceDashboard({ isRefresh: true })}
              colors={[COLORS.primaryNavy]}
              tintColor={COLORS.primaryNavy}
            />
          }
        >
          {errorMessage ? (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={COLORS.error}
                style={styles.bannerIcon}
              />
              <Text style={styles.errorBannerText}>{errorMessage}</Text>
            </View>
          ) : null}

          {/* Maintenance Dashboard KPIs */}
          <SectionHeader
            title="Maintenance Overview"
            subtitle="Live SQLite metrics"
            actionLabel="Full History"
            onActionPress={() => goTo(STACK_ROUTES.MAINTENANCE_HISTORY)}
          />

          <View style={styles.statsGrid}>
            <DashboardCard
              title="Total Requests"
              value={String(displayStats.totalRequests)}
              subtitle={`${displayStats.urgentCount} urgent open`}
              iconName="construct-outline"
              iconColor={COLORS.primaryNavy}
              iconBackgroundColor={COLORS.primaryNavySoft}
              style={styles.gridCard}
              onPress={() => {
                setActiveStatus('All');
                setUrgentOnly(false);
              }}
            />
            <DashboardCard
              title="Actual Expenses"
              value={formatINR(displayStats.totalExpenses)}
              subtitle="Recorded repair spend"
              iconName="cash-outline"
              iconColor={COLORS.error}
              iconBackgroundColor={COLORS.errorSoft}
              style={styles.gridCard}
              onPress={() => setShowExpenseBreakdown((prev) => !prev)}
            />
          </View>

          <View style={styles.kpiStrip}>
            <TouchableOpacity
              style={styles.kpiCell}
              onPress={() => {
                setUrgentOnly(false);
                setActiveStatus('Pending');
              }}
              accessibilityRole="button"
              accessibilityLabel="Filter Pending requests"
            >
              <Text style={[styles.kpiValue, { color: COLORS.warning }]}>
                {displayStats.pendingCount}
              </Text>
              <Text style={styles.kpiLabel}>Pending</Text>
            </TouchableOpacity>
            <View style={styles.kpiDivider} />
            <TouchableOpacity
              style={styles.kpiCell}
              onPress={() => {
                setUrgentOnly(false);
                setActiveStatus('In Progress');
              }}
              accessibilityRole="button"
              accessibilityLabel="Filter In Progress requests"
            >
              <Text style={[styles.kpiValue, { color: COLORS.primaryNavy }]}>
                {displayStats.inProgressCount}
              </Text>
              <Text style={styles.kpiLabel}>In Progress</Text>
            </TouchableOpacity>
            <View style={styles.kpiDivider} />
            <TouchableOpacity
              style={styles.kpiCell}
              onPress={() => {
                setUrgentOnly(false);
                setActiveStatus('Completed');
              }}
              accessibilityRole="button"
              accessibilityLabel="Filter Completed requests"
            >
              <Text style={[styles.kpiValue, { color: COLORS.success }]}>
                {displayStats.completedCount}
              </Text>
              <Text style={styles.kpiLabel}>Completed</Text>
            </TouchableOpacity>
            <View style={styles.kpiDivider} />
            <TouchableOpacity
              style={styles.kpiCell}
              onPress={() => {
                setActiveStatus('All');
                setUrgentOnly((prev) => !prev);
              }}
              accessibilityRole="button"
              accessibilityLabel="Toggle Urgent requests filter"
            >
              <Text style={[styles.kpiValue, { color: COLORS.error }]}>
                {displayStats.urgentCount}
              </Text>
              <Text style={styles.kpiLabel}>Urgent</Text>
            </TouchableOpacity>
          </View>

          {/* Actual Maintenance Expense Analytics Card */}
          <View style={styles.expenseCard}>
            <View style={styles.expenseHeaderRow}>
              <Text style={styles.expenseCardTitle}>Actual Maintenance Expenses</Text>
              <TouchableOpacity
                onPress={() => setShowExpenseBreakdown((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel="Toggle property and flat expense breakdown"
              >
                <Text style={styles.breakdownToggle}>
                  {showExpenseBreakdown ? 'Hide Breakdown' : 'Property & Flat Spend'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.expensePeriodRow}>
              <View style={styles.expenseCol}>
                <Text style={styles.expenseMetaLabel}>This Month</Text>
                <Text style={styles.expenseMetaAmount}>
                  {formatINR(displayStats.currentMonthExpenses)}
                </Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.expenseCol}>
                <Text style={styles.expenseMetaLabel}>This Year</Text>
                <Text style={styles.expenseMetaAmount}>
                  {formatINR(displayStats.currentYearExpenses)}
                </Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.expenseCol}>
                <Text style={styles.expenseMetaLabel}>All Time</Text>
                <Text style={styles.expenseMetaAmount}>
                  {formatINR(displayStats.totalExpenses)}
                </Text>
              </View>
            </View>

            {showExpenseBreakdown ? (
              <View style={styles.breakdownWrap}>
                <Text style={styles.breakdownHeading}>Property-Wise Actual Expenses</Text>
                {propertyExpenses.length > 0 ? (
                  propertyExpenses.map((p) => (
                    <View key={p.propertyId} style={styles.breakdownRow}>
                      <Text style={styles.breakdownName}>{p.propertyName}</Text>
                      <Text style={styles.breakdownValue}>
                        {formatINR(p.totalAmount)} ({p.expenseCount})
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.breakdownEmpty}>No actual expenses recorded yet.</Text>
                )}

                {flatExpenses.length > 0 ? (
                  <>
                    <Text style={[styles.breakdownHeading, { marginTop: SPACING.SM }]}>
                      Flat-Wise Actual Expenses
                    </Text>
                    {flatExpenses.map((f) => (
                      <View key={f.flatId} style={styles.breakdownRow}>
                        <Text style={styles.breakdownName}>
                          {f.propertyName} • Flat {f.flatNumber}
                        </Text>
                        <Text style={styles.breakdownValue}>
                          {formatINR(f.totalAmount)}
                        </Text>
                      </View>
                    ))}
                  </>
                ) : null}
              </View>
            ) : null}
          </View>

          <View style={styles.quickActionRow}>
            <CustomButton
              title="New Request"
              variant="primary"
              leftIcon={<Ionicons name="add-outline" size={18} color={COLORS.white} />}
              onPress={() => goTo(STACK_ROUTES.ADD_MAINTENANCE)}
              style={styles.halfBtn}
            />
            <CustomButton
              title="History"
              variant="outlined"
              leftIcon={<Ionicons name="time-outline" size={18} color={COLORS.primaryNavy} />}
              onPress={() => goTo(STACK_ROUTES.MAINTENANCE_HISTORY)}
              style={styles.halfBtn}
            />
          </View>

          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search request, property, flat, tenant, technician..."
            style={styles.searchBar}
          />

          <FilterChipRow
            options={MAINTENANCE_STATUS_FILTERS}
            selectedValue={activeStatus}
            onSelect={setActiveStatus}
            scrollable
            style={styles.filterRow}
          />

          {urgentOnly ? (
            <TouchableOpacity
              style={styles.urgentBanner}
              onPress={() => setUrgentOnly(false)}
              accessibilityRole="button"
              accessibilityLabel="Clear Urgent Priority Filter"
            >
              <Text style={styles.urgentBannerText}>
                Showing URGENT priority requests only • Tap to show all priorities
              </Text>
            </TouchableOpacity>
          ) : null}

          <SectionHeader
            title="Recent Maintenance Requests"
            subtitle={`${displayedRequests.length} ${
              displayedRequests.length === 1 ? 'request' : 'requests'
            }`}
            actionLabel="Technicians"
            onActionPress={() => goTo(STACK_ROUTES.SERVICE_PROVIDERS)}
          />

          {displayedRequests.length > 0 ? (
            displayedRequests.map((item, idx) => (
              <TouchableOpacity
                key={item.id || `maint-${idx}`}
                style={styles.card}
                onPress={() =>
                  goTo(STACK_ROUTES.MAINTENANCE_DETAILS, {
                    maintenanceId: item.id,
                    maintenance: item,
                  })
                }
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Maintenance request ${item.title}`}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardCopy}>
                    <Text style={styles.categoryLabel}>{item.category}</Text>
                    <Text style={styles.requestTitle}>{item.title}</Text>
                    <Text style={styles.metaText}>
                      {item.propertyName}
                      {item.flatNumber ? ` • Flat ${item.flatNumber}` : ''}
                      {item.tenantName ? ` • ${item.tenantName}` : ''}
                    </Text>
                  </View>
                  <View style={styles.badgeStack}>
                    <StatusBadge status={item.priority || 'MEDIUM'} size="sm" />
                    <StatusBadge
                      status={item.status || 'PENDING'}
                      label={item.statusLabel}
                      size="sm"
                    />
                  </View>
                </View>

                <View style={styles.cardBottom}>
                  <View style={styles.leftMetaCol}>
                    <Text style={styles.dateText}>
                      {formatShortDate(item.requestDate)}
                      {item.assignedPerson ? ` • ${item.assignedPerson}` : ''}
                    </Text>
                    {item.attachmentCount > 0 ? (
                      <Text style={styles.photoCountText}>
                        {item.attachmentCount} photo
                        {item.attachmentCount === 1 ? '' : 's'}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.costRight}>
                    <Text style={styles.costText}>
                      {item.actualCost > 0
                        ? formatINR(item.actualCost)
                        : formatINR(item.estimatedCost || 0)}
                    </Text>
                    <Text style={styles.costHint}>
                      {item.actualCost > 0 ? 'Actual' : 'Est.'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          ) : (
            <EmptyState
              iconName={hasFiltersActive ? 'search' : 'construct-outline'}
              title={
                hasFiltersActive
                  ? 'No matching maintenance requests'
                  : 'No maintenance requests yet'
              }
              description={
                hasFiltersActive
                  ? 'Try adjusting your status, urgent filter, or search text.'
                  : 'Log repair issues for your properties and flats, assign service providers, attach photos, and track actual maintenance costs.'
              }
              actionLabel={
                hasFiltersActive ? 'Reset Filters' : 'Add Maintenance Request'
              }
              onActionPress={() => {
                if (hasFiltersActive) {
                  setSearchQuery('');
                  setActiveStatus('All');
                  setUrgentOnly(false);
                } else {
                  goTo(STACK_ROUTES.ADD_MAINTENANCE);
                }
              }}
            />
          )}
        </ScrollView>
      )}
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
    gap: SPACING.SM,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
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
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  kpiStrip: {
    ...COMPONENT_STYLES.whiteCard,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
  },
  kpiDivider: {
    width: 1,
    height: 26,
    backgroundColor: COLORS.divider,
  },
  kpiValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 16,
  },
  kpiLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  expenseCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  expenseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  expenseCardTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  breakdownToggle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  expensePeriodRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expenseCol: {
    flex: 1,
    alignItems: 'center',
  },
  expenseMetaLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
  },
  expenseMetaAmount: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
    color: COLORS.primaryNavy,
    marginTop: 2,
  },
  breakdownWrap: {
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    marginTop: SPACING.MD,
    paddingTop: SPACING.SM,
  },
  breakdownHeading: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: SPACING.XS,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  breakdownName: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    flex: 1,
  },
  breakdownValue: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  breakdownEmpty: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  halfBtn: {
    flex: 1,
  },
  searchBar: {
    marginBottom: SPACING.MD,
  },
  filterRow: {
    marginBottom: SPACING.MD,
  },
  urgentBanner: {
    backgroundColor: COLORS.errorSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: SPACING.SM,
    marginBottom: SPACING.LG,
    alignItems: 'center',
  },
  urgentBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '700',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
    gap: SPACING.SM,
  },
  cardCopy: {
    flex: 1,
  },
  badgeStack: {
    alignItems: 'flex-end',
    gap: 4,
  },
  categoryLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  requestTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  metaText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.SM,
  },
  leftMetaCol: {
    flex: 1,
    paddingRight: SPACING.SM,
  },
  dateText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  photoCountText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '600',
    marginTop: 2,
  },
  costRight: {
    alignItems: 'flex-end',
  },
  costText: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  costHint: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
  },
});
