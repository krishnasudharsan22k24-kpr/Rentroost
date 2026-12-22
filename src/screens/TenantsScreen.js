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
import { searchTenants } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const FILTER_OPTIONS = ['All', 'Active', 'Inactive'];

/**
 * SQLite-backed tenant directory screen with search, Active/Inactive filters,
 * pull-to-refresh, focus reload, profile cards, and Add/Details navigation.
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
  const [tenantList, setTenantList] = useState(isControlled ? controlledList : []);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filterStateRef = useRef({ searchQuery, activeFilter });
  filterStateRef.current = { searchQuery, activeFilter };

  const loadTenants = useCallback(
    async (
      queryText = filterStateRef.current.searchQuery,
      statusFilter = filterStateRef.current.activeFilter,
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
        const rows = await searchTenants({
          query: queryText,
          status: statusFilter,
        });

        if (seq === requestSeqRef.current) {
          hasLoadedRef.current = true;
          setTenantList(rows);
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
    [isControlled, controlledList]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadTenants(searchQuery, activeFilter);
  }, [searchQuery, activeFilter, loadTenants]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadTenants(
        filterStateRef.current.searchQuery,
        filterStateRef.current.activeFilter
      );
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
  };

  const displayedTenants = useMemo(() => {
    if (!isControlled) return tenantList;
    const q = String(searchQuery || '').trim().toLowerCase();
    return controlledList.filter((item) => {
      const st = String(item.status || 'Active');
      const matchesFilter =
        activeFilter === 'All' ||
        st.toLowerCase() === activeFilter.toLowerCase();
      if (!matchesFilter) return false;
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
  }, [isControlled, controlledList, tenantList, searchQuery, activeFilter]);

  const hasFiltersActive = Boolean(searchQuery.trim()) || activeFilter !== 'All';

  return (
    <View style={styles.screen}>
      <Header
        title="Tenants"
        subtitle="Residents & Lease Profiles"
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
            onRefresh={() =>
              loadTenants(searchQuery, activeFilter, { isRefresh: true })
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
              onPress={() => loadTenants(searchQuery, activeFilter)}
              accessibilityRole="button"
              accessibilityLabel="Retry loading tenants"
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search name, mobile, property, or flat..."
          style={styles.searchSpacing}
        />

        <View style={styles.filterRow}>
          {FILTER_OPTIONS.map((option) => {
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
        </View>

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
            description="No tenant profiles matched your search or status filter."
            actionLabel="Reset Filters"
            onActionPress={handleResetFilters}
            style={styles.emptyCard}
          />
        ) : (
          <EmptyState
            iconName="people-outline"
            title="No tenants found."
            description="Register a tenant and assign them to a vacant flat to track rent and occupancy."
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
  searchSpacing: {
    marginBottom: SPACING.MD,
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.LG,
  },
  filterChip: {
    flex: 1,
    paddingVertical: SPACING.SM,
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
  filterChipTextSelected: {
    color: COLORS.white,
  },
  addButton: {
    marginBottom: SPACING.XL,
  },
  emptyCard: {
    marginBottom: SPACING.LG,
  },
});
