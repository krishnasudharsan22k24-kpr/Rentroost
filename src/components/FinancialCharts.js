import { StyleSheet, Text, View } from 'react-native';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

function getBarHeightPx(value, maxValue, maxHeight = 96) {
  const num = Math.max(0, Number(value) || 0);
  if (maxValue <= 0 || num <= 0) return 0;
  return Math.max(6, Math.round((num / maxValue) * maxHeight));
}

function getPercentWidth(value, maxValue) {
  const num = Math.max(0, Number(value) || 0);
  if (maxValue <= 0 || num <= 0) return '0%';
  return `${Math.min(100, Math.max(4, Math.round((num / maxValue) * 100)))}%`;
}

/**
 * Displays all 6 RentRoost financial visualizations using native RN views
 * with INR formatting, legends, and honest empty states when no data exists.
 */
export default function FinancialCharts({
  monthlyTrend = [],
  propertyAnalytics = [],
  expenseCategories = [],
  summary = {},
}) {
  const recentTrend = Array.isArray(monthlyTrend) ? monthlyTrend.slice(-6) : [];
  const maxIncome = recentTrend.reduce(
    (m, b) => Math.max(m, Number(b.rentCollected) || 0),
    0
  );
  const maxExpense = recentTrend.reduce(
    (m, b) => Math.max(m, Number(b.maintenanceExpenses) || 0),
    0
  );
  const maxComparison = Math.max(maxIncome, maxExpense);

  const propCompareList = Array.isArray(propertyAnalytics)
    ? propertyAnalytics.slice(0, 8)
    : [];
  const maxPropIncome = propCompareList.reduce(
    (m, p) => Math.max(m, Number(p.rentCollected) || 0, Number(p.expectedRent) || 0),
    0
  );

  const categoriesList = Array.isArray(expenseCategories)
    ? expenseCategories
    : [];
  const totalCategorySpend = categoriesList.reduce(
    (sum, c) => sum + (Number(c.totalAmount) || 0),
    0
  );

  const paidCount = Number(summary.fullyPaidCount) || 0;
  const partialCount = Number(summary.partiallyPaidCount) || 0;
  const unpaidOnlyCount = Math.max(
    0,
    (Number(summary.unpaidCount) || 0) - (Number(summary.overdueCount) || 0)
  );
  const overdueCount = Number(summary.overdueCount) || 0;
  const totalStatusCount = paidCount + partialCount + unpaidOnlyCount + overdueCount;

  return (
    <View>
      {/* 1. Monthly Rental Income Trend */}
      <View style={styles.card}>
        <View style={styles.chartHeader}>
          <Text style={styles.chartTitle}>1. Monthly Rental Income Trend</Text>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.secondaryEmerald }]} />
            <Text style={styles.legendText}>Collected (INR)</Text>
          </View>
        </View>
        {maxIncome > 0 && recentTrend.length > 0 ? (
          <View style={styles.colsRow}>
            {recentTrend.map((b) => (
              <View key={`inc-${b.billingMonth}`} style={styles.colItem}>
                <Text style={styles.colVal} numberOfLines={1}>
                  {formatINR(b.rentCollected)}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        backgroundColor: COLORS.secondaryEmerald,
                        height: getBarHeightPx(b.rentCollected, maxIncome),
                      },
                    ]}
                  />
                </View>
                <Text style={styles.colLabel}>{b.label}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyChart}>
            No rent payment transactions recorded in this window.
          </Text>
        )}
      </View>

      {/* 2. Monthly Maintenance Expense Trend */}
      <View style={styles.card}>
        <View style={styles.chartHeader}>
          <Text style={styles.chartTitle}>2. Monthly Maintenance Expense Trend</Text>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.error }]} />
            <Text style={styles.legendText}>Actual Spend</Text>
          </View>
        </View>
        {maxExpense > 0 && recentTrend.length > 0 ? (
          <View style={styles.colsRow}>
            {recentTrend.map((b) => (
              <View key={`exp-${b.billingMonth}`} style={styles.colItem}>
                <Text style={styles.colVal} numberOfLines={1}>
                  {formatINR(b.maintenanceExpenses)}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        backgroundColor: COLORS.error,
                        height: getBarHeightPx(b.maintenanceExpenses, maxExpense),
                      },
                    ]}
                  />
                </View>
                <Text style={styles.colLabel}>{b.label}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyChart}>
            No actual maintenance expenses recorded in this window.
          </Text>
        )}
      </View>

      {/* 3. Income vs Expenses Comparison */}
      <View style={styles.card}>
        <View style={styles.chartHeader}>
          <Text style={styles.chartTitle}>3. Income vs Expenses Comparison</Text>
        </View>
        <View style={styles.multiLegendRow}>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.primaryNavy }]} />
            <Text style={styles.legendText}>Rent Collected</Text>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.error }]} />
            <Text style={styles.legendText}>Maintenance Expenses</Text>
          </View>
        </View>
        {maxComparison > 0 && recentTrend.length > 0 ? (
          <View style={styles.colsRow}>
            {recentTrend.map((b) => (
              <View key={`cmp-${b.billingMonth}`} style={styles.colItem}>
                <View style={styles.pairedTracks}>
                  <View style={styles.thinTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          backgroundColor: COLORS.primaryNavy,
                          height: getBarHeightPx(b.rentCollected, maxComparison, 88),
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.thinTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          backgroundColor: COLORS.error,
                          height: getBarHeightPx(b.maintenanceExpenses, maxComparison, 88),
                        },
                      ]}
                    />
                  </View>
                </View>
                <Text style={styles.colLabel}>{b.label}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyChart}>
            Add rent payments or maintenance expenses to compare inflows and outflows.
          </Text>
        )}
      </View>

      {/* 4. Property-wise Rental Income Comparison */}
      <View style={styles.card}>
        <Text style={styles.chartTitle}>4. Property-Wise Rental Income</Text>
        {propCompareList.length > 0 && maxPropIncome > 0 ? (
          <View style={styles.hBarList}>
            {propCompareList.map((prop) => (
              <View key={prop.propertyId} style={styles.hBarRow}>
                <View style={styles.hBarLabelRow}>
                  <Text style={styles.hBarName} numberOfLines={1}>
                    {prop.propertyName}
                  </Text>
                  <Text style={styles.hBarValue}>
                    {formatINR(prop.rentCollected)} collected
                  </Text>
                </View>
                <View style={styles.hTrack}>
                  <View
                    style={[
                      styles.hFill,
                      {
                        backgroundColor: COLORS.secondaryEmerald,
                        width: getPercentWidth(prop.rentCollected, maxPropIncome),
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.emptyChart}>
            No property rent collection figures available for this period.
          </Text>
        )}
      </View>

      {/* 5. Expense Category Breakdown */}
      <View style={styles.card}>
        <Text style={styles.chartTitle}>5. Expense Category Breakdown</Text>
        {categoriesList.length > 0 && totalCategorySpend > 0 ? (
          <View style={styles.hBarList}>
            {categoriesList.map((cat) => {
              const pct = Math.round((cat.totalAmount / totalCategorySpend) * 100);
              return (
                <View key={cat.category} style={styles.hBarRow}>
                  <View style={styles.hBarLabelRow}>
                    <Text style={styles.hBarName}>{cat.category}</Text>
                    <Text style={styles.hBarValue}>
                      {formatINR(cat.totalAmount)} ({pct}%)
                    </Text>
                  </View>
                  <View style={styles.hTrack}>
                    <View
                      style={[
                        styles.hFill,
                        {
                          backgroundColor: COLORS.warning,
                          width: getPercentWidth(cat.totalAmount, totalCategorySpend),
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.emptyChart}>
            No categorized maintenance expenses in this period.
          </Text>
        )}
      </View>

      {/* 6. Rent Collection Status Breakdown */}
      <View style={styles.card}>
        <Text style={styles.chartTitle}>6. Rent Collection Status Breakdown</Text>
        {totalStatusCount > 0 ? (
          <>
            <View style={styles.stackedTrack}>
              {paidCount > 0 ? (
                <View
                  style={{
                    flex: paidCount,
                    backgroundColor: COLORS.success,
                  }}
                />
              ) : null}
              {partialCount > 0 ? (
                <View
                  style={{
                    flex: partialCount,
                    backgroundColor: COLORS.warning,
                  }}
                />
              ) : null}
              {unpaidOnlyCount > 0 ? (
                <View
                  style={{
                    flex: unpaidOnlyCount,
                    backgroundColor: COLORS.mutedText,
                  }}
                />
              ) : null}
              {overdueCount > 0 ? (
                <View
                  style={{
                    flex: overdueCount,
                    backgroundColor: COLORS.error,
                  }}
                />
              ) : null}
            </View>
            <View style={styles.statusGrid}>
              <Text style={[styles.statusStat, { color: COLORS.success }]}>
                Paid: {paidCount}
              </Text>
              <Text style={[styles.statusStat, { color: COLORS.warning }]}>
                Partial: {partialCount}
              </Text>
              <Text style={[styles.statusStat, { color: COLORS.secondaryText }]}>
                Unpaid: {unpaidOnlyCount}
              </Text>
              <Text style={[styles.statusStat, { color: COLORS.error }]}>
                Overdue: {overdueCount}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.emptyChart}>
            No monthly rent records due within the selected period.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  chartTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.SM,
  },
  multiLegendRow: {
    flexDirection: 'row',
    gap: SPACING.LG,
    marginBottom: SPACING.MD,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
  },
  legendText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
  },
  colsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.XS,
  },
  colItem: {
    flex: 1,
    alignItems: 'center',
  },
  colVal: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    marginBottom: 4,
  },
  barTrack: {
    width: '68%',
    maxWidth: 28,
    height: 98,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.small,
    borderWidth: 1,
    borderColor: COLORS.divider,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    marginBottom: 4,
  },
  pairedTracks: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 92,
    marginBottom: 4,
  },
  thinTrack: {
    width: 11,
    height: 90,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 4,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 3,
  },
  colLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  hBarList: {
    gap: SPACING.MD,
  },
  hBarRow: {
    gap: 4,
  },
  hBarLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.SM,
  },
  hBarName: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  hBarValue: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  hTrack: {
    width: '100%',
    height: 10,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceAlt,
    overflow: 'hidden',
  },
  hFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  stackedTrack: {
    flexDirection: 'row',
    height: 14,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceAlt,
    marginBottom: SPACING.MD,
  },
  statusGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.SM,
  },
  statusStat: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  emptyChart: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    paddingVertical: SPACING.SM,
  },
});
