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
import { getFlatsByPropertyId, getPropertyById } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

/**
 * SQLite-backed flat selection screen showing vacant flats for a selected property.
 * Occupied flats cannot be selected for a new tenant assignment.
 */
export default function FlatSelectionScreen({
  navigation,
  route,
  property: propItem,
  flats: propFlats,
}) {
  const controlledFlats = Array.isArray(propFlats)
    ? propFlats
    : Array.isArray(route?.params?.flats)
    ? route.params.flats
    : null;
  const isControlled = Array.isArray(controlledFlats);

  const initialProperty = propItem || route?.params?.property || { id: '', name: 'Selected Property' };
  const propertyId = route?.params?.propertyId || initialProperty?.id || '';
  const returnRoute = route?.params?.returnRoute || STACK_ROUTES.ADD_TENANT;
  const selectedFlatId = route?.params?.selectedFlatId || '';
  const allowOccupiedFlatId = route?.params?.allowOccupiedFlatId || '';

  const [propertyRecord, setPropertyRecord] = useState(initialProperty);
  const [rawFlats, setRawFlats] = useState(isControlled ? controlledFlats : []);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(!isControlled && Boolean(propertyId));
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);

  const loadFlats = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isControlled) {
        setRawFlats(controlledFlats);
        setLoading(false);
        return;
      }

      if (!propertyId) {
        setRawFlats([]);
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
        const [propRow, propertyFlats] = await Promise.all([
          getPropertyById(propertyId),
          getFlatsByPropertyId(propertyId),
        ]);

        if (seq !== requestSeqRef.current) return;

        if (propRow) {
          setPropertyRecord(propRow);
        }
        setRawFlats(propertyFlats);
        hasLoadedRef.current = true;
      } catch (error) {
        if (seq === requestSeqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load flats from SQLite database.'
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isControlled, controlledFlats, propertyId]
  );

  useEffect(() => {
    loadFlats();
  }, [loadFlats]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadFlats();
    });
    return unsubscribe;
  }, [navigation, loadFlats]);

  const { scopedFlats, hiddenOccupiedCount } = useMemo(() => {
    const forProperty = !propertyId
      ? rawFlats
      : rawFlats.filter((flat) => !flat.propertyId || flat.propertyId === propertyId);

    if (isControlled) {
      return { scopedFlats: forProperty, hiddenOccupiedCount: 0 };
    }

    let occupiedExcluded = 0;
    const vacantOnly = forProperty.filter((flat) => {
      const statusLower = String(flat.status || 'Vacant').trim().toLowerCase();
      const flatKey = flat.id || flat.flatNumber;
      const isAllowedException =
        Boolean(allowOccupiedFlatId) && flatKey === allowOccupiedFlatId;
      if (statusLower === 'vacant' || isAllowedException) {
        return true;
      }
      if (statusLower === 'occupied') {
        occupiedExcluded += 1;
      }
      return false;
    });

    return { scopedFlats: vacantOnly, hiddenOccupiedCount: occupiedExcluded };
  }, [rawFlats, propertyId, isControlled, allowOccupiedFlatId]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredFlats = useMemo(() => {
    if (!normalizedQuery) return scopedFlats;
    return scopedFlats.filter((flat) =>
      [
        flat.flatNumber,
        flat.floorNumber !== undefined ? `floor ${flat.floorNumber}` : '',
        flat.status,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery))
    );
  }, [scopedFlats, normalizedQuery]);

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

  const hasSearch = Boolean(normalizedQuery);

  return (
    <View style={styles.screen}>
      <Header
        title="Select Flat"
        subtitle={propertyRecord?.name || 'Choose Vacant Flat Unit'}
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
            onRefresh={() => loadFlats({ isRefresh: true })}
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
          placeholder="Search vacant flat number or floor..."
          style={styles.searchSpacing}
        />

        <SectionHeader
          title={`Flats in ${propertyRecord?.name || 'Property'}`}
          subtitle={
            hiddenOccupiedCount > 0
              ? `${filteredFlats.length} vacant • ${hiddenOccupiedCount} occupied hidden`
              : `${filteredFlats.length} ${
                  filteredFlats.length === 1 ? 'flat' : 'flats'
                }`
          }
        />

        {loading ? (
          <LoadingIndicator message="Loading vacant flats..." />
        ) : filteredFlats.length > 0 ? (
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
        ) : hasSearch ? (
          <EmptyState
            iconName="search"
            title="No matching flats"
            description={`No flats matched "${searchQuery.trim()}".`}
            actionLabel="Clear Search"
            onActionPress={() => setSearchQuery('')}
          />
        ) : (
          <EmptyState
            iconName="layers-outline"
            title={
              hiddenOccupiedCount > 0
                ? 'No vacant flats available'
                : 'No flats available'
            }
            description={
              hiddenOccupiedCount > 0
                ? `All ${hiddenOccupiedCount} flat(s) in "${propertyRecord?.name || 'this property'}" are currently occupied.`
                : `No vacant flats found for "${propertyRecord?.name || 'Selected Property'}". Add a flat first before assigning a tenant.`
            }
            actionLabel={hiddenOccupiedCount > 0 ? 'Manage Flats' : 'Add Flat'}
            onActionPress={() =>
              navigation?.navigate(
                hiddenOccupiedCount > 0
                  ? STACK_ROUTES.FLAT_MANAGEMENT
                  : STACK_ROUTES.ADD_FLAT,
                { propertyId: propertyRecord?.id || propertyId, property: propertyRecord }
              )
            }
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
