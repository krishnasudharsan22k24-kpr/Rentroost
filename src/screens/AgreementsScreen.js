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
import { AGREEMENT_STATUSES } from '../utils/validators';

const AGREEMENT_FILTER_OPTIONS = ['All', ...AGREEMENT_STATUSES];

/**
 * Rental agreements listing screen with search, status filtering,
 * empty state, and navigation to AddAgreement / AgreementDetails.
 */
export default function AgreementsScreen({ navigation, route, agreements }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStatus, setActiveStatus] = useState('All');

  const agreementList = useMemo(() => {
    if (Array.isArray(agreements)) return agreements;
    if (Array.isArray(route?.params?.agreements)) return route.params.agreements;
    return [];
  }, [agreements, route?.params?.agreements]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredAgreements = useMemo(() => {
    return agreementList.filter((item) => {
      const status = String(item.status || 'Active');
      const matchesStatus =
        activeStatus === 'All' ||
        status.toLowerCase() === activeStatus.toLowerCase();
      if (!matchesStatus) return false;
      if (!normalizedQuery) return true;

      return [
        item.agreementNumber,
        item.tenantName,
        item.propertyName,
        item.flatNumber,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery));
    });
  }, [agreementList, activeStatus, normalizedQuery]);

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
        title="Rental Agreements"
        subtitle="Lease Contracts & Terms"
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() => goTo(STACK_ROUTES.ADD_AGREEMENT)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Agreement"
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
          placeholder="Search agreement number, tenant, or property..."
          style={styles.searchBar}
        />

        <FilterChipRow
          options={AGREEMENT_FILTER_OPTIONS}
          selectedValue={activeStatus}
          onSelect={setActiveStatus}
          scrollable
        />

        <CustomButton
          title="Add Agreement"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={() => goTo(STACK_ROUTES.ADD_AGREEMENT)}
          fullWidth
          style={styles.addButton}
        />

        <SectionHeader
          title="Agreements List"
          subtitle={`${filteredAgreements.length} ${
            filteredAgreements.length === 1 ? 'agreement' : 'agreements'
          }`}
        />

        {filteredAgreements.length > 0 ? (
          filteredAgreements.map((item, idx) => (
            <TouchableOpacity
              key={item.id || `agreement-${idx}`}
              style={styles.agreementCard}
              onPress={() =>
                goTo(STACK_ROUTES.AGREEMENT_DETAILS, { agreement: item })
              }
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`Agreement ${item.agreementNumber}`}
            >
              <View style={styles.cardTop}>
                <View style={styles.cardCopy}>
                  <Text style={styles.agreementNo}>{item.agreementNumber}</Text>
                  <Text style={styles.tenantTitle}>{item.tenantName}</Text>
                  <Text style={styles.unitMeta}>
                    {item.propertyName} • Flat {item.flatNumber}
                  </Text>
                </View>
                <StatusBadge status={item.status || 'Active'} size="sm" />
              </View>

              <View style={styles.cardBottom}>
                <Text style={styles.termText}>
                  {formatShortDate(item.startDate)} → {formatShortDate(item.endDate)}
                </Text>
                <Text style={styles.rentValue}>{formatINR(item.monthlyRent)}/mo</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : agreementList.length === 0 ? (
          <>
            <EmptyState
              iconName="document-text-outline"
              title="No rental agreements yet"
              description="Lease contracts will appear here once SQLite agreement storage is integrated."
              actionLabel="Add Agreement"
              onActionPress={() => goTo(STACK_ROUTES.ADD_AGREEMENT)}
              style={styles.emptyCard}
            />

            <View style={styles.prototypeCard}>
              <View style={styles.prototypeHeader}>
                <Text style={styles.prototypeTitle}>Pre-Database UI Preview</Text>
                <StatusBadge status="In Progress" label="UI Prototype" size="sm" />
              </View>
              <Text style={styles.prototypeBody}>
                Preview Agreement Details and PDF Document selection before database
                integration.
              </Text>
              <CustomButton
                title="Preview Agreement Details"
                variant="outlined"
                onPress={() =>
                  goTo(STACK_ROUTES.AGREEMENT_DETAILS, { isPrototypePreview: true })
                }
                fullWidth
              />
            </View>
          </>
        ) : (
          <EmptyState
            iconName="search"
            title="No matching agreements"
            description="No rental agreements match your search or status filter."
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
  agreementCard: {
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
  agreementNo: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  tenantTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  unitMeta: {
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
  termText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  rentValue: {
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
