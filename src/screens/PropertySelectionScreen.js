import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState, Header, SearchBar, SectionHeader, StatusBadge } from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Property selection screen used during tenant registration and editing.
 * Prepared to load persisted properties from SQLite in Modules 10-12.
 */
export default function PropertySelectionScreen({
  navigation,
  route,
  properties: propItems,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const returnRoute = route?.params?.returnRoute || STACK_ROUTES.ADD_TENANT;
  const selectedPropertyId = route?.params?.selectedPropertyId || '';

  const propertyList = useMemo(() => {
    if (Array.isArray(propItems)) return propItems;
    if (Array.isArray(route?.params?.properties)) return route.params.properties;
    return [];
  }, [propItems, route?.params?.properties]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProperties = useMemo(() => {
    if (!normalizedQuery) return propertyList;
    return propertyList.filter((item) =>
      [item.name, item.city, item.address, item.propertyType]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery))
    );
  }, [propertyList, normalizedQuery]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSelectProperty = (property) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate({
        name: returnRoute,
        params: {
          selectedProperty: property,
          selectedFlat: null,
        },
        merge: true,
      });
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Select Property"
        subtitle="Choose Rental Building"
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
          placeholder="Search properties by name or city..."
          style={styles.searchSpacing}
        />

        <SectionHeader
          title="Available Properties"
          subtitle={`${filteredProperties.length} available`}
        />

        {filteredProperties.length > 0 ? (
          filteredProperties.map((item, idx) => {
            const isSelected =
              selectedPropertyId &&
              (item.id === selectedPropertyId || item.name === selectedPropertyId);
            const locationText =
              [item.address, item.city].filter(Boolean).join(', ') || 'No address';

            return (
              <TouchableOpacity
                key={item.id || `select-prop-${idx}`}
                style={[styles.optionCard, isSelected ? styles.optionCardSelected : null]}
                onPress={() => handleSelectProperty(item)}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityState={{ selected: Boolean(isSelected) }}
                accessibilityLabel={`Select property ${item.name}`}
              >
                <View style={styles.iconBox}>
                  <Ionicons name="business-outline" size={20} color={COLORS.primaryNavy} />
                </View>

                <View style={styles.optionBody}>
                  <Text style={styles.optionTitle}>{item.name}</Text>
                  <Text style={styles.optionMeta} numberOfLines={1}>
                    {locationText}
                  </Text>
                </View>

                {isSelected ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={COLORS.secondaryEmerald}
                  />
                ) : (
                  <StatusBadge
                    status={Number(item.vacantFlats) > 0 ? 'Vacant' : 'Active'}
                    label={
                      item.totalFlats !== undefined
                        ? `${item.totalFlats} Flats`
                        : 'Select'
                    }
                    size="sm"
                  />
                )}
              </TouchableOpacity>
            );
          })
        ) : propertyList.length === 0 ? (
          <EmptyState
            iconName="business-outline"
            title="No properties available"
            description="No properties are available yet. Add a property or connect SQLite storage in Modules 10–12."
            actionLabel="Add Property"
            onActionPress={() => navigation?.navigate(STACK_ROUTES.ADD_PROPERTY)}
          />
        ) : (
          <EmptyState
            iconName="search"
            title="No matching properties"
            description={`No properties matched "${searchQuery}".`}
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
  optionCard: {
    ...COMPONENT_STYLES.whiteCard,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  optionCardSelected: {
    borderColor: COLORS.secondaryEmerald,
    borderWidth: 1.5,
    backgroundColor: COLORS.secondaryEmeraldSoft,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionBody: {
    flex: 1,
  },
  optionTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  optionMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
});
