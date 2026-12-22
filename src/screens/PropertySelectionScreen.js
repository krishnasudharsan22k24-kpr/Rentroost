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
  EmptyState,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import { getAllProperties, searchProperties } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * SQLite-backed property selection screen used during tenant registration.
 */
export default function PropertySelectionScreen({
  navigation,
  route,
  properties: propItems,
}) {
  const controlledItems = Array.isArray(propItems)
    ? propItems
    : Array.isArray(route?.params?.properties)
    ? route.params.properties
    : null;
  const isControlled = Array.isArray(controlledItems);

  const [searchQuery, setSearchQuery] = useState('');
  const [propertyList, setPropertyList] = useState(isControlled ? controlledItems : []);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const returnRoute = route?.params?.returnRoute || STACK_ROUTES.ADD_TENANT;
  const selectedPropertyId = route?.params?.selectedPropertyId || '';

  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const queryRef = useRef(searchQuery);
  queryRef.current = searchQuery;

  const loadProperties = useCallback(
    async (queryText = queryRef.current, { isRefresh = false } = {}) => {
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
        const trimmed = String(queryText || '').trim();
        const rows = trimmed
          ? await searchProperties(trimmed)
          : await getAllProperties();

        if (seq === requestSeqRef.current) {
          hasLoadedRef.current = true;
          setPropertyList(rows);
        }
      } catch (error) {
        if (seq === requestSeqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load properties from SQLite database.'
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlled, controlledItems]
  );

  useEffect(() => {
    loadProperties(searchQuery);
  }, [searchQuery, loadProperties]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadProperties(queryRef.current);
    });
    return unsubscribe;
  }, [navigation, loadProperties]);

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

  const displayedProperties = useMemo(() => {
    if (!isControlled) return propertyList;
    const q = String(searchQuery || '').trim().toLowerCase();
    if (!q) return controlledItems;
    return controlledItems.filter((item) =>
      [item.name, item.city, item.address, item.propertyType]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [isControlled, controlledItems, propertyList, searchQuery]);

  const hasSearch = Boolean(searchQuery.trim());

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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadProperties(searchQuery, { isRefresh: true })}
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
              style={styles.errorIcon}
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search properties by name or city..."
          style={styles.searchSpacing}
        />

        <SectionHeader
          title="Available Properties"
          subtitle={`${displayedProperties.length} ${
            displayedProperties.length === 1 ? 'property' : 'properties'
          }`}
        />

        {loading ? (
          <LoadingIndicator message="Loading saved properties..." />
        ) : displayedProperties.length > 0 ? (
          displayedProperties.map((item, idx) => {
            const isSelected =
              selectedPropertyId &&
              (item.id === selectedPropertyId || item.name === selectedPropertyId);
            const locationText =
              [item.address, item.city].filter(Boolean).join(', ') || 'No address';
            const vacantCount = Number(item.vacantFlats ?? 0);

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
                    status={vacantCount > 0 ? 'Vacant' : 'Inactive'}
                    label={
                      item.totalFlats !== undefined
                        ? `${vacantCount} Vacant • ${item.totalFlats} Total`
                        : 'Select'
                    }
                    size="sm"
                  />
                )}
              </TouchableOpacity>
            );
          })
        ) : hasSearch ? (
          <EmptyState
            iconName="search"
            title="No matching properties"
            description={`No properties matched "${searchQuery.trim()}".`}
            actionLabel="Clear Search"
            onActionPress={() => setSearchQuery('')}
          />
        ) : (
          <EmptyState
            iconName="business-outline"
            title="No properties available"
            description="No properties have been added yet. Create a property before assigning tenants."
            actionLabel="Add Property"
            onActionPress={() => navigation?.navigate(STACK_ROUTES.ADD_PROPERTY)}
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
  errorIcon: {
    marginRight: SPACING.SM,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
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
