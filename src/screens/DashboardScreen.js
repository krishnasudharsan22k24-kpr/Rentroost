import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  DashboardCard,
  EmptyState,
  Header,
  SectionHeader,
  StatusBadge,
} from '../components';
import { APP_DISPLAY_NAME, CURRENCY } from '../constants/appConfig';
import {
  getPropertyStatistics,
  getRentStatistics,
  getTenantStatistics,
  getUnreadNotificationCount,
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
import {
  calculateCollectionRate,
  createEmptyDashboardData,
  formatFullDate,
  formatINR,
  formatMonthYear,
  formatShortDate,
} from '../utils/formatters';

const BAR_TRACK_HEIGHT = 96;

/**
 * Main RentRoost landlord landing dashboard.
 * Structured to accept SQLite-backed summary data in upcoming milestones
 * while displaying honest zero-values and empty states before DB integration.
 */
export default function DashboardScreen({ navigation, dashboardData }) {
  const [showRemindersNotice, setShowRemindersNotice] = useState(false);
  const [portfolioSummary, setPortfolioSummary] = useState({
    totalProperties: 0,
    totalFlats: 0,
    occupiedFlats: 0,
    vacantFlats: 0,
    activeTenants: 0,
    occupancyPercentage: 0,
    expectedRent: 0,
    collectedRent: 0,
    pendingRent: 0,
    overdueCount: 0,
    unreadNotifications: 0,
    upcomingPayments: [],
    recentTransactions: [],
    monthlyCollections: [],
  });

  const today = useMemo(() => new Date(), []);
  const currentDateLabel = useMemo(() => formatFullDate(today), [today]);
  const currentMonthLabel = useMemo(() => formatMonthYear(today), [today]);

  const loadPortfolioSummary = useCallback(async () => {
    if (dashboardData) return;
    try {
      const [propSummary, tenantSummary, rentStats, unreadCount] = await Promise.all([
        getPropertyStatistics(),
        getTenantStatistics(),
        getRentStatistics(),
        getUnreadNotificationCount().catch(() => 0),
      ]);
      setPortfolioSummary({
        totalProperties: propSummary.totalProperties,
        totalFlats: propSummary.totalFlats,
        occupiedFlats: propSummary.occupiedFlats,
        vacantFlats: propSummary.vacantFlats,
        activeTenants: tenantSummary.activeTenants,
        occupancyPercentage: propSummary.occupancyPercentage,
        expectedRent: rentStats.monthSummary?.expectedRent || 0,
        collectedRent: rentStats.monthSummary?.collectedRent || 0,
        pendingRent: rentStats.monthSummary?.outstandingRent || 0,
        overdueCount: rentStats.monthSummary?.overdueCount || 0,
        unreadNotifications: Number(unreadCount) || 0,
        upcomingPayments: rentStats.upcomingPayments || [],
        recentTransactions: rentStats.recentTransactions || [],
        monthlyCollections: rentStats.monthlyCollections || [],
      });
    } catch {
      // Preserve zero-state summary gracefully if read fails
    }
  }, [dashboardData]);

  useEffect(() => {
    loadPortfolioSummary();
  }, [loadPortfolioSummary]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadPortfolioSummary();
    });
    return unsubscribe;
  }, [navigation, loadPortfolioSummary]);

  const data = useMemo(() => {
    if (dashboardData) {
      return dashboardData;
    }
    const emptyBase = createEmptyDashboardData(today);
    return {
      ...emptyBase,
      stats: {
        ...emptyBase.stats,
        totalProperties: portfolioSummary.totalProperties,
        totalFlats: portfolioSummary.totalFlats,
        occupiedFlats: portfolioSummary.occupiedFlats,
        vacantFlats: portfolioSummary.vacantFlats,
        activeTenants: portfolioSummary.activeTenants,
        expectedRent: portfolioSummary.expectedRent || 0,
        collectedRent: portfolioSummary.collectedRent || 0,
        pendingRent: portfolioSummary.pendingRent || 0,
      },
      upcomingPayments: portfolioSummary.upcomingPayments || [],
      recentTransactions: portfolioSummary.recentTransactions || [],
      monthlyCollections:
        portfolioSummary.monthlyCollections?.length > 0
          ? portfolioSummary.monthlyCollections
          : emptyBase.monthlyCollections,
    };
  }, [dashboardData, today, portfolioSummary]);

  const { stats, upcomingPayments, recentTransactions, monthlyCollections } = data;
  const totalFlatsCount = Math.max(0, Number(stats.totalFlats) || 0);
  const occupiedFlatsCount = Math.max(0, Number(stats.occupiedFlats) || 0);
  const vacantFlatsCount =
    stats.vacantFlats !== undefined
      ? Math.max(0, Number(stats.vacantFlats) || 0)
      : Math.max(0, totalFlatsCount - occupiedFlatsCount);
  const unitOccupancyPercent =
    totalFlatsCount > 0
      ? Math.round((occupiedFlatsCount / totalFlatsCount) * 100)
      : 0;
  const collectionPercent = calculateCollectionRate(stats.collectedRent, stats.expectedRent);
  const maxChartAmount = monthlyCollections.reduce(
    (max, item) => (item.amount > max ? item.amount : max),
    0
  );
  const hasChartActivity = maxChartActivityCheck(monthlyCollections);

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  return (
    <View style={styles.screen}>
      {/* SECTION 1: TOP BRAND HEADER WITH NOTIFICATIONS & PROFILE ACTION */}
      <Header
        title={APP_DISPLAY_NAME}
        subtitle={currentDateLabel}
        rightAction={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.iconActionButton}
              onPress={() => setShowRemindersNotice((prev) => !prev)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Toggle rent reminders summary"
            >
              <Ionicons
                name="notifications-outline"
                size={21}
                color={COLORS.primaryNavy}
              />
              {portfolioSummary.unreadNotifications > 0 ? (
                <View style={styles.bellBadgeDot} />
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.iconActionButton, styles.profileButton]}
              onPress={() => goTo(STACK_ROUTES.SETTINGS)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Open Settings and Profile"
            >
              <Ionicons
                name="person-circle-outline"
                size={23}
                color={COLORS.primaryNavy}
              />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Optional Interactive Reminders Drawer Card */}
        {showRemindersNotice ? (
          <View style={styles.noticeCard}>
            <View style={styles.noticeHeader}>
              <View style={styles.noticeTitleRow}>
                <Ionicons
                  name="notifications-outline"
                  size={18}
                  color={COLORS.primaryNavy}
                  style={styles.noticeIcon}
                />
                <Text style={styles.noticeTitle}>Rent Reminders</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowRemindersNotice(false)}
                accessibilityRole="button"
                accessibilityLabel="Dismiss reminders notice"
              >
                <Text style={styles.noticeDismiss}>Close</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.noticeBody}>
              {portfolioSummary.overdueCount > 0
                ? `${portfolioSummary.overdueCount} overdue rent record(s) require follow-up (${formatINR(stats.pendingRent)} pending this month).`
                : stats.pendingRent > 0
                ? `${formatINR(stats.pendingRent)} pending collection for ${currentMonthLabel}.`
                : 'No rent reminders scheduled yet. Configure reminder preferences in Settings once properties and tenants are added.'}
            </Text>
            <View style={styles.noticeActionsRow}>
              <TouchableOpacity
                style={styles.noticeLinkBtn}
                onPress={() => goTo(STACK_ROUTES.NOTIFICATION_HISTORY)}
                accessibilityRole="button"
                accessibilityLabel="Open Notification History"
              >
                <Text style={styles.noticeLinkText}>
                  Notification History
                  {portfolioSummary.unreadNotifications > 0
                    ? ` (${portfolioSummary.unreadNotifications})`
                    : ''}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.noticeLinkBtn}
                onPress={() => goTo(STACK_ROUTES.NOTIFICATION_SETTINGS)}
                accessibilityRole="button"
                accessibilityLabel="Open Reminder Settings"
              >
                <Text style={styles.noticeLinkSecondary}>Reminder Settings</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Welcome Banner */}
        <View style={styles.welcomeBanner}>
          <View style={styles.welcomeTopRow}>
            <View style={styles.brandTag}>
              <View style={styles.brandTagDot} />
              <Text style={styles.brandTagText}>
                {APP_DISPLAY_NAME.toUpperCase()} • {CURRENCY.symbol} {CURRENCY.code}
              </Text>
            </View>
            <Text style={styles.monthTag}>{currentMonthLabel}</Text>
          </View>

          <Text style={styles.welcomeTitle}>Welcome back!</Text>
          <Text style={styles.welcomeSubtitle}>
            Here&apos;s your property overview.
          </Text>
        </View>

        {/* SECTION 2: QUICK STATISTICS */}
        <SectionHeader
          title="Portfolio Overview"
          subtitle={`Summary for ${currentMonthLabel}`}
        />

        <View style={styles.statsGrid}>
          <DashboardCard
            title="Total Properties"
            value={String(stats.totalProperties)}
            subtitle={
              totalFlatsCount > 0
                ? `${totalFlatsCount} total ${totalFlatsCount === 1 ? 'flat' : 'flats'}`
                : 'Buildings added'
            }
            iconName="business-outline"
            iconColor={COLORS.primaryNavy}
            iconBackgroundColor={COLORS.primaryNavySoft}
            style={styles.gridCard}
            onPress={() => goTo(TAB_ROUTES.PROPERTIES)}
          />
          <DashboardCard
            title="Total Tenants"
            value={String(stats.activeTenants)}
            subtitle="Active tenants"
            iconName="people-outline"
            iconColor={COLORS.secondaryEmerald}
            iconBackgroundColor={COLORS.secondaryEmeraldSoft}
            style={styles.gridCard}
            onPress={() => goTo(TAB_ROUTES.TENANTS)}
          />
        </View>

        <View style={styles.statsGrid}>
          <DashboardCard
            title="Expected Rent"
            value={formatINR(stats.expectedRent)}
            subtitle="Monthly target"
            iconName="wallet-outline"
            iconColor={COLORS.primaryNavy}
            iconBackgroundColor={COLORS.primaryNavySoft}
            style={styles.gridCard}
            onPress={() => goTo(TAB_ROUTES.PAYMENTS)}
          />
          <DashboardCard
            title="Collected Rent"
            value={formatINR(stats.collectedRent)}
            subtitle="Received this month"
            iconName="cash-outline"
            iconColor={COLORS.success}
            iconBackgroundColor={COLORS.successSoft}
            style={styles.gridCard}
            onPress={() => goTo(TAB_ROUTES.PAYMENTS)}
          />
        </View>

        <DashboardCard
          title="Pending Rent"
          value={formatINR(stats.pendingRent)}
          subtitle="Remaining balance for this month"
          iconName="time-outline"
          iconColor={COLORS.warning}
          iconBackgroundColor={COLORS.warningSoft}
          accentColor={COLORS.warning}
          onPress={() => goTo(TAB_ROUTES.PAYMENTS)}
        />

        {/* Unit Occupancy Snapshot (Properties & Flats from SQLite) */}
        <TouchableOpacity
          style={styles.unitCard}
          onPress={() => goTo(TAB_ROUTES.PROPERTIES)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Unit occupancy: ${totalFlatsCount} total flats, ${occupiedFlatsCount} occupied flats, ${vacantFlatsCount} vacant flats`}
        >
          <View style={styles.unitHeaderRow}>
            <View style={styles.unitTitleRow}>
              <Ionicons
                name="layers-outline"
                size={16}
                color={COLORS.primaryNavy}
                style={styles.unitIcon}
              />
              <Text style={styles.unitTitle}>Units & Occupancy</Text>
            </View>
            <Text style={styles.unitPercentText}>{unitOccupancyPercent}% occupied</Text>
          </View>

          <View style={styles.unitStatsRow}>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Total Flats</Text>
              <Text style={styles.breakdownAmount}>{totalFlatsCount}</Text>
            </View>
            <View style={styles.breakdownDivider} />
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Occupied Flats</Text>
              <Text style={[styles.breakdownAmount, styles.collectedText]}>
                {occupiedFlatsCount}
              </Text>
            </View>
            <View style={styles.breakdownDivider} />
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Vacant Flats</Text>
              <Text style={[styles.breakdownAmount, styles.pendingText]}>
                {vacantFlatsCount}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* SECTION 3: RENT COLLECTION OVERVIEW */}
        <SectionHeader
          title="Rent Collection Overview"
          subtitle={currentMonthLabel}
        />
        <View style={styles.card}>
          <View style={styles.progressHeader}>
            <View>
              <Text style={styles.progressLabel}>Collection Progress</Text>
              <Text style={styles.progressValue}>{collectionPercent}% collected</Text>
            </View>
            <StatusBadge
              status={
                collectionPercent >= 100
                  ? 'Paid'
                  : collectionPercent > 0
                  ? 'In Progress'
                  : 'Pending'
              }
              label={`${collectionPercent}%`}
              size="sm"
            />
          </View>

          <View
            style={styles.progressTrack}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: collectionPercent }}
          >
            <View
              style={[
                styles.progressFill,
                { width: `${collectionPercent}%` },
              ]}
            />
          </View>

          <View style={styles.collectionBreakdown}>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Expected</Text>
              <Text style={styles.breakdownAmount}>{formatINR(stats.expectedRent)}</Text>
            </View>
            <View style={styles.breakdownDivider} />
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Collected</Text>
              <Text style={[styles.breakdownAmount, styles.collectedText]}>
                {formatINR(stats.collectedRent)}
              </Text>
            </View>
            <View style={styles.breakdownDivider} />
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Pending</Text>
              <Text style={[styles.breakdownAmount, styles.pendingText]}>
                {formatINR(stats.pendingRent)}
              </Text>
            </View>
          </View>
        </View>

        {/* SECTION 6: QUICK ACTIONS */}
        <SectionHeader
          title="Quick Actions"
          subtitle="Common landlord tasks"
          actionLabel="Agreements"
          onActionPress={() => goTo(STACK_ROUTES.AGREEMENTS)}
        />
        <View style={styles.quickActionsGrid}>
          <View style={styles.quickActionsRow}>
            <CustomButton
              title="Add Property"
              variant="primary"
              leftIcon={<Ionicons name="add-circle-outline" size={18} color={COLORS.white} />}
              onPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
              style={styles.quickActionButton}
              textStyle={styles.quickActionText}
            />
            <CustomButton
              title="Add Tenant"
              variant="secondary"
              leftIcon={<Ionicons name="person-add-outline" size={18} color={COLORS.white} />}
              onPress={() => goTo(STACK_ROUTES.ADD_TENANT)}
              style={styles.quickActionButton}
              textStyle={styles.quickActionText}
            />
          </View>

          <View style={[styles.quickActionsRow, styles.quickActionsSecondRow]}>
            <CustomButton
              title="Record Payment"
              variant="outlined"
              leftIcon={<Ionicons name="wallet-outline" size={18} color={COLORS.primaryNavy} />}
              onPress={() => goTo(STACK_ROUTES.RECORD_PAYMENT)}
              style={styles.quickActionButton}
              textStyle={styles.quickActionText}
            />
            <CustomButton
              title="Maintenance Request"
              variant="outlined"
              leftIcon={<Ionicons name="construct-outline" size={18} color={COLORS.primaryNavy} />}
              onPress={() => goTo(STACK_ROUTES.MAINTENANCE)}
              style={styles.quickActionButton}
              textStyle={styles.quickActionText}
            />
          </View>
        </View>

        {/* SECTION 4: UPCOMING PAYMENTS */}
        <SectionHeader
          title="Upcoming Payments"
          subtitle="Scheduled monthly dues"
          actionLabel="View All"
          onActionPress={() => goTo(TAB_ROUTES.PAYMENTS)}
        />
        {upcomingPayments.length > 0 ? (
          <View style={styles.card}>
            {upcomingPayments.map((item, idx) => (
              <TouchableOpacity
                key={item.id || `upcoming-${idx}`}
                style={[
                  styles.listRow,
                  idx < upcomingPayments.length - 1 ? styles.listRowBorder : null,
                ]}
                onPress={() =>
                  goTo(STACK_ROUTES.PAYMENT_DETAILS, {
                    rentRecordId: item.rentRecordId || item.id,
                  })
                }
                activeOpacity={0.75}
              >
                <View style={styles.listPrimary}>
                  <Text style={styles.listTitle}>{item.tenantName}</Text>
                  <Text style={styles.listMeta}>
                    {item.propertyName} • Flat {item.flatNumber}
                  </Text>
                  <Text style={styles.listSubmeta}>Due {formatShortDate(item.dueDate)}</Text>
                </View>
                <View style={styles.listRight}>
                  <Text style={styles.listAmount}>{formatINR(item.amount)}</Text>
                  <StatusBadge status={item.status || 'Pending'} size="sm" />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="calendar-outline"
            title="No upcoming payments"
            description="Your financial activity will appear here once you start recording rent payments."
            actionLabel="Go to Payments"
            onActionPress={() => goTo(TAB_ROUTES.PAYMENTS)}
            style={styles.sectionGap}
          />
        )}

        {/* SECTION 5: RECENT TRANSACTIONS */}
        <SectionHeader
          title="Recent Transactions"
          subtitle="Latest rent receipts"
          actionLabel="View All"
          onActionPress={() => goTo(TAB_ROUTES.PAYMENTS)}
        />
        {recentTransactions.length > 0 ? (
          <View style={styles.card}>
            {recentTransactions.map((tx, idx) => (
              <TouchableOpacity
                key={tx.id || `tx-${idx}`}
                style={[
                  styles.listRow,
                  idx < recentTransactions.length - 1 ? styles.listRowBorder : null,
                ]}
                onPress={() =>
                  goTo(STACK_ROUTES.PAYMENT_DETAILS, {
                    transactionId: tx.transactionId || tx.id,
                    rentRecordId: tx.rentRecordId || tx.paymentId,
                  })
                }
                activeOpacity={0.75}
              >
                <View style={styles.listPrimary}>
                  <Text style={styles.listTitle}>{tx.tenantName}</Text>
                  <Text style={styles.listMeta}>
                    {formatShortDate(tx.paymentDate)} • {tx.paymentMethod || 'UPI'}
                  </Text>
                </View>
                <View style={styles.listRight}>
                  <Text style={styles.listAmount}>{formatINR(tx.amount)}</Text>
                  <StatusBadge status={tx.status || 'Paid'} size="sm" />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="receipt-outline"
            title="No recent transactions"
            description="Your financial activity will appear here once you start recording rent payments."
            actionLabel="View Payments"
            onActionPress={() => goTo(TAB_ROUTES.PAYMENTS)}
            style={styles.sectionGap}
          />
        )}

        {/* SECTION 7: MONTHLY COLLECTION CHART (LAST 6 MONTHS) */}
        <SectionHeader
          title="Monthly Collection"
          subtitle="Last 6 months overview"
          actionLabel="Reports"
          onActionPress={() => goTo(TAB_ROUTES.REPORTS)}
        />
        <View style={styles.card}>
          <View style={styles.chartColumns}>
            {monthlyCollections.map((bucket) => {
              const fillRatio =
                maxChartAmount > 0 ? Math.max(0.08, bucket.amount / maxChartAmount) : 0;
              const fillHeight = Math.round(fillRatio * BAR_TRACK_HEIGHT);

              return (
                <View key={bucket.key} style={styles.chartColumn}>
                  <Text style={styles.chartValueLabel} numberOfLines={1}>
                    {formatINR(bucket.amount)}
                  </Text>

                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        bucket.amount > 0
                          ? { height: fillHeight }
                          : styles.barZeroBaseline,
                      ]}
                    />
                  </View>

                  <Text style={styles.chartMonthLabel}>{bucket.label}</Text>
                </View>
              );
            })}
          </View>

          {!hasChartActivity ? (
            <View style={styles.chartEmptyNote}>
              <Ionicons
                name="stats-chart-outline"
                size={18}
                color={COLORS.secondaryText}
                style={styles.chartEmptyIcon}
              />
              <Text style={styles.chartEmptyText}>
                Your financial activity will appear here once you start recording rent
                payments.
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function maxChartActivityCheck(buckets = []) {
  return buckets.some((item) => Number(item.amount) > 0);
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
  iconActionButton: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileButton: {
    backgroundColor: COLORS.primaryNavySoft,
    borderColor: COLORS.primaryNavySoft,
  },
  noticeCard: {
    ...COMPONENT_STYLES.whiteCard,
    borderColor: COLORS.primaryNavySoft,
    backgroundColor: COLORS.surfaceAlt,
    marginBottom: SPACING.LG,
  },
  noticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.XS,
  },
  noticeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  noticeIcon: {
    marginRight: SPACING.XS + 2,
  },
  noticeTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  noticeDismiss: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  noticeBody: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  bellBadgeDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondaryEmerald,
    borderWidth: 1,
    borderColor: COLORS.white,
  },
  noticeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.LG,
    marginTop: SPACING.SM,
  },
  noticeLinkBtn: {
    paddingVertical: 2,
  },
  noticeLinkText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  noticeLinkSecondary: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  welcomeBanner: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XXL,
    ...SHADOWS.propertyCard,
  },
  welcomeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  brandTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: SPACING.SM + 2,
    paddingVertical: SPACING.XS,
    borderRadius: RADIUS.pill,
  },
  brandTagDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondaryEmerald,
    marginRight: SPACING.XS + 2,
  },
  brandTagText: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
  },
  monthTag: {
    ...TYPOGRAPHY.caption,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  welcomeTitle: {
    ...TYPOGRAPHY.mainHeading,
    color: COLORS.white,
    marginBottom: SPACING.XS,
  },
  welcomeSubtitle: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  unitCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  unitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  unitTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unitIcon: {
    marginRight: SPACING.XS + 2,
  },
  unitTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  unitPercentText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  unitStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.MD,
    paddingHorizontal: SPACING.SM,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  sectionGap: {
    marginBottom: SPACING.XXL,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  progressLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  progressValue: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
    marginTop: 2,
  },
  progressTrack: {
    height: 10,
    backgroundColor: COLORS.divider,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginBottom: SPACING.LG,
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.secondaryEmerald,
    borderRadius: RADIUS.pill,
  },
  collectionBreakdown: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.MD,
    paddingHorizontal: SPACING.SM,
  },
  breakdownItem: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.border,
  },
  breakdownLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  breakdownAmount: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  collectedText: {
    color: COLORS.success,
  },
  pendingText: {
    color: COLORS.warning,
  },
  quickActionsGrid: {
    marginBottom: SPACING.XXL,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  quickActionsSecondRow: {
    marginTop: SPACING.MD,
  },
  quickActionButton: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: SPACING.MD,
  },
  quickActionText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.MD,
    gap: SPACING.MD,
  },
  listRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  listPrimary: {
    flex: 1,
  },
  listTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    marginBottom: 2,
  },
  listMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  listSubmeta: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.mutedText,
    marginTop: 2,
  },
  listRight: {
    alignItems: 'flex-end',
    gap: SPACING.XS,
  },
  listAmount: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  chartColumns: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.SM,
  },
  chartColumn: {
    flex: 1,
    alignItems: 'center',
  },
  chartValueLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    fontVariant: ['tabular-nums'],
    marginBottom: SPACING.XS,
  },
  barTrack: {
    width: '65%',
    maxWidth: 28,
    height: BAR_TRACK_HEIGHT,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.small,
    borderWidth: 1,
    borderColor: COLORS.divider,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    marginBottom: SPACING.SM,
  },
  barFill: {
    width: '100%',
    backgroundColor: COLORS.secondaryEmerald,
    borderRadius: RADIUS.small,
  },
  barZeroBaseline: {
    height: 4,
    backgroundColor: COLORS.border,
  },
  chartMonthLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  chartEmptyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    marginTop: SPACING.LG,
  },
  chartEmptyIcon: {
    marginRight: SPACING.SM,
  },
  chartEmptyText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
  },
});
