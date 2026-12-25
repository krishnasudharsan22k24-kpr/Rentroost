import { useCallback, useEffect, useState } from 'react';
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
  EmptyState,
  FilterChipRow,
  Header,
  LoadingIndicator,
  MaintenanceCategoryPicker,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  getAllProperties,
  getAllTenants,
  getFlatsByPropertyId,
  getMaintenanceExpenses,
  getMaintenanceRequests,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { isValidISODate, MAINTENANCE_STATUS_FILTERS } from '../utils/validators';

/**
 * Full maintenance request history filterable by Property, Flat, Tenant,
 * Category, Status, Date range, and text query.
 */
export default function MaintenanceHistoryScreen({ navigation, route }) {
  const initialPropertyId = route?.params?.propertyId || '';
  const initialFlatId = route?.params?.flatId || '';
  const initialTenantId = route?.params?.tenantId || '';

  const [propertyId, setPropertyId] = useState(initialPropertyId);
  const [flatId, setFlatId] = useState(initialFlatId);
  const [tenantId, setTenantId] = useState(initialTenantId);
  const [category, setCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [properties, setProperties] = useState([]);
  const [flats, setFlats] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [requests, setRequests] = useState([]);
  const [expenseTotal, setExpenseTotal] = useState(0);

  const [pickerModal, setPickerModal] = useState(null); // 'property' | 'flat' | 'tenant' | null
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const loadHistory = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage('');

      try {
        const [propsList, tenantsList, flatList, items, expensesList] =
          await Promise.all([
            getAllProperties(),
            getAllTenants(),
            propertyId ? getFlatsByPropertyId(propertyId) : Promise.resolve([]),
            getMaintenanceRequests({
              status: statusFilter,
              category,
              propertyId,
              flatId,
              tenantId,
              startDate,
              endDate,
              query: searchQuery,
            }),
            getMaintenanceExpenses({
              propertyId,
              flatId,
              startDate,
              endDate,
            }),
          ]);

        setProperties(Array.isArray(propsList) ? propsList : []);
        setTenants(Array.isArray(tenantsList) ? tenantsList : []);
        setFlats(Array.isArray(flatList) ? flatList : []);
        setRequests(Array.isArray(items) ? items : []);

        const filteredSum = tenantId
          ? (items || []).reduce((acc, r) => acc + (Number(r.actualCost) || 0), 0)
          : (expensesList || []).reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
        setExpenseTotal(filteredSum);
      } catch (error) {
        setErrorMessage(
          error?.message || 'Unable to load maintenance history from SQLite.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [propertyId, flatId, tenantId, category, statusFilter, startDate, endDate, searchQuery]
  );

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') return undefined;
    return navigation.addListener('focus', () => loadHistory({ isRefresh: true }));
  }, [navigation, loadHistory]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const selectedProperty = properties.find((p) => p.id === propertyId);
  const selectedFlat = flats.find((f) => f.id === flatId);
  const selectedTenant = tenants.find((t) => t.id === tenantId);

  const dateRangeWarning =
    (startDate && !isValidISODate(startDate)) || (endDate && !isValidISODate(endDate))
      ? 'Use YYYY-MM-DD format for date filters.'
      : '';

  const hasFilters =
    Boolean(propertyId) ||
    Boolean(flatId) ||
    Boolean(tenantId) ||
    category !== 'All' ||
    statusFilter !== 'All' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    Boolean(searchQuery.trim());

  const handleResetFilters = () => {
    setPropertyId('');
    setFlatId('');
    setTenantId('');
    setCategory('All');
    setStatusFilter('All');
    setStartDate('');
    setEndDate('');
    setSearchQuery('');
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Maintenance History"
        subtitle="Filtered Repairs & Expenses"
        showBack
        onBackPress={handleBack}
        rightAction={
          <CustomButton
            title="+ New"
            variant="primary"
            size="sm"
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.ADD_MAINTENANCE, {
                propertyId,
                flatId,
                tenantId,
              })
            }
          />
        }
      />

      {loading ? (
        <LoadingIndicator message="Loading maintenance history..." fullScreen />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadHistory({ isRefresh: true })}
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
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search request title, flat, tenant, technician..."
            style={styles.searchSpacing}
          />

          <View style={styles.filterCard}>
            <View style={styles.filterBtnRow}>
              <TouchableOpacity
                style={styles.selectorChip}
                onPress={() => setPickerModal('property')}
                accessibilityRole="button"
                accessibilityLabel="Filter by Property"
              >
                <Text style={styles.selectorLabel}>Property</Text>
                <Text style={styles.selectorVal} numberOfLines={1}>
                  {selectedProperty ? selectedProperty.name : 'All Properties'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.selectorChip}
                onPress={() => propertyId && setPickerModal('flat')}
                disabled={!propertyId}
                accessibilityRole="button"
                accessibilityLabel="Filter by Flat"
              >
                <Text style={styles.selectorLabel}>Flat</Text>
                <Text style={styles.selectorVal} numberOfLines={1}>
                  {!propertyId
                    ? 'Any Flat'
                    : selectedFlat
                    ? `Flat ${selectedFlat.flatNumber}`
                    : 'All Flats'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.selectorChip}
                onPress={() => setPickerModal('tenant')}
                accessibilityRole="button"
                accessibilityLabel="Filter by Tenant"
              >
                <Text style={styles.selectorLabel}>Tenant</Text>
                <Text style={styles.selectorVal} numberOfLines={1}>
                  {selectedTenant ? selectedTenant.fullName : 'All Tenants'}
                </Text>
              </TouchableOpacity>
            </View>

            <MaintenanceCategoryPicker
              label="Category"
              includeAllOption
              selectedCategory={category}
              onSelect={setCategory}
              style={styles.catPickerSpacing}
            />

            <FilterChipRow
              label="Status"
              options={MAINTENANCE_STATUS_FILTERS}
              selectedValue={statusFilter}
              onSelect={setStatusFilter}
              scrollable
              style={styles.statusRow}
            />

            <View style={styles.dateRow}>
              <CustomInput
                label="From Date"
                value={startDate}
                onChangeText={setStartDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                style={styles.dateInput}
              />
              <CustomInput
                label="To Date"
                value={endDate}
                onChangeText={setEndDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                style={styles.dateInput}
              />
            </View>
            {dateRangeWarning ? (
              <Text style={styles.warnText}>{dateRangeWarning}</Text>
            ) : null}

            {hasFilters ? (
              <CustomButton
                title="Reset All Filters"
                variant="outlined"
                size="sm"
                onPress={handleResetFilters}
                fullWidth
              />
            ) : null}
          </View>

          <View style={styles.summaryStrip}>
            <View>
              <Text style={styles.summaryLabel}>Matching Requests</Text>
              <Text style={styles.summaryCount}>{requests.length}</Text>
            </View>
            <View style={styles.summaryRight}>
              <Text style={styles.summaryLabel}>Actual Spend</Text>
              <Text style={styles.summaryAmount}>{formatINR(expenseTotal)}</Text>
            </View>
          </View>

          <SectionHeader
            title="Repair Records"
            subtitle={`${requests.length} total`}
          />

          {requests.length > 0 ? (
            requests.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.card}
                onPress={() =>
                  navigation?.navigate(STACK_ROUTES.MAINTENANCE_DETAILS, {
                    maintenanceId: item.id,
                    maintenance: item,
                  })
                }
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Open maintenance history ${item.title}`}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.catText}>{item.category}</Text>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardMeta}>
                      {item.propertyName}
                      {item.flatNumber ? ` • Flat ${item.flatNumber}` : ''}
                      {item.tenantName ? ` • ${item.tenantName}` : ''}
                    </Text>
                  </View>
                  <View style={styles.badgeCol}>
                    <StatusBadge status={item.priority || 'MEDIUM'} size="sm" />
                    <StatusBadge
                      status={item.status || 'PENDING'}
                      label={item.statusLabel}
                      size="sm"
                    />
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <View style={styles.footerLeft}>
                    <Text style={styles.dateLine}>
                      Requested: {formatShortDate(item.requestDate)}
                    </Text>
                    {item.completionDate ? (
                      <Text style={styles.completedDateLine}>
                        Completed: {formatShortDate(item.completionDate)}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.footerRight}>
                    <Text style={styles.expenseValue}>
                      {formatINR(item.actualCost || 0)}
                    </Text>
                    <Text style={styles.expenseSubLabel}>Actual Expense</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          ) : (
            <EmptyState
              iconName="construct-outline"
              title="No Matching History"
              description={
                hasFilters
                  ? 'No maintenance requests matched your selected filters.'
                  : 'Maintenance records will appear here once requests are logged.'
              }
              actionLabel={hasFilters ? 'Reset Filters' : 'Log Request'}
              onActionPress={() =>
                hasFilters
                  ? handleResetFilters()
                  : navigation?.navigate(STACK_ROUTES.ADD_MAINTENANCE)
              }
            />
          )}
        </ScrollView>
      )}

      {/* Filter Selection Modal */}
      <Modal
        visible={Boolean(pickerModal)}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setPickerModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {pickerModal === 'property'
                  ? 'Filter by Property'
                  : pickerModal === 'flat'
                  ? 'Filter by Flat'
                  : 'Filter by Tenant'}
              </Text>
              <TouchableOpacity onPress={() => setPickerModal(null)}>
                <Ionicons name="close" size={22} color={COLORS.primaryText} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {pickerModal === 'property' ? (
                <>
                  <TouchableOpacity
                    style={styles.modalRow}
                    onPress={() => {
                      setPropertyId('');
                      setFlatId('');
                      setPickerModal(null);
                    }}
                  >
                    <Text style={styles.modalRowTitle}>All Properties</Text>
                  </TouchableOpacity>
                  {properties.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={styles.modalRow}
                      onPress={() => {
                        setPropertyId(p.id);
                        setFlatId('');
                        setPickerModal(null);
                      }}
                    >
                      <Text style={styles.modalRowTitle}>{p.name}</Text>
                    </TouchableOpacity>
                  ))}
                </>
              ) : null}

              {pickerModal === 'flat' ? (
                <>
                  <TouchableOpacity
                    style={styles.modalRow}
                    onPress={() => {
                      setFlatId('');
                      setPickerModal(null);
                    }}
                  >
                    <Text style={styles.modalRowTitle}>All Flats</Text>
                  </TouchableOpacity>
                  {flats.map((f) => (
                    <TouchableOpacity
                      key={f.id}
                      style={styles.modalRow}
                      onPress={() => {
                        setFlatId(f.id);
                        setPickerModal(null);
                      }}
                    >
                      <Text style={styles.modalRowTitle}>Flat {f.flatNumber}</Text>
                    </TouchableOpacity>
                  ))}
                </>
              ) : null}

              {pickerModal === 'tenant' ? (
                <>
                  <TouchableOpacity
                    style={styles.modalRow}
                    onPress={() => {
                      setTenantId('');
                      setPickerModal(null);
                    }}
                  >
                    <Text style={styles.modalRowTitle}>All Tenants</Text>
                  </TouchableOpacity>
                  {tenants.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      style={styles.modalRow}
                      onPress={() => {
                        setTenantId(t.id);
                        setPickerModal(null);
                      }}
                    >
                      <Text style={styles.modalRowTitle}>{t.fullName}</Text>
                    </TouchableOpacity>
                  ))}
                </>
              ) : null}
            </ScrollView>
            <CustomButton
              title="Close"
              variant="outlined"
              onPress={() => setPickerModal(null)}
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
  searchSpacing: {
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
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  filterCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  filterBtnRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  selectorChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.SM,
    backgroundColor: COLORS.surfaceAlt,
  },
  selectorLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 9,
    color: COLORS.secondaryText,
  },
  selectorVal: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
    marginTop: 2,
  },
  catPickerSpacing: {
    marginBottom: SPACING.MD,
  },
  statusRow: {
    marginBottom: SPACING.MD,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  dateInput: {
    flex: 1,
    marginBottom: SPACING.SM,
  },
  warnText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.warning,
    marginBottom: SPACING.SM,
  },
  summaryStrip: {
    ...COMPONENT_STYLES.whiteCard,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.LG,
  },
  summaryLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  summaryCount: {
    ...TYPOGRAPHY.financialAmount,
    color: COLORS.primaryNavy,
  },
  summaryRight: {
    alignItems: 'flex-end',
  },
  summaryAmount: {
    ...TYPOGRAPHY.financialAmount,
    color: COLORS.error,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    marginBottom: SPACING.SM,
  },
  cardTitleWrap: {
    flex: 1,
  },
  catText: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  cardTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  cardMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  badgeCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.SM,
  },
  footerLeft: {
    flex: 1,
  },
  dateLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  completedDateLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    marginTop: 2,
  },
  footerRight: {
    alignItems: 'flex-end',
  },
  expenseValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  expenseSubLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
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
    maxHeight: '78%',
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
  },
  modalRow: {
    paddingVertical: SPACING.MD,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  modalRowTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
});
