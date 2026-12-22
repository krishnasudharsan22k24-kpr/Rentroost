import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  EmptyState,
  Header,
  SearchBar,
  SectionHeader,
  StatusBadge,
  TenantCard,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const FILTER_OPTIONS = ['All', 'Active', 'Inactive'];

/**
 * Tenant directory screen with search, Active/Inactive filters,
 * profile cards, empty state, and navigation to AddTenant and TenantDetails.
 */
export default function TenantsScreen({ navigation, route, tenants }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  const tenantList = useMemo(() => {
    if (Array.isArray(tenants)) return tenants;
    if (Array.isArray(route?.params?.tenants)) return route.params.tenants;
    return [];
  }, [tenants, route?.params?.tenants]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredTenants = useMemo(() => {
    return tenantList.filter((item) => {
      const status = String(item.status || 'Active');
      const matchesFilter =
        activeFilter === 'All' ||
        status.toLowerCase() === activeFilter.toLowerCase();
      if (!matchesFilter) return false;

      if (!normalizedQuery) return true;
      return [
        item.fullName,
        item.mobile,
        item.propertyName,
        item.flatNumber !== undefined ? `flat ${item.flatNumber}` : '',
        item.flatNumber,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(normalizedQuery));
    });
  }, [tenantList, activeFilter, normalizedQuery]);

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveFilter('All');
  };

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
      >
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
          subtitle={`${filteredTenants.length} ${
            filteredTenants.length === 1 ? 'tenant' : 'tenants'
          }`}
        />

        {filteredTenants.length > 0 ? (
          filteredTenants.map((tenant, idx) => (
            <TenantCard
              key={tenant.id || `tenant-${idx}`}
              tenant={tenant}
              onPress={() =>
                goTo(STACK_ROUTES.TENANT_DETAILS, { tenant })
              }
            />
          ))
        ) : tenantList.length === 0 ? (
          <>
            <EmptyState
              iconName="people-outline"
              title="No tenants found."
              description="Tenant profiles will appear here once SQLite storage is integrated in Module 12."
              actionLabel="Add Tenant"
              onActionPress={() => goTo(STACK_ROUTES.ADD_TENANT)}
              style={styles.emptyCard}
            />

            <View style={styles.prototypeCard}>
              <View style={styles.prototypeHeader}>
                <Text style={styles.prototypeTitle}>Pre-Database UI Preview</Text>
                <StatusBadge status="In Progress" label="UI Prototype" size="sm" />
              </View>
              <Text style={styles.prototypeBody}>
                Inspect the Tenant Details, Edit Tenant, Payments, and Agreements
                navigation flow prior to SQLite integration.
              </Text>
              <CustomButton
                title="Preview Tenant Details Flow"
                variant="outlined"
                onPress={() =>
                  goTo(STACK_ROUTES.TENANT_DETAILS, { isPrototypePreview: true })
                }
                fullWidth
              />
            </View>
          </>
        ) : (
          <EmptyState
            iconName="search"
            title="No matching tenants"
            description="No tenant profiles matched your search or status filter."
            actionLabel="Reset Filters"
            onActionPress={handleResetFilters}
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
  prototypeCard: {
    ...COMPONENT_STYLES.whiteCard,
    backgroundColor: COLORS.surfaceAlt,
    marginBottom: SPACING.XXL,
  },
  prototypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  prototypeTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  prototypeBody: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
});
