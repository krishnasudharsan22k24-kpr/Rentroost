import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  EmptyState,
  Header,
  PropertyCard,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Property listing screen supporting search, property cards, empty state,
 * and navigation to AddProperty and PropertyDetails.
 */
export default function PropertiesScreen({ navigation, route, properties }) {
  const [searchQuery, setSearchQuery] = useState('');

  const propertyList = useMemo(() => {
    if (Array.isArray(properties)) return properties;
    if (Array.isArray(route?.params?.properties)) return route.params.properties;
    return [];
  }, [properties, route?.params?.properties]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProperties = useMemo(() => {
    if (!normalizedQuery) return propertyList;
    return propertyList.filter((item) =>
      [item.name, item.address, item.city, item.propertyType]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(normalizedQuery))
    );
  }, [propertyList, normalizedQuery]);

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Properties"
        subtitle="Buildings & Rental Units"
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Property"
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
          placeholder="Search properties by name, city, or type..."
          style={styles.searchBar}
        />

        <CustomButton
          title="Add Property"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
          fullWidth
          style={styles.addButton}
        />

        <SectionHeader
          title="Your Properties"
          subtitle={`${filteredProperties.length} ${
            filteredProperties.length === 1 ? 'property' : 'properties'
          }`}
        />

        {filteredProperties.length > 0 ? (
          filteredProperties.map((item, index) => (
            <PropertyCard
              key={item.id || `property-${index}`}
              property={item}
              onPressDetails={() =>
                goTo(STACK_ROUTES.PROPERTY_DETAILS, { property: item })
              }
            />
          ))
        ) : propertyList.length === 0 ? (
          <>
            <EmptyState
              iconName="business-outline"
              title="No properties found."
              description="Property records are not saved yet. SQLite storage will be connected in Modules 10–11."
              actionLabel="Add Property"
              onActionPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
              style={styles.emptyCard}
            />

            <View style={styles.prototypeCard}>
              <View style={styles.prototypeHeader}>
                <Text style={styles.prototypeTitle}>Pre-Database UI Preview</Text>
                <StatusBadge status="In Progress" label="UI Prototype" size="sm" />
              </View>
              <Text style={styles.prototypeBody}>
                Explore Property Details, Edit Property, Delete confirmation dialog,
                Flat Management, and Add Flat screens before SQLite integration.
              </Text>
              <CustomButton
                title="Preview Property Details Flow"
                variant="outlined"
                onPress={() =>
                  goTo(STACK_ROUTES.PROPERTY_DETAILS, { isPrototypePreview: true })
                }
                fullWidth
              />
            </View>
          </>
        ) : (
          <EmptyState
            iconName="search"
            title="No matching properties"
            description={`No properties matched "${searchQuery}".`}
            actionLabel="Clear Search"
            onActionPress={() => setSearchQuery('')}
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
  searchBar: {
    marginBottom: SPACING.MD,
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
