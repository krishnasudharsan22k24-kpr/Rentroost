import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  EmptyState,
  FilterChipRow,
  Header,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { MAINTENANCE_STATUSES } from '../utils/validators';

const STATUS_FILTERS = ['All', ...MAINTENANCE_STATUSES];

/**
 * Maintenance request list screen with search, status filter, and navigation.
 */
export default function MaintenanceScreen({ navigation, route, requests }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStatus, setActiveStatus] = useState('All');

  const requestList = useMemo(() => {
    if (Array.isArray(requests)) return requests;
    if (Array.isArray(route?.params?.requests)) return route.params.requests;
    return [];
  }, [requests, route?.params?.requests]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredRequests = useMemo(() => {
    return requestList.filter((item) => {
      const status = String(item.status || 'Pending');
      const matchesStatus =
        activeStatus === 'All' ||
        status.toLowerCase() === activeStatus.toLowerCase();
      if (!matchesStatus) return false;
      if (!normalizedQuery) return true;

      return [
        item.title,
        item.tenantName,
        item.propertyName,
        item.flatNumber,
        item.category,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery));
    });
  }, [requestList, activeStatus, normalizedQuery]);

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

  return (
    <View style={styles.screen}>
      <Header
        title="Maintenance"
        subtitle="Repairs & Service Requests"
        showBack
        onBackPress={handleBack}
        rightAction={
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
          placeholder="Search title, category, property, or tenant..."
          style={styles.searchBar}
        />

        <FilterChipRow
          options={STATUS_FILTERS}
          selectedValue={activeStatus}
          onSelect={setActiveStatus}
          scrollable
        />

        <CustomButton
          title="Add Maintenance Request"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={() => goTo(STACK_ROUTES.ADD_MAINTENANCE)}
          fullWidth
          style={styles.addButton}
        />

        <SectionHeader
          title="Maintenance Requests"
          subtitle={`${filteredRequests.length} ${
            filteredRequests.length === 1 ? 'request' : 'requests'
          }`}
        />

        {filteredRequests.length > 0 ? (
          filteredRequests.map((item, idx) => (
            <TouchableOpacity
              key={item.id || `maint-${idx}`}
              style={styles.card}
              onPress={() =>
                goTo(STACK_ROUTES.MAINTENANCE_DETAILS, { maintenance: item })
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
                    {item.propertyName} • Flat {item.flatNumber}
                    {item.tenantName ? ` • ${item.tenantName}` : ''}
                  </Text>
                </View>
                <StatusBadge status={item.status || 'Pending'} size="sm" />
              </View>

              <View style={styles.cardBottom}>
                <Text style={styles.dateText}>{formatShortDate(item.requestDate)}</Text>
                <Text style={styles.costText}>
                  {formatINR(item.estimatedCost || 0)}
                </Text>
              </View>
            </TouchableOpacity>
          ))
        ) : requestList.length === 0 ? (
          <>
            <EmptyState
              iconName="construct-outline"
              title="No maintenance requests yet"
              description="Property repair logs and contractor costs will appear here once SQLite storage is connected."
              actionLabel="Add Maintenance Request"
              onActionPress={() => goTo(STACK_ROUTES.ADD_MAINTENANCE)}
              style={styles.emptyCard}
            />

            <View style={styles.prototypeCard}>
              <View style={styles.prototypeHeader}>
                <Text style={styles.prototypeTitle}>Pre-Database UI Preview</Text>
                <StatusBadge status="In Progress" label="UI Prototype" size="sm" />
              </View>
              <Text style={styles.prototypeBody}>
                Inspect Maintenance Details and interactive status updates prior to
                SQLite integration.
              </Text>
              <CustomButton
                title="Preview Maintenance Details"
                variant="outlined"
                onPress={() =>
                  goTo(STACK_ROUTES.MAINTENANCE_DETAILS, {
                    isPrototypePreview: true,
                  })
                }
                fullWidth
              />
            </View>
          </>
        ) : (
          <EmptyState
            iconName="search"
            title="No matching requests"
            description="No maintenance requests matched your search or status filter."
            actionLabel="Reset Filters"
            onActionPress={() => {
              setSearchQuery('');
              setActiveStatus('All');
            }}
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
  searchBar: {
    marginBottom: SPACING.MD,
  },
  addButton: {
    marginBottom: SPACING.XL,
  },
  card: {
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
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
  },
  dateText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  costText: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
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
