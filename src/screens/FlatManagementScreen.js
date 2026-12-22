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
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

const FILTER_OPTIONS = ['All', 'Occupied', 'Vacant'];

/**
 * Displays and filters flats belonging to a selected property.
 */
export default function FlatManagementScreen({
  navigation,
  route,
  property: propItem,
  flats: propFlats,
}) {
  const property = propItem || route?.params?.property || { name: 'Selected Property' };
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  const flatsList = useMemo(() => {
    if (Array.isArray(propFlats)) return propFlats;
    if (Array.isArray(route?.params?.flats)) return route.params.flats;
    return [];
  }, [propFlats, route?.params?.flats]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredFlats = useMemo(() => {
    return flatsList.filter((flat) => {
      const status = String(flat.status || (flat.tenantName ? 'Occupied' : 'Vacant'));
      const matchesFilter =
        activeFilter === 'All' ||
        status.toLowerCase() === activeFilter.toLowerCase();
      if (!matchesFilter) return false;

      if (!normalizedQuery) return true;
      return [
        flat.flatNumber,
        flat.floorNumber !== undefined ? `floor ${flat.floorNumber}` : '',
        flat.tenantName,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(normalizedQuery));
    });
  }, [flatsList, activeFilter, normalizedQuery]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleAddFlat = () => {
    navigation?.navigate(STACK_ROUTES.ADD_FLAT, { property });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveFilter('All');
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Manage Flats"
        subtitle={property.name || 'Property Units'}
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={handleAddFlat}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Flat"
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
          placeholder="Search by flat number, floor, or tenant..."
          style={styles.searchSpacing}
        />

        {/* Occupancy Filter Chips */}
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
                accessibilityLabel={`Filter flats by ${option}`}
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
          title="Add Flat"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={handleAddFlat}
          fullWidth
          style={styles.addFlatButton}
        />

        <SectionHeader
          title="Flats List"
          subtitle={`${filteredFlats.length} ${filteredFlats.length === 1 ? 'flat' : 'flats'}`}
        />

        {filteredFlats.length > 0 ? (
          filteredFlats.map((flat, index) => {
            const occupancyStatus =
              flat.status || (flat.tenantName ? 'Occupied' : 'Vacant');
            const floorText =
              Number(flat.floorNumber) === 0
                ? 'Ground Floor'
                : `Floor ${flat.floorNumber ?? '—'}`;

            return (
              <View key={flat.id || `flat-${index}`} style={styles.flatCard}>
                <View style={styles.flatTopRow}>
                  <View style={styles.flatIdentity}>
                    <View style={styles.flatIconBox}>
                      <Ionicons name="home-outline" size={18} color={COLORS.primaryNavy} />
                    </View>
                    <View style={styles.flatTitleWrap}>
                      <Text style={styles.flatNumber}>Flat {flat.flatNumber}</Text>
                      <Text style={styles.floorLabel}>{floorText}</Text>
                    </View>
                  </View>

                  <StatusBadge status={occupancyStatus} size="sm" />
                </View>

                <View style={styles.flatBottomRow}>
                  <View style={styles.tenantWrap}>
                    <Text style={styles.metaCaption}>Tenant</Text>
                    <Text style={styles.tenantName} numberOfLines={1}>
                      {flat.tenantName || 'Vacant — No tenant assigned'}
                    </Text>
                  </View>

                  <View style={styles.rentWrap}>
                    <Text style={styles.metaCaption}>Monthly Rent</Text>
                    <Text style={styles.rentAmount}>
                      {formatINR(flat.monthlyRent)}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })
        ) : flatsList.length === 0 ? (
          <EmptyState
            iconName="layers-outline"
            title="No flats added yet"
            description={`Flats for "${property.name}" will appear here once SQLite persistence is connected in Modules 10–11.`}
            actionLabel="Add Flat"
            onActionPress={handleAddFlat}
          />
        ) : (
          <EmptyState
            iconName="funnel-outline"
            title="No matching flats"
            description="No flats match your current search or occupancy filter."
            actionLabel="Reset Filters"
            onActionPress={handleResetFilters}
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
  addFlatButton: {
    marginBottom: SPACING.XL,
  },
  flatCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  flatTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
    gap: SPACING.SM,
  },
  flatIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  flatIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.MD,
  },
  flatTitleWrap: {
    flex: 1,
  },
  flatNumber: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  floorLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  flatBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.MD,
  },
  tenantWrap: {
    flex: 1,
  },
  rentWrap: {
    alignItems: 'flex-end',
  },
  metaCaption: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  tenantName: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
  rentAmount: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
});
