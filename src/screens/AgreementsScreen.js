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
  FilterChipRow,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import { searchAgreements } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { AGREEMENT_STATUSES } from '../utils/validators';

const AGREEMENT_FILTER_OPTIONS = ['All', ...AGREEMENT_STATUSES];

/**
 * SQLite-backed rental agreements listing screen with live date-based status
 * calculation (including 30-day Expiring Soon window), search, and status filtering.
 */
export default function AgreementsScreen({ navigation, route, agreements: propOverride }) {
  const controlledList = Array.isArray(propOverride)
    ? propOverride
    : Array.isArray(route?.params?.agreements)
    ? route.params.agreements
    : null;
  const isControlled = Array.isArray(controlledList);
  const filterTenantId = route?.params?.tenantId || route?.params?.tenant?.id || '';
  const filterPropertyId = route?.params?.propertyId || '';

  const [searchQuery, setSearchQuery] = useState('');
  const [activeStatus, setActiveStatus] = useState('All');
  const [agreementList, setAgreementList] = useState(isControlled ? controlledList : []);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filterRef = useRef({ searchQuery, activeStatus });
  filterRef.current = { searchQuery, activeStatus };

  const loadAgreements = useCallback(
    async (
      queryText = filterRef.current.searchQuery,
      statusFilter = filterRef.current.activeStatus,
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
        let rows = await searchAgreements({
          query: queryText,
          status: statusFilter,
        });

        if (filterTenantId) {
          rows = rows.filter((item) => item.tenantId === filterTenantId);
        }
        if (filterPropertyId) {
          rows = rows.filter((item) => item.propertyId === filterPropertyId);
        }

        if (seq === requestSeqRef.current) {
          hasLoadedRef.current = true;
          setAgreementList(rows);
        }
      } catch (error) {
        if (seq === requestSeqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load rental agreements from SQLite database.'
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlled, filterTenantId, filterPropertyId]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadAgreements(searchQuery, activeStatus);
  }, [searchQuery, activeStatus, loadAgreements]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadAgreements(filterRef.current.searchQuery, filterRef.current.activeStatus);
    });
    return unsubscribe;
  }, [navigation, loadAgreements]);

  const displayedAgreements = useMemo(() => {
    if (!isControlled) return agreementList;
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return controlledList.filter((item) => {
      const status = String(item.status || 'Active');
      const matchesStatus =
        activeStatus === 'All' ||
        status.toLowerCase() === activeStatus.toLowerCase();
      if (!matchesStatus) return false;
      if (!normalizedQuery) return true;

      return [
        item.agreementNumber,
        item.tenantName,
        item.propertyName,
        item.flatNumber,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery));
    });
  }, [isControlled, controlledList, agreementList, activeStatus, searchQuery]);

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

  const hasFiltersActive = Boolean(searchQuery.trim()) || activeStatus !== 'All';

  return (
    <View style={styles.screen}>
      <Header
        title="Rental Agreements"
        subtitle={
          route?.params?.tenant?.fullName
            ? `Contracts for ${route.params.tenant.fullName}`
            : 'Lease Contracts & Terms'
        }
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() =>
              goTo(
                STACK_ROUTES.ADD_AGREEMENT,
                filterTenantId
                  ? { tenantId: filterTenantId, tenant: route?.params?.tenant }
                  : undefined
              )
            }
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Agreement"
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
            onRefresh={() =>
              loadAgreements(searchQuery, activeStatus, { isRefresh: true })
            }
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
              onPress={() => loadAgreements(searchQuery, activeStatus)}
              accessibilityRole="button"
              accessibilityLabel="Retry loading agreements"
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search agreement number, tenant, property, or flat..."
          style={styles.searchBar}
        />

        <FilterChipRow
          options={AGREEMENT_FILTER_OPTIONS}
          selectedValue={activeStatus}
          onSelect={setActiveStatus}
          scrollable
        />

        <CustomButton
          title="Add Agreement"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={() =>
            goTo(
              STACK_ROUTES.ADD_AGREEMENT,
              filterTenantId
                ? { tenantId: filterTenantId, tenant: route?.params?.tenant }
                : undefined
            )
          }
          fullWidth
          style={styles.addButton}
        />

        <SectionHeader
          title="Agreements List"
          subtitle={`${displayedAgreements.length} ${
            displayedAgreements.length === 1 ? 'agreement' : 'agreements'
          }`}
        />

        {loading ? (
          <LoadingIndicator message="Loading rental agreements..." />
        ) : displayedAgreements.length > 0 ? (
          displayedAgreements.map((item, idx) => (
            <TouchableOpacity
              key={item.id || `agreement-${idx}`}
              style={styles.agreementCard}
              onPress={() =>
                goTo(STACK_ROUTES.AGREEMENT_DETAILS, {
                  agreementId: item.id,
                  agreement: item,
                })
              }
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`Agreement ${item.agreementNumber}`}
            >
              <View style={styles.cardTop}>
                <View style={styles.cardCopy}>
                  <Text style={styles.agreementNo}>{item.agreementNumber}</Text>
                  <Text style={styles.tenantTitle}>{item.tenantName}</Text>
                  <Text style={styles.unitMeta}>
                    {item.propertyName} • Flat {item.flatNumber}
                  </Text>
                </View>
                <StatusBadge status={item.status || 'Active'} size="sm" />
              </View>

              <View style={styles.cardBottom}>
                <View style={styles.termWrap}>
                  <Text style={styles.termText}>
                    {formatShortDate(item.startDate)} → {formatShortDate(item.endDate)}
                  </Text>
                  {item.status === 'Expiring Soon' &&
                  item.daysRemaining !== null &&
                  item.daysRemaining >= 0 ? (
                    <Text style={styles.expiringNote}>
                      Expires in {item.daysRemaining}{' '}
                      {item.daysRemaining === 1 ? 'day' : 'days'}
                    </Text>
                  ) : item.documentUri ? (
                    <Text style={styles.pdfHint}>PDF Attached</Text>
                  ) : null}
                </View>
                <Text style={styles.rentValue}>{formatINR(item.monthlyRent)}/mo</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : hasFiltersActive ? (
          <EmptyState
            iconName="search"
            title="No matching agreements"
            description="No rental agreements match your search or status filter."
            actionLabel="Reset Filters"
            onActionPress={() => {
              setSearchQuery('');
              setActiveStatus('All');
            }}
          />
        ) : (
          <EmptyState
            iconName="document-text-outline"
            title="No rental agreements yet"
            description="Create a rental agreement linked to an active tenant assignment to track lease terms, PDFs, and expiry dates."
            actionLabel="Add Agreement"
            onActionPress={() =>
              goTo(
                STACK_ROUTES.ADD_AGREEMENT,
                filterTenantId
                  ? { tenantId: filterTenantId, tenant: route?.params?.tenant }
                  : undefined
              )
            }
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
  searchBar: {
    marginBottom: SPACING.MD,
  },
  addButton: {
    marginBottom: SPACING.XL,
  },
  agreementCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
    gap: SPACING.SM,
  },
  cardCopy: {
    flex: 1,
  },
  agreementNo: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  tenantTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  unitMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.SM,
  },
  termWrap: {
    flex: 1,
  },
  termText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  expiringNote: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: '700',
    marginTop: 2,
  },
  pdfHint: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryEmerald,
    fontWeight: '600',
    marginTop: 2,
  },
  rentValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  emptyCard: {
    marginBottom: SPACING.LG,
  },
});
