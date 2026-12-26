import { useCallback, useEffect, useState } from 'react';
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
  getAllProperties,
  getPropertyExpenseSummary,
  getPropertyExpenses,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { EXPENSE_CATEGORIES } from '../utils/validators';

const PERIOD_FILTERS = [
  { key: 'ALL', label: 'All Time' },
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'THIS_YEAR', label: 'This Year' },
];

/**
 * Real SQLite-backed Property & Maintenance Expense Ledger screen.
 * Combines standalone property expenses and maintenance disbursements cleanly without double counting.
 */
export default function ExpensesScreen({ navigation, route, expenses: propExpenses }) {
  const isControlled = Array.isArray(propExpenses);
  const initialPropertyId = route?.params?.propertyId || '';

  const [selectedPropertyId, setSelectedPropertyId] = useState(initialPropertyId);
  const [periodMode, setPeriodMode] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [properties, setProperties] = useState([]);
  const [expenseList, setExpenseList] = useState(isControlled ? propExpenses : []);
  const [summary, setSummary] = useState({
    totalExpenses: 0,
    standaloneExpenses: 0,
    maintenanceExpenses: 0,
    count: 0,
    categoryBreakdown: [],
  });
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const loadExpenses = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isControlled) {
        setExpenseList(propExpenses);
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const now = new Date();
        const year = periodMode === 'THIS_MONTH' || periodMode === 'THIS_YEAR'
          ? now.getFullYear()
          : undefined;
        const month = periodMode === 'THIS_MONTH' ? now.getMonth() + 1 : undefined;

        const [propsList, items, sumData] = await Promise.all([
          getAllProperties(),
          getPropertyExpenses({
            propertyId: selectedPropertyId || undefined,
            category: categoryFilter !== 'All' ? categoryFilter : undefined,
            month,
            year,
            search: searchQuery,
            includeMaintenance: true,
          }),
          getPropertyExpenseSummary({
            propertyId: selectedPropertyId || undefined,
            month,
            year,
          }),
        ]);

        setProperties(propsList);
        setExpenseList(items);
        setSummary(sumData);
      } catch (error) {
        setErrorMessage(error?.message || 'Unable to load property expenses.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      isControlled,
      propExpenses,
      selectedPropertyId,
      periodMode,
      categoryFilter,
      searchQuery,
    ]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsub = navigation.addListener('focus', () => {
      loadExpenses();
    });
    return unsub;
  }, [navigation, loadExpenses]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All');
    setSelectedPropertyId('');
    setPeriodMode('ALL');
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Property Expenses"
        subtitle="Outflows & Maintenance Ledger"
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.ADD_EXPENSE, {
                propertyId: selectedPropertyId || undefined,
              })
            }
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Expense"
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
            onRefresh={() => loadExpenses({ isRefresh: true })}
            colors={[COLORS.primaryNavy]}
            tintColor={COLORS.primaryNavy}
          />
        }
      >
        {feedbackMessage ? (
          <View style={styles.successBanner}>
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
          <View style={styles.errorBanner}>
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* Period Toggle */}
        <View style={styles.periodRow}>
          {PERIOD_FILTERS.map((p) => {
            const active = periodMode === p.key;
            return (
              <TouchableOpacity
                key={p.key}
                style={[styles.periodChip, active ? styles.periodChipActive : null]}
                onPress={() => setPeriodMode(p.key)}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.periodChipText,
                    active ? styles.periodChipTextActive : null,
                  ]}
                >
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.kpiRow}>
          <DashboardCard
            title="Total Expenses"
            value={formatINR(summary.totalExpenses)}
            subtitle={`${summary.count} logged entries`}
            iconName="trending-down-outline"
            accentColor={COLORS.error}
            style={styles.kpiHalf}
          />
          <DashboardCard
            title="Direct vs Maint."
            value={formatINR(summary.standaloneExpenses)}
            subtitle={`Maint: ${formatINR(summary.maintenanceExpenses)}`}
            iconName="construct-outline"
            style={styles.kpiHalf}
          />
        </View>

        {/* Property Filter Pills */}
        {properties.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.propChipRow}
          >
            <TouchableOpacity
              style={[
                styles.propChip,
                !selectedPropertyId ? styles.propChipActive : null,
              ]}
              onPress={() => setSelectedPropertyId('')}
            >
              <Text
                style={[
                  styles.propChipText,
                  !selectedPropertyId ? styles.propChipTextActive : null,
                ]}
              >
                All Properties
              </Text>
            </TouchableOpacity>
            {properties.map((p) => {
              const selected = selectedPropertyId === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.propChip, selected ? styles.propChipActive : null]}
                  onPress={() => setSelectedPropertyId(p.id)}
                >
                  <Text
                    style={[
                      styles.propChipText,
                      selected ? styles.propChipTextActive : null,
                    ]}
                  >
                    {p.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search title, property, flat, or method..."
          style={styles.searchSpacing}
        />

        <FilterChipRow
          options={['All', ...EXPENSE_CATEGORIES]}
          selected={categoryFilter}
          onSelect={setCategoryFilter}
          style={styles.filterSpacing}
        />

        <CustomButton
          title="Add Property Expense"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={() =>
            navigation?.navigate(STACK_ROUTES.ADD_EXPENSE, {
              propertyId: selectedPropertyId || undefined,
            })
          }
          fullWidth
          style={styles.addBtn}
        />

        <SectionHeader
          title="Expense Ledger"
          subtitle={`${expenseList.length} ${expenseList.length === 1 ? 'record' : 'records'}`}
        />

        {loading ? (
          <LoadingIndicator message="Loading property expenses..." />
        ) : expenseList.length > 0 ? (
          expenseList.map((item, index) => (
            <TouchableOpacity
              key={`${item.sourceType}-${item.id || index}`}
              style={styles.card}
              onPress={() =>
                item.isMaintenanceLinked
                  ? navigation?.navigate(STACK_ROUTES.MAINTENANCE_DETAILS, {
                      maintenanceId: item.maintenanceRequestId || item.maintenanceId,
                    })
                  : navigation?.navigate(STACK_ROUTES.EXPENSE_DETAILS, {
                      expenseId: item.id,
                      expense: item,
                    })
              }
              activeOpacity={0.85}
            >
              <View style={styles.topRow}>
                <View style={styles.iconBox}>
                  <Ionicons
                    name={item.isMaintenanceLinked ? 'construct-outline' : 'receipt-outline'}
                    size={19}
                    color={COLORS.primaryNavy}
                  />
                </View>
                <View style={styles.titleBlock}>
                  <Text style={styles.titleText} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.metaText} numberOfLines={1}>
                    {item.propertyName}
                    {item.flatNumber ? ` • Flat ${item.flatNumber}` : ''}
                    {` • ${item.paymentMethod || 'Cash'}`}
                  </Text>
                </View>
                <StatusBadge
                  status={item.isMaintenanceLinked ? 'In Progress' : 'Active'}
                  label={item.category}
                  size="sm"
                />
              </View>

              <View style={styles.bottomRow}>
                <Text style={styles.dateText}>
                  {formatShortDate(item.expenseDate)}
                  {item.isMaintenanceLinked ? ' • Linked Maintenance' : ''}
                </Text>
                <Text style={styles.amountText}>{formatINR(item.amount)}</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <EmptyState
            iconName="wallet-outline"
            title="No expenses logged yet"
            description="Record electricity bills, property taxes, cleaning, security, repairs, or insurance expenses to calculate accurate Net Rental Income."
            actionLabel={
              searchQuery || categoryFilter !== 'All' || selectedPropertyId || periodMode !== 'ALL'
                ? 'Reset Filters'
                : 'Add Expense'
            }
            onActionPress={
              searchQuery || categoryFilter !== 'All' || selectedPropertyId || periodMode !== 'ALL'
                ? resetFilters
                : () =>
                    navigation?.navigate(STACK_ROUTES.ADD_EXPENSE, {
                      propertyId: selectedPropertyId || undefined,
                    })
            }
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
  periodRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  periodChip: {
    flex: 1,
    paddingVertical: SPACING.SM,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    alignItems: 'center',
  },
  periodChipActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  periodChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  periodChipTextActive: {
    color: COLORS.white,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  kpiHalf: {
    flex: 1,
    marginBottom: 0,
  },
  propChipRow: {
    gap: SPACING.SM,
    paddingBottom: SPACING.SM,
  },
  propChip: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  propChipActive: {
    backgroundColor: COLORS.secondaryEmerald,
    borderColor: COLORS.secondaryEmerald,
  },
  propChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  propChipTextActive: {
    color: COLORS.white,
  },
  searchSpacing: {
    marginBottom: SPACING.MD,
  },
  filterSpacing: {
    marginBottom: SPACING.MD,
  },
  addBtn: {
    marginBottom: SPACING.XL,
  },
  card: {
    ...COMPONENT_STYLES.propertyCard,
    marginBottom: SPACING.MD,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
  },
  titleText: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  metaText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 1,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.SM,
  },
  dateText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  amountText: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.error,
  },
});
