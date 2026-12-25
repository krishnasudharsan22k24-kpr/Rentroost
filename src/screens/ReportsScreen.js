import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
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
  CustomInput,
  DashboardCard,
  EmptyState,
  FilterChipRow,
  FinancialCharts,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  getComprehensiveFinancialReportData,
  getMonthlyTrendAnalytics,
  getYearlyFinancialReport,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import {
  CSV_REPORT_TYPES,
  exportAndShareFinancialCsv,
  generateFinancialReportPdf,
  shareOrOpenFinancialReportPdf,
} from '../utils/financialExport';
import { formatLocalDateISO } from '../utils/rentStatus';
import { isValidISODate } from '../utils/validators';

const PERIOD_CHIPS = [
  { label: 'This Month', value: 'THIS_MONTH' },
  { label: 'Prev Month', value: 'PREVIOUS_MONTH' },
  { label: 'This Year', value: 'THIS_YEAR' },
  { label: 'Prev Year', value: 'PREVIOUS_YEAR' },
  { label: 'Custom', value: 'CUSTOM' },
];

const REPORT_TABS = [
  { label: 'Overview', value: 'overview' },
  { label: 'Monthly & Yearly', value: 'periods' },
  { label: 'Properties & Flats', value: 'assets' },
  { label: 'Deposits', value: 'deposits' },
];

const EMPTY_REPORT = {
  periodInfo: {
    period: 'THIS_MONTH',
    label: 'Current Month',
    startDate: '',
    endDate: '',
    targetYear: new Date().getFullYear(),
  },
  landlordProfile: { fullName: 'RentRoost Landlord' },
  summary: {
    expectedRent: 0,
    rentCollected: 0,
    outstandingRent: 0,
    maintenanceExpenses: 0,
    netRentalIncome: 0,
    rentPaymentsCount: 0,
    rentRecordsCount: 0,
    fullyPaidCount: 0,
    partiallyPaidCount: 0,
    unpaidCount: 0,
    overdueCount: 0,
    maintenanceExpenseCount: 0,
    expenseCategories: [],
    securityDeposits: {
      totalCollected: 0,
      currentlyHeld: 0,
      refundedTotal: 0,
      pendingRefundsAmount: 0,
      pendingRefundsCount: 0,
      tenantWiseDeposits: [],
    },
    rentRecords: [],
    outstandingRecords: [],
  },
  monthlyTrend: [],
  yearlyReport: {
    year: new Date().getFullYear(),
    availableYears: [String(new Date().getFullYear())],
    annualExpectedRent: 0,
    annualRentCollected: 0,
    annualOutstandingRent: 0,
    annualMaintenanceExpenses: 0,
    annualNetRentalIncome: 0,
    securityDepositsHeld: 0,
    monthlyBreakdown: [],
  },
  propertyAnalytics: [],
  allPropertyOptions: [],
  flatAnalytics: [],
  rentTransactions: [],
  maintenanceExpenseRows: [],
};

/**
 * Live SQLite Financial Reports & Income Analytics dashboard covering
 * monthly/yearly reports, property/flat analytics, 6 visual charts, security deposits,
 * printable PDF report generation/sharing, and 6 CSV exports.
 */
