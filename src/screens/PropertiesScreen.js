import { useCallback, useEffect, useRef, useState } from 'react';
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
  PropertyCard,
  SearchBar,
  SectionHeader,
} from '../components';
import { getAllProperties, searchProperties } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * SQLite-backed property listing screen supporting search, live occupancy stats,
 * pull-to-refresh, focus reload, empty states, and Add/Details navigation.
 */
export default function PropertiesScreen({ navigation, route, properties: propOverride }) {
  const isControlled = Array.isArray(propOverride);

  const [searchQuery, setSearchQuery] = useState('');
  const [propertyList, setPropertyList] = useState(isControlled ? propOverride : []);
  const [loading, setLoading] = useState(!isControlled);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const requestSeqRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const queryRef = useRef(searchQuery);
  queryRef.current = searchQuery;

  const loadProperties = useCallback(
    async (queryText = queryRef.current, { isRefresh = false } = {}) => {
      if (isControlled) {
        const q = String(queryText || '').trim().toLowerCase();
        const filtered = q
          ? propOverride.filter((item) =>
              [item.name, item.address, item.city, item.state, item.pinCode, item.propertyType]
                .filter(Boolean)
                .some((field) => String(field).toLowerCase().includes(q))
            )
          : propOverride;
        setPropertyList(filtered);
        setLoading(false);
        return;
      }

      const seq = ++requestSeqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedOnceRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const trimmed = String(queryText || '').trim();
        const rows = trimmed
          ? await searchProperties(trimmed)
          : await getAllProperties();

        if (seq === requestSeqRef.current) {
          hasLoadedOnceRef.current = true;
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
    [isControlled, propOverride]
  );

  // Sync route feedback banner cleanly once when redirected back from Add/Delete
  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  // Reload from SQLite whenever search query changes
  useEffect(() => {
    loadProperties(searchQuery);
  }, [searchQuery, loadProperties]);

  // Reload when navigating back to Properties tab/screen
  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadProperties(queryRef.current);
    });
    return unsubscribe;
  }, [navigation, loadProperties]);

  const goTo = (routeName, params) => {
    if (navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(routeName, params);
    }
  };

  const hasSearch = Boolean(searchQuery.trim());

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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadProperties(searchQuery, { isRefresh: true })}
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
              onPress={() => loadProperties(searchQuery)}
              accessibilityRole="button"
              accessibilityLabel="Retry loading properties"
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search properties by name, address, city, or PIN..."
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
          subtitle={`${propertyList.length} ${
            propertyList.length === 1 ? 'property' : 'properties'
          }`}
        />

        {loading ? (
          <LoadingIndicator message="Loading saved properties..." />
        ) : propertyList.length > 0 ? (
          propertyList.map((item, index) => (
            <PropertyCard
              key={item.id || `property-${index}`}
              property={item}
              onPressDetails={() =>
                goTo(STACK_ROUTES.PROPERTY_DETAILS, {
                  propertyId: item.id,
                  property: item,
                })
              }
            />
          ))
        ) : hasSearch ? (
          <EmptyState
            iconName="search"
            title="No matching properties"
            description={`No saved properties matched "${searchQuery.trim()}".`}
            actionLabel="Clear Search"
            onActionPress={() => setSearchQuery('')}
            style={styles.emptyCard}
          />
        ) : (
          <EmptyState
            iconName="business-outline"
            title="No properties found."
            description="Add your first rental property to manage flats, tenants, and monthly rent in one place."
            actionLabel="Add Property"
            onActionPress={() => goTo(STACK_ROUTES.ADD_PROPERTY)}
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
    marginBottom: SPACING.LG,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderWidth: 1,
    borderColor: COLORS.error,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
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
  emptyCard: {
    marginBottom: SPACING.LG,
  },
});
