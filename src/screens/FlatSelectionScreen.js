import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState, Header, SearchBar, SectionHeader, StatusBadge } from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

/**
 * Flat selection screen filtered to the chosen property.
 * Occupied flats cannot be assigned to a new tenant unless explicitly matching allowOccupiedFlatId.
 */
export default function FlatSelectionScreen({
  navigation,
  route,
  property: propItem,
  flats: propFlats,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const property = propItem || route?.params?.property || { id: '', name: 'Selected Property' };
  const returnRoute = route?.params?.returnRoute || STACK_ROUTES.ADD_TENANT;
  const selectedFlatId = route?.params?.selectedFlatId || '';
  const allowOccupiedFlatId = route?.params?.allowOccupiedFlatId || '';

  const propertyFlats = useMemo(() => {
    const rawFlats = Array.isArray(propFlats)
      ? propFlats
      : Array.isArray(route?.params?.flats)
      ? route.params.flats
      : [];

    if (!property?.id) return rawFlats;
    return rawFlats.filter(
      (flat) => !flat.propertyId || flat.propertyId === property.id
    );
  }, [propFlats, route?.params?.flats, property?.id]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredFlats = useMemo(() => {
    if (!normalizedQuery) return propertyFlats;
    return propertyFlats.filter((flat) =>
      [
        flat.flatNumber,
        flat.floorNumber !== undefined ? `floor ${flat.floorNumber}` : '',
        flat.status,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery))
    );
  }, [propertyFlats, normalizedQuery]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSelectFlat = (flat) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate({
        name: returnRoute,
        params: { selectedFlat: flat },
        merge: true,
      });
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Select Flat"
        subtitle={property.name || 'Choose Flat Unit'}
        showBack
        onBackPress={handleBack}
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
          placeholder="Search flat number or floor..."
          style={styles.searchSpacing}
        />

        <SectionHeader
          title={`Flats in ${property.name || 'Property'}`}
          subtitle={`${filteredFlats.length} ${filteredFlats.length === 1 ? 'flat' : 'flats'}`}
        />

        {filteredFlats.length > 0 ? (
          filteredFlats.map((flat, idx) => {
            const flatKey = flat.id || flat.flatNumber;
            const statusText = String(flat.status || 'Vacant');
            const isOccupied = statusText.toLowerCase() === 'occupied';
            const isCurrentAllowed =
              Boolean(allowOccupiedFlatId) && flatKey === allowOccupiedFlatId;
            const isSelectable = !isOccupied || isCurrentAllowed;
            const isSelected = Boolean(selectedFlatId) && flatKey === selectedFlatId;
            const floorText =
              Number(flat.floorNumber) === 0
                ? 'Ground Floor'
                : `Floor ${flat.floorNumber ?? '—'}`;

            return (
              <TouchableOpacity
                key={flatKey || `select-flat-${idx}`}
                style={[
                  styles.flatOptionCard,
                  isSelected ? styles.flatOptionSelected : null,
                  !isSelectable ? styles.flatOptionDisabled : null,
                ]}
                onPress={() => isSelectable && handleSelectFlat(flat)}
                disabled={!isSelectable}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityState={{ disabled: !isSelectable, selected: isSelected }}
                accessibilityLabel={`Flat ${flat.flatNumber}, ${statusText}`}
              >
                <View style={styles.iconBox}>
                  <Ionicons name="home-outline" size={18} color={COLORS.primaryNavy} />
                </View>

                <View style={styles.flatBody}>
                  <Text style={styles.flatTitle}>Flat {flat.flatNumber}</Text>
                  <Text style={styles.flatMeta}>
                    {floorText} • {formatINR(flat.monthlyRent)}/mo
                  </Text>
                  {!isSelectable ? (
                    <Text style={styles.occupiedNotice}>
                      Occupied — unavailable for a new tenant
                    </Text>
                  ) : null}
                </View>

                {isSelected ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={COLORS.secondaryEmerald}
                  />
                ) : (
                  <StatusBadge
                    status={isOccupied ? 'Occupied' : 'Vacant'}
                    size="sm"
                  />
                )}
              </TouchableOpacity>
            );
          })
        ) : propertyFlats.length === 0 ? (
          <EmptyState
            iconName="layers-outline"
            title="No flats available"
            description={`No flats found for "${property.name}". Add flats first or connect SQLite storage in Modules 10–12.`}
            actionLabel="Add Flat"
            onActionPress={() =>
              navigation?.navigate(STACK_ROUTES.ADD_FLAT, { property })
            }
          />
        ) : (
          <EmptyState
            iconName="search"
            title="No matching flats"
            description={`No flats matched "${searchQuery}".`}
            actionLabel="Clear Search"
            onActionPress={() => setSearchQuery('')}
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
  searchSpacing: {
    marginBottom: SPACING.LG,
  },
  flatOptionCard: {
    ...COMPONENT_STYLES.whiteCard,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  flatOptionSelected: {
    borderColor: COLORS.secondaryEmerald,
    borderWidth: 1.5,
    backgroundColor: COLORS.secondaryEmeraldSoft,
  },
  flatOptionDisabled: {
    opacity: 0.62,
    backgroundColor: COLORS.surfaceAlt,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flatBody: {
    flex: 1,
  },
  flatTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  flatMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  occupiedNotice: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.error,
    marginTop: 3,
  },
});
