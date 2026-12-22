import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  DashboardCard,
  EmptyState,
  FilterChipRow,
  Header,
  SectionHeader,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, getLastSixMonths } from '../utils/formatters';

const MONTH_FILTERS = ['All', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEAR_FILTERS = ['2026', '2025'];

/**
 * Financial analytics tab screen displaying zero-state income, expense,
 * property breakdown, chart placeholder, and PDF export placeholder.
 */
export default function ReportsScreen({ navigation, route, reportData }) {
  const [selectedMonth, setSelectedMonth] = useState('All');
  const [selectedYear, setSelectedYear] = useState('2026');
  const [selectedProperty, setSelectedProperty] = useState('All Properties');
  const [pdfNotice, setPdfNotice] = useState(false);

  const sixMonths = useMemo(() => getLastSixMonths(new Date()), []);
  const propertyOptions = useMemo(() => {
    const incoming = route?.params?.properties || reportData?.properties || [];
    return ['All Properties', ...incoming.map((p) => p.name).filter(Boolean)];
  }, [route?.params?.properties, reportData?.properties]);

  const metrics = reportData?.metrics || {
    monthlyIncome: 0,
    yearlyIncome: 0,
    totalCollected: 0,
    pendingRent: 0,
    totalExpenses: 0,
    netOperatingIncome: 0,
  };

  const propertyIncomeList = reportData?.propertyIncome || [];

  return (
    <View style={styles.screen}>
      <Header
        title="Reports"
        subtitle="INR Financial Analytics"
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Filter Controls */}
        <View style={styles.filterCard}>
          <FilterChipRow
            label="Year"
            options={YEAR_FILTERS}
            selectedValue={selectedYear}
            onSelect={setSelectedYear}
          />
          <FilterChipRow
            label="Month"
            options={MONTH_FILTERS}
            selectedValue={selectedMonth}
            onSelect={setSelectedMonth}
            scrollable
          />
          <FilterChipRow
            label="Property"
            options={propertyOptions}
            selectedValue={selectedProperty}
            onSelect={setSelectedProperty}
            scrollable
            style={styles.lastFilter}
          />
        </View>

        {/* Financial Analytics Cards */}
        <SectionHeader
          title="Financial Summary"
          subtitle={`${selectedMonth} ${selectedYear}`}
        />
        <View style={styles.statsGrid}>
          <DashboardCard
            title="Monthly Income"
            value={formatINR(metrics.monthlyIncome)}
            subtitle="Selected month"
            iconName="wallet-outline"
            style={styles.gridCard}
          />
          <DashboardCard
            title="Yearly Income"
            value={formatINR(metrics.yearlyIncome)}
            subtitle={`FY ${selectedYear}`}
            iconName="bar-chart-outline"
            style={styles.gridCard}
          />
        </View>

        <View style={styles.statsGrid}>
          <DashboardCard
            title="Total Rent Collected"
            value={formatINR(metrics.totalCollected)}
            subtitle="All payments"
            iconName="cash-outline"
            iconColor={COLORS.success}
            iconBackgroundColor={COLORS.successSoft}
            style={styles.gridCard}
          />
          <DashboardCard
            title="Pending Rent"
            value={formatINR(metrics.pendingRent)}
            subtitle="Outstanding dues"
            iconName="time-outline"
            iconColor={COLORS.warning}
            iconBackgroundColor={COLORS.warningSoft}
            style={styles.gridCard}
          />
        </View>

        <View style={styles.statsGrid}>
          <DashboardCard
            title="Total Expenses"
            value={formatINR(metrics.totalExpenses)}
            subtitle="Repairs & upkeep"
            iconName="receipt-outline"
            iconColor={COLORS.error}
            iconBackgroundColor={COLORS.errorSoft}
            style={styles.gridCard}
          />
          <DashboardCard
            title="Net Operating Income"
            value={formatINR(metrics.netOperatingIncome)}
            subtitle="Collected − Expenses"
            iconName="stats-chart-outline"
            iconColor={COLORS.secondaryEmerald}
            iconBackgroundColor={COLORS.secondaryEmeraldSoft}
            style={styles.gridCard}
          />
        </View>

        {/* Property-wise Income */}
        <SectionHeader title="Property-wise Income" subtitle={selectedProperty} />
        {propertyIncomeList.length > 0 ? (
          <View style={styles.card}>
            {propertyIncomeList.map((row, idx) => (
              <View
                key={row.id || `prop-inc-${idx}`}
                style={[
                  styles.incomeRow,
                  idx < propertyIncomeList.length - 1 ? styles.rowDivider : null,
                ]}
              >
                <Text style={styles.incomeName}>{row.propertyName}</Text>
                <Text style={styles.incomeValue}>{formatINR(row.amount)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="business-outline"
            title="No property income recorded yet"
            description="Property-wise rent totals will appear here once SQLite payments are connected."
            style={styles.sectionGap}
          />
        )}

        {/* Monthly Collection Overview */}
        <SectionHeader title="Monthly Collection Overview" subtitle="6-month placeholder" />
        <View style={styles.card}>
          <View style={styles.chartColumns}>
            {sixMonths.map((m) => (
              <View key={m.key} style={styles.chartCol}>
                <Text style={styles.chartVal}>{formatINR(m.amount)}</Text>
                <View style={styles.barTrack}>
                  <View style={styles.barZero} />
                </View>
                <Text style={styles.chartMonth}>{m.label}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.chartNote}>
            Analytics will populate once rent and expense records are stored in SQLite.
          </Text>
        </View>

        {/* PDF Export Placeholder & Related Financial Ledgers */}
        <SectionHeader title="Export & Ledgers" />
        <View style={styles.card}>
          {pdfNotice ? (
            <View style={styles.pdfNoticeBox}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={COLORS.primaryNavy}
                style={styles.noticeIcon}
              />
              <Text style={styles.noticeText}>
                PDF report generation via Expo Print &amp; Sharing will be implemented in
                a later milestone.
              </Text>
            </View>
          ) : null}

          <CustomButton
            title="Export PDF Report"
            variant="primary"
            leftIcon={<Ionicons name="download-outline" size={18} color={COLORS.white} />}
            onPress={() => setPdfNotice((prev) => !prev)}
            fullWidth
            style={styles.buttonGap}
          />

          <View style={styles.ledgerPair}>
            <CustomButton
              title="Expenses"
              variant="outlined"
              onPress={() => navigation?.navigate(STACK_ROUTES.EXPENSES)}
              style={styles.halfBtn}
            />
            <CustomButton
              title="Deposits"
              variant="outlined"
              onPress={() => navigation?.navigate(STACK_ROUTES.DEPOSITS)}
              style={styles.halfBtn}
            />
          </View>
        </View>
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
  filterCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  lastFilter: {
    marginBottom: 0,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  sectionGap: {
    marginBottom: SPACING.XXL,
  },
  incomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  incomeName: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
  incomeValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  chartColumns: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.SM,
  },
  chartCol: {
    flex: 1,
    alignItems: 'center',
  },
  chartVal: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: SPACING.XS,
  },
  barTrack: {
    width: '65%',
    maxWidth: 28,
    height: 84,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.small,
    borderWidth: 1,
    borderColor: COLORS.divider,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    marginBottom: SPACING.SM,
  },
  barZero: {
    height: 4,
    backgroundColor: COLORS.border,
  },
  chartMonth: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  chartNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: SPACING.LG,
    textAlign: 'center',
  },
  pdfNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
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
  buttonGap: {
    marginBottom: SPACING.MD,
  },
  ledgerPair: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfBtn: {
    flex: 1,
  },
});