export default function ReportsScreen({ navigation, route, reportData: propReportData }) {
  const isControlled = Boolean(propReportData || route?.params?.reportData);
  const controlledData = propReportData || route?.params?.reportData || null;

  const [periodPreset, setPeriodPreset] = useState('THIS_MONTH');
  const [customStart, setCustomStart] = useState(
    `${formatLocalDateISO(new Date()).slice(0, 7)}-01`
  );
  const [customEnd, setCustomEnd] = useState(formatLocalDateISO(new Date()));
  const [appliedStart, setAppliedStart] = useState('');
  const [appliedEnd, setAppliedEnd] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedAnnualYear, setSelectedAnnualYear] = useState(
    String(new Date().getFullYear())
  );

  const [data, setData] = useState(controlledData || EMPTY_REPORT);
  const [yearReportOverride, setYearReportOverride] = useState(null);
  const [monthTrendOverride, setMonthTrendOverride] = useState(null);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [dateError, setDateError] = useState('');

  const [propertyModalVisible, setPropertyModalVisible] = useState(false);
  const [pdfPreviewVisible, setPdfPreviewVisible] = useState(false);
  const [csvModalVisible, setCsvModalVisible] = useState(false);
  const [generatedPdf, setGeneratedPdf] = useState(null);
  const [exportBusy, setExportBusy] = useState(false);

  const hasLoadedRef = useRef(false);

  const loadReports = useCallback(
    async ({
      preset = periodPreset,
      start = appliedStart,
      end = appliedEnd,
      propId = selectedPropertyId,
      isRefresh = false,
    } = {}) => {
      if (isControlled) return;

      if (isRefresh) setRefreshing(true);
      else if (!hasLoadedRef.current) setLoading(true);
      setErrorMessage('');

      try {
        const result = await getComprehensiveFinancialReportData({
          period: preset,
          startDate: start,
          endDate: end,
          propertyId: propId,
        });
        hasLoadedRef.current = true;
        setData(result || EMPTY_REPORT);
        setYearReportOverride(null);
        setMonthTrendOverride(null);
        if (result?.yearlyReport?.year) {
          setSelectedAnnualYear(String(result.yearlyReport.year));
        }
      } catch (error) {
        setErrorMessage(
          error?.message || 'Unable to compute financial reports from SQLite.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isControlled, periodPreset, appliedStart, appliedEnd, selectedPropertyId]
  );

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    if (isControlled || !navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    return navigation.addListener('focus', () => {
      loadReports({ isRefresh: true });
    });
  }, [navigation, isControlled, loadReports]);

  const handleSelectPreset = (nextPreset) => {
    setDateError('');
    setPeriodPreset(nextPreset);
    if (nextPreset === 'CUSTOM') {
      if (isValidISODate(customStart) && isValidISODate(customEnd) && customEnd >= customStart) {
        setAppliedStart(customStart);
        setAppliedEnd(customEnd);
      }
    } else {
      setAppliedStart('');
      setAppliedEnd('');
    }
  };

  const handleApplyCustomRange = () => {
    const s = customStart.trim();
    const e = customEnd.trim();
    if (!isValidISODate(s) || !isValidISODate(e)) {
      setDateError('Enter valid YYYY-MM-DD start and end dates.');
      return;
    }
    if (e < s) {
      setDateError('End date cannot be earlier than start date.');
      return;
    }
    setDateError('');
    setAppliedStart(s);
    setAppliedEnd(e);
    loadReports({ preset: 'CUSTOM', start: s, end: e });
  };

  const handleSelectAnnualYear = async (yearStr) => {
    setSelectedAnnualYear(yearStr);
    if (isControlled) return;
    try {
      const [yr, mTrend] = await Promise.all([
        getYearlyFinancialReport({
          year: Number(yearStr),
          propertyId: selectedPropertyId,
        }),
        getMonthlyTrendAnalytics({
          year: Number(yearStr),
          propertyId: selectedPropertyId,
        }),
      ]);
      setYearReportOverride(yr);
      setMonthTrendOverride(mTrend);
    } catch (error) {
      setErrorMessage(error?.message || 'Unable to load selected year report.');
    }
  };

  const activeData = useMemo(() => {
    if (controlledData) {
      return { ...EMPTY_REPORT, ...controlledData };
    }
    return {
      ...data,
      yearlyReport: yearReportOverride || data.yearlyReport,
      monthlyTrend: monthTrendOverride || data.monthlyTrend,
    };
  }, [controlledData, data, yearReportOverride, monthTrendOverride]);

  const {
    periodInfo,
    summary,
    monthlyTrend,
    yearlyReport,
    propertyAnalytics,
    allPropertyOptions,
    flatAnalytics,
  } = activeData;

  const selectedPropertyObj = allPropertyOptions.find(
    (p) => p.id === selectedPropertyId
  );

  const handleGeneratePdfPreview = async () => {
    setExportBusy(true);
    setErrorMessage('');
    setFeedbackMessage('');
    try {
      const pdfRes = await generateFinancialReportPdf(activeData);
      setGeneratedPdf(pdfRes);
      setPdfPreviewVisible(true);
    } catch (error) {
      setErrorMessage(
        error?.message || 'Unable to generate PDF financial report.'
      );
    } finally {
      setExportBusy(false);
    }
  };

  const handlePdfAction = async (mode) => {
    if (!generatedPdf?.uri) return;
    setExportBusy(true);
    try {
      await shareOrOpenFinancialReportPdf(generatedPdf.uri, { mode });
      setFeedbackMessage(
        mode === 'share'
          ? `Shared financial PDF report (${generatedPdf.fileName}).`
          : `Opened financial PDF report (${generatedPdf.fileName}).`
      );
    } catch (error) {
      setErrorMessage(error?.message || 'Unable to open or share PDF.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleExportCsv = async (reportType) => {
    setExportBusy(true);
    setErrorMessage('');
    try {
      const result = await exportAndShareFinancialCsv(activeData, reportType);
      setCsvModalVisible(false);
      setFeedbackMessage(
        result.shared
          ? `Exported and shared ${result.fileName}`
          : `Saved CSV file ${result.fileName}`
      );
    } catch (error) {
      setErrorMessage(error?.message || 'Unable to export CSV report.');
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Reports"
        subtitle={
          selectedPropertyObj
            ? `${periodInfo.label} • ${selectedPropertyObj.name}`
            : `Financial Analytics • ${periodInfo.label}`
        }
        rightAction={
          <TouchableOpacity
            style={styles.headerPropBtn}
            onPress={() => setPropertyModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Filter reports by property"
          >
            <Ionicons name="business-outline" size={18} color={COLORS.primaryNavy} />
          </TouchableOpacity>
        }
      />

      {loading ? (
        <LoadingIndicator message="Computing INR financial analytics..." fullScreen />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadReports({ isRefresh: true })}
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
              <TouchableOpacity onPress={() => setFeedbackMessage('')}>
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
            </View>
          ) : null}

          {/* Period & Property Controls */}
          <View style={styles.filterCard}>
            <FilterChipRow
              label="Reporting Period"
              options={PERIOD_CHIPS}
              selectedValue={periodPreset}
              onSelect={handleSelectPreset}
              scrollable
              style={periodPreset === 'CUSTOM' ? styles.chipGap : styles.lastChipGap}
            />

            {periodPreset === 'CUSTOM' ? (
              <View style={styles.customBox}>
                <View style={styles.dateRow}>
                  <CustomInput
                    label="Start Date"
                    value={customStart}
                    onChangeText={setCustomStart}
                    placeholder="YYYY-MM-DD"
                    maxLength={10}
                    style={styles.dateField}
                  />
                  <CustomInput
                    label="End Date"
                    value={customEnd}
                    onChangeText={setCustomEnd}
                    placeholder="YYYY-MM-DD"
                    maxLength={10}
                    style={styles.dateField}
                  />
                </View>
                {dateError ? <Text style={styles.dateErr}>{dateError}</Text> : null}
                <CustomButton
                  title="Apply Custom Date Range"
                  variant="secondary"
                  size="sm"
                  onPress={handleApplyCustomRange}
                  fullWidth
                />
              </View>
            ) : null}

            {selectedPropertyObj ? (
              <TouchableOpacity
                style={styles.activePropPill}
                onPress={() => setSelectedPropertyId('')}
              >
                <Text style={styles.activePropText}>
                  Property: {selectedPropertyObj.name} • Tap to show all properties
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Report View Tabs */}
          <FilterChipRow
            options={REPORT_TABS}
            selectedValue={activeTab}
            onSelect={setActiveTab}
            scrollable
            style={styles.tabsRow}
          />

          {/* ================= TAB 1: OVERVIEW & CHARTS ================= */}
          {activeTab === 'overview' ? (
            <>
              <SectionHeader
                title="Financial Dashboard"
                subtitle={periodInfo.label}
              />

              <View style={styles.statsGrid}>
                <DashboardCard
                  title="Expected Rent"
                  value={formatINR(summary.expectedRent)}
                  subtitle={`${summary.rentRecordsCount} rent due(s)`}
                  iconName="wallet-outline"
                  style={styles.gridCard}
                />
                <DashboardCard
                  title="Rent Collected"
                  value={formatINR(summary.rentCollected)}
                  subtitle={`${summary.rentPaymentsCount} payment(s)`}
                  iconName="cash-outline"
                  iconColor={COLORS.success}
                  iconBackgroundColor={COLORS.successSoft}
                  style={styles.gridCard}
                />
              </View>

              <View style={styles.statsGrid}>
                <DashboardCard
                  title="Outstanding Rent"
                  value={formatINR(summary.outstandingRent)}
                  subtitle={`${summary.overdueCount} overdue`}
                  iconName="time-outline"
                  iconColor={COLORS.warning}
                  iconBackgroundColor={COLORS.warningSoft}
                  style={styles.gridCard}
                />
                <DashboardCard
                  title="Maint. Expenses"
                  value={formatINR(summary.maintenanceExpenses)}
                  subtitle={`${summary.maintenanceExpenseCount} actual bill(s)`}
                  iconName="construct-outline"
                  iconColor={COLORS.error}
                  iconBackgroundColor={COLORS.errorSoft}
                  style={styles.gridCard}
                />
              </View>

              <View style={styles.statsGrid}>
                <DashboardCard
                  title="Net Rental Income"
                  value={formatINR(summary.netRentalIncome)}
                  subtitle="Collected − Actual Exp."
                  iconName="stats-chart-outline"
                  iconColor={
                    summary.netRentalIncome >= 0
                      ? COLORS.secondaryEmerald
                      : COLORS.error
                  }
                  iconBackgroundColor={
                    summary.netRentalIncome >= 0
                      ? COLORS.secondaryEmeraldSoft
                      : COLORS.errorSoft
                  }
                  style={styles.gridCard}
                />
                <DashboardCard
                  title="Deposits Held"
                  value={formatINR(summary.securityDeposits?.currentlyHeld || 0)}
                  subtitle="Tenant liability"
                  iconName="shield-checkmark-outline"
                  iconColor={COLORS.primaryNavy}
                  iconBackgroundColor={COLORS.primaryNavySoft}
                  style={styles.gridCard}
                  onPress={() => setActiveTab('deposits')}
                />
              </View>

              {/* Transparent Accounting Note */}
              <View style={styles.formulaBanner}>
                <Text style={styles.formulaTitle}>
                  Net Rental Income = Actual Rent Collected ({formatINR(summary.rentCollected)}) − Actual Maintenance Expenses ({formatINR(summary.maintenanceExpenses)})
                </Text>
                <Text style={styles.formulaSub}>
                  Security deposits held ({formatINR(summary.securityDeposits?.currentlyHeld || 0)}) and unpaid/expected rent are excluded. This figure reflects net rental cash surplus rather than complete business profit or tax liability.
                </Text>
              </View>

              {/* Rental Income Analytics Breakdown */}
              <SectionHeader title="Rental Income Analytics" />
              <View style={styles.card}>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Rent Payments Received</Text>
                  <Text style={styles.metricValue}>{summary.rentPaymentsCount}</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Fully Paid Records</Text>
                  <Text style={[styles.metricValue, { color: COLORS.success }]}>
                    {summary.fullyPaidCount}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Partially Paid Records</Text>
                  <Text style={[styles.metricValue, { color: COLORS.warning }]}>
                    {summary.partiallyPaidCount}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Unpaid Records</Text>
                  <Text style={[styles.metricValue, { color: COLORS.error }]}>
                    {summary.unpaidCount}
                  </Text>
                </View>
              </View>

              {/* Export Section */}
              <SectionHeader
                title="PDF & CSV Reports"
                subtitle="Preview or Share"
              />
              <View style={styles.card}>
                <CustomButton
                  title="Preview & Export PDF Financial Report"
                  variant="primary"
                  loading={exportBusy}
                  leftIcon={
                    <Ionicons name="document-text-outline" size={18} color={COLORS.white} />
                  }
                  onPress={handleGeneratePdfPreview}
                  fullWidth
                  style={styles.buttonGap}
                />
                <CustomButton
                  title="Export CSV Financial Spreadsheets"
                  variant="outlined"
                  disabled={exportBusy}
                  leftIcon={
                    <Ionicons name="download-outline" size={18} color={COLORS.primaryNavy} />
                  }
                  onPress={() => setCsvModalVisible(true)}
                  fullWidth
                />
              </View>

              {/* All 6 Visual Charts */}
              <SectionHeader title="Financial Analytics Charts" />
              <FinancialCharts
                monthlyTrend={monthlyTrend}
                propertyAnalytics={propertyAnalytics}
                expenseCategories={summary.expenseCategories}
                summary={summary}
              />
            </>
          ) : null}

          {/* ================= TAB 2: MONTHLY & YEARLY REPORTS ================= */}
          {activeTab === 'periods' ? (
            <>
              <SectionHeader
                title="Yearly Financial Report"
                subtitle={`FY ${yearlyReport.year}`}
              />

              <FilterChipRow
                label="Select Financial Year"
                options={yearlyReport.availableYears || []}
                selectedValue={selectedAnnualYear}
                onSelect={handleSelectAnnualYear}
                scrollable
                style={styles.tabsRow}
              />

              <View style={styles.card}>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Annual Expected Rent</Text>
                  <Text style={styles.metricValue}>
                    {formatINR(yearlyReport.annualExpectedRent)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Annual Rent Collected</Text>
                  <Text style={[styles.metricValue, { color: COLORS.success }]}>
                    {formatINR(yearlyReport.annualRentCollected)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Annual Outstanding Rent</Text>
                  <Text style={[styles.metricValue, { color: COLORS.warning }]}>
                    {formatINR(yearlyReport.annualOutstandingRent)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Annual Maintenance Expenses</Text>
                  <Text style={[styles.metricValue, { color: COLORS.error }]}>
                    {formatINR(yearlyReport.annualMaintenanceExpenses)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Annual Net Rental Income</Text>
                  <Text style={[styles.metricValue, { color: COLORS.primaryNavy }]}>
                    {formatINR(yearlyReport.annualNetRentalIncome)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>
                    Security Deposits Held (Separate)
                  </Text>
                  <Text style={styles.metricValue}>
                    {formatINR(yearlyReport.securityDepositsHeld)}
                  </Text>
                </View>
              </View>

              <SectionHeader
                title="Month-Wise Breakdown (Jan–Dec)"
                subtitle={`${yearlyReport.year}`}
              />
              {(yearlyReport.monthlyBreakdown || []).length > 0 ? (
                yearlyReport.monthlyBreakdown.map((m) => (
                  <View key={m.billingMonth} style={styles.monthCard}>
                    <View style={styles.monthTopRow}>
                      <Text style={styles.monthName}>{m.fullLabel || m.label}</Text>
                      <Text
                        style={[
                          styles.monthNet,
                          {
                            color:
                              m.netRentalIncome >= 0
                                ? COLORS.secondaryEmerald
                                : COLORS.error,
                          },
                        ]}
                      >
                        Net: {formatINR(m.netRentalIncome)}
                      </Text>
                    </View>
                    <View style={styles.monthStatsRow}>
                      <Text style={styles.monthStatText}>
                        Exp: {formatINR(m.expectedRent)}
                      </Text>
                      <Text style={[styles.monthStatText, { color: COLORS.success }]}>
                        Coll: {formatINR(m.rentCollected)}
                      </Text>
                      <Text style={[styles.monthStatText, { color: COLORS.error }]}>
                        Maint: {formatINR(m.maintenanceExpenses)}
                      </Text>
                    </View>
                    {m.depositsCollectedSeparately > 0 ? (
                      <Text style={styles.depSepNote}>
                        Deposits collected separately: {formatINR(m.depositsCollectedSeparately)}
                      </Text>
                    ) : null}
                  </View>
                ))
              ) : (
                <EmptyState
                  iconName="calendar-outline"
                  title="No Monthly Breakdown"
                  description="Monthly data will populate automatically from your payment and expense records."
                />
              )}
            </>
          ) : null}

          {/* ================= TAB 3: PROPERTY & FLAT ANALYTICS ================= */}
          {activeTab === 'assets' ? (
            <>
              <SectionHeader
                title="Property-Wise Analytics"
                subtitle={`${propertyAnalytics.length} ${
                  propertyAnalytics.length === 1 ? 'property' : 'properties'
                }`}
              />
              {propertyAnalytics.length > 0 ? (
                propertyAnalytics.map((prop) => (
                  <TouchableOpacity
                    key={prop.propertyId}
                    style={styles.card}
                    onPress={() =>
                      navigation?.navigate(STACK_ROUTES.PROPERTY_DETAILS, {
                        propertyId: prop.propertyId,
                      })
                    }
                    activeOpacity={0.85}
                  >
                    <View style={styles.assetHeader}>
                      <View>
                        <Text style={styles.assetTitle}>{prop.propertyName}</Text>
                        <Text style={styles.assetSub}>
                          {prop.totalFlats} flats • {prop.occupiedFlats} occupied •{' '}
                          {prop.vacantFlats} vacant
                        </Text>
                      </View>
                      <StatusBadge
                        status={prop.netRentalIncome >= 0 ? 'Paid' : 'Overdue'}
                        label={formatINR(prop.netRentalIncome)}
                        size="sm"
                      />
                    </View>

                    <View style={styles.assetGrid}>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Expected</Text>
                        <Text style={styles.assetVal}>{formatINR(prop.expectedRent)}</Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Collected</Text>
                        <Text style={[styles.assetVal, { color: COLORS.success }]}>
                          {formatINR(prop.rentCollected)}
                        </Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Outstanding</Text>
                        <Text style={[styles.assetVal, { color: COLORS.warning }]}>
                          {formatINR(prop.outstandingRent)}
                        </Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Maint. Exp</Text>
                        <Text style={[styles.assetVal, { color: COLORS.error }]}>
                          {formatINR(prop.maintenanceExpenses)}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <EmptyState
                  iconName="business-outline"
                  title="No Properties Found"
                  description="Add properties and flats to compare rental performance across your portfolio."
                  style={styles.sectionGap}
                />
              )}

              <SectionHeader
                title="Flat-Wise Financial Summary"
                subtitle={`${flatAnalytics.length} units`}
              />
              {flatAnalytics.length > 0 ? (
                flatAnalytics.map((flat) => (
                  <View key={flat.flatId} style={styles.card}>
                    <View style={styles.assetHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.assetTitle}>
                          {flat.propertyName} • Flat {flat.flatNumber}
                        </Text>
                        <Text style={styles.assetSub}>
                          {flat.currentTenant
                            ? `Tenant: ${flat.currentTenant}`
                            : 'Vacant Unit'}{' '}
                          • Monthly Rent: {formatINR(flat.monthlyRent)}
                        </Text>
                      </View>
                      <Text style={styles.netUnitVal}>
                        {formatINR(flat.netRentalIncome)}
                      </Text>
                    </View>

                    <View style={styles.assetGrid}>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Collected</Text>
                        <Text style={[styles.assetVal, { color: COLORS.success }]}>
                          {formatINR(flat.rentCollected)}
                        </Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Outstanding</Text>
                        <Text style={[styles.assetVal, { color: COLORS.warning }]}>
                          {formatINR(flat.outstandingRent)}
                        </Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Maint. Exp</Text>
                        <Text style={[styles.assetVal, { color: COLORS.error }]}>
                          {formatINR(flat.maintenanceExpenses)}
                        </Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Payments</Text>
                        <Text style={styles.assetVal}>{flat.paymentHistoryCount}</Text>
                      </View>
                    </View>

                    {flat.paymentHistory?.length > 0 ? (
                      <Text style={styles.flatPaymentPreview}>
                        Latest: {formatINR(flat.paymentHistory[0].amount)} on{' '}
                        {formatShortDate(flat.paymentHistory[0].paymentDate)} (
                        {flat.paymentHistory[0].paymentMethod})
                      </Text>
                    ) : null}

                    <View style={styles.unitLinksRow}>
                      <CustomButton
                        title="Property"
                        variant="outlined"
                        size="sm"
                        onPress={() =>
                          navigation?.navigate(STACK_ROUTES.PROPERTY_DETAILS, {
                            propertyId: flat.propertyId,
                          })
                        }
                        style={styles.halfBtn}
                      />
                      {flat.tenantId ? (
                        <CustomButton
                          title="Tenant"
                          variant="outlined"
                          size="sm"
                          onPress={() =>
                            navigation?.navigate(STACK_ROUTES.TENANT_DETAILS, {
                              tenantId: flat.tenantId,
                            })
                          }
                          style={styles.halfBtn}
                        />
                      ) : null}
                      {flat.tenantId ? (
                        <CustomButton
                          title="Payments"
                          variant="outlined"
                          size="sm"
                          onPress={() =>
                            navigation?.navigate(STACK_ROUTES.PAYMENT_HISTORY, {
                              tenantId: flat.tenantId,
                            })
                          }
                          style={styles.halfBtn}
                        />
                      ) : null}
                    </View>
                  </View>
                ))
              ) : (
                <EmptyState
                  iconName="layers-outline"
                  title="No Flats Recorded"
                  description="Add flat units under your properties to track per-unit financial net performance."
                />
              )}
            </>
          ) : null}

          {/* ================= TAB 4: SECURITY DEPOSITS (SEPARATE LIABILITY) ================= */}
          {activeTab === 'deposits' ? (
            <>
              <SectionHeader
                title="Security Deposit Tracking"
                subtitle="Tenant Liability (Excluded from Rental Income)"
              />
              <View style={styles.card}>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Total Security Deposits Collected</Text>
                  <Text style={styles.metricValue}>
                    {formatINR(summary.securityDeposits?.totalCollected || 0)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Deposits Currently Held</Text>
                  <Text style={[styles.metricValue, { color: COLORS.primaryNavy }]}>
                    {formatINR(summary.securityDeposits?.currentlyHeld || 0)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Deposits Refunded</Text>
                  <Text style={[styles.metricValue, { color: COLORS.success }]}>
                    {formatINR(summary.securityDeposits?.refundedTotal || 0)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Pending Deposit Refunds (Ended Leases)</Text>
                  <Text style={[styles.metricValue, { color: COLORS.warning }]}>
                    {formatINR(summary.securityDeposits?.pendingRefundsAmount || 0)}
                  </Text>
                </View>
              </View>

              <SectionHeader
                title="Tenant-Wise Security Deposits"
                actionLabel="Manage"
                onActionPress={() => navigation?.navigate(STACK_ROUTES.DEPOSITS)}
              />
              {(summary.securityDeposits?.tenantWiseDeposits || []).length > 0 ? (
                summary.securityDeposits.tenantWiseDeposits.map((dep) => (
                  <TouchableOpacity
                    key={dep.id}
                    style={styles.card}
                    onPress={() =>
                      navigation?.navigate(STACK_ROUTES.DEPOSIT_DETAILS, {
                        depositId: dep.id,
                      })
                    }
                    activeOpacity={0.85}
                  >
                    <View style={styles.assetHeader}>
                      <View>
                        <Text style={styles.assetTitle}>{dep.tenantName}</Text>
                        <Text style={styles.assetSub}>
                          {dep.propertyName} • Flat {dep.flatNumber} ({dep.agreementStatus})
                        </Text>
                      </View>
                      <StatusBadge
                        status={dep.badgeStatus || 'Active'}
                        label={dep.statusLabel}
                        size="sm"
                      />
                    </View>
                    <View style={styles.assetGrid}>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Collected</Text>
                        <Text style={styles.assetVal}>
                          {formatINR(dep.originalAmount)}
                        </Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Refunded</Text>
                        <Text style={[styles.assetVal, { color: COLORS.success }]}>
                          {formatINR(dep.totalRefunded)}
                        </Text>
                      </View>
                      <View style={styles.assetCell}>
                        <Text style={styles.assetLabel}>Held Balance</Text>
                        <Text style={[styles.assetVal, { color: COLORS.primaryNavy }]}>
                          {formatINR(dep.remainingBalance)}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <EmptyState
                  iconName="shield-checkmark-outline"
                  title="No Security Deposits Tracked"
                  description="Deposits linked to rental agreements appear here separately from rental income."
                />
              )}
            </>
          ) : null}
        </ScrollView>
      )}

      {/* Property Filter Modal */}
      <Modal
        visible={propertyModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPropertyModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Filter Reports by Property</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={styles.modalRow}
                onPress={() => {
                  setSelectedPropertyId('');
                  setPropertyModalVisible(false);
                }}
              >
                <Text style={styles.modalRowText}>All Properties</Text>
              </TouchableOpacity>
              {allPropertyOptions.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={styles.modalRow}
                  onPress={() => {
                    setSelectedPropertyId(p.id);
                    setPropertyModalVisible(false);
                  }}
                >
                  <Text style={styles.modalRowText}>{p.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <CustomButton
              title="Close"
              variant="outlined"
              onPress={() => setPropertyModalVisible(false)}
              fullWidth
            />
          </View>
        </View>
      </Modal>

      {/* PDF Report Preview Modal */}
      <Modal
        visible={pdfPreviewVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPdfPreviewVisible(false)}
      >
        <View style={styles.centerModalBackdrop}>
          <View style={styles.previewDialog}>
            <Text style={styles.modalTitle}>Financial Report PDF Preview</Text>
            <Text style={styles.previewMeta}>
              {periodInfo.label} ({periodInfo.startDate} to {periodInfo.endDate})
            </Text>

            <View style={styles.previewBox}>
              <Text style={styles.previewLine}>
                Expected Rent: {formatINR(summary.expectedRent)}
              </Text>
              <Text style={styles.previewLine}>
                Actual Rent Collected: {formatINR(summary.rentCollected)}
              </Text>
              <Text style={styles.previewLine}>
                Outstanding Rent: {formatINR(summary.outstandingRent)}
              </Text>
              <Text style={styles.previewLine}>
                Maintenance Expenses: {formatINR(summary.maintenanceExpenses)}
              </Text>
              <Text style={styles.previewHighlight}>
                Net Rental Income: {formatINR(summary.netRentalIncome)}
              </Text>
              <Text style={styles.previewNote}>
                Security Deposits Held Separately:{' '}
                {formatINR(summary.securityDeposits?.currentlyHeld || 0)}
              </Text>
            </View>

            <CustomButton
              title="Open / Print PDF"
              variant="primary"
              loading={exportBusy}
              onPress={() => handlePdfAction('open')}
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Share PDF Report"
              variant="secondary"
              loading={exportBusy}
              onPress={() => handlePdfAction('share')}
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Close"
              variant="outlined"
              onPress={() => setPdfPreviewVisible(false)}
              fullWidth
            />
          </View>
        </View>
      </Modal>

      {/* CSV Report Export Picker Modal */}
      <Modal
        visible={csvModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => !exportBusy && setCsvModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Select CSV Report to Export</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {CSV_REPORT_TYPES.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={styles.modalRow}
                  disabled={exportBusy}
                  onPress={() => handleExportCsv(item.key)}
                >
                  <Text style={styles.modalRowText}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <CustomButton
              title="Cancel"
              variant="outlined"
              disabled={exportBusy}
              onPress={() => setCsvModalVisible(false)}
              fullWidth
            />
          </View>
        </View>
      </Modal>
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
  headerPropBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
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
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
    flex: 1,
  },
  dismissText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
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
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  filterCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  chipGap: {
    marginBottom: SPACING.MD,
  },
  lastChipGap: {
    marginBottom: 0,
  },
  customBox: {
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.MD,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  dateField: {
    flex: 1,
    marginBottom: SPACING.SM,
  },
  dateErr: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginBottom: SPACING.SM,
  },
  activePropPill: {
    marginTop: SPACING.MD,
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.small,
    padding: SPACING.SM,
    alignItems: 'center',
  },
  activePropText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  tabsRow: {
    marginBottom: SPACING.LG,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  formulaBanner: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.secondaryEmerald,
    padding: SPACING.MD,
    marginBottom: SPACING.XL,
  },
  formulaTitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
    marginBottom: 4,
  },
  formulaSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    lineHeight: 17,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  sectionGap: {
    marginBottom: SPACING.XL,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    gap: SPACING.MD,
  },
  metricLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
  },
  metricValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
  monthCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.SM,
  },
  monthTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.XS,
  },
  monthName: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  monthNet: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
  },
  monthStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.SM,
  },
  monthStatText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  depSepNote: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryNavy,
    marginTop: 4,
  },
  assetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  assetTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  assetSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  netUnitVal: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.secondaryEmerald,
  },
  assetGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.SM,
    gap: SPACING.SM,
  },
  assetCell: {
    flex: 1,
  },
  assetLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
  },
  assetVal: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
    color: COLORS.primaryText,
    marginTop: 2,
  },
  unitLinksRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginTop: SPACING.MD,
  },
  flatPaymentPreview: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryEmerald,
    fontWeight: '600',
    marginTop: SPACING.SM,
  },
  halfBtn: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.container,
    borderTopRightRadius: RADIUS.container,
    maxHeight: '75%',
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    marginBottom: SPACING.MD,
  },
  modalRow: {
    paddingVertical: SPACING.MD,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  modalRowText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  centerModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  previewDialog: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  previewMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: SPACING.MD,
  },
  previewBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
    gap: 6,
  },
  previewLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
  },
  previewHighlight: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.secondaryEmerald,
    marginTop: 4,
  },
  previewNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    marginTop: 2,
  },
});
