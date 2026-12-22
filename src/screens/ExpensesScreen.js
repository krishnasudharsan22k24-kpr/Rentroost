import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  DashboardCard,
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
import { EXPENSE_CATEGORIES } from '../utils/validators';

const CATEGORY_FILTERS = ['All', ...EXPENSE_CATEGORIES];

/**
 * Property expense tracking screen with search, category filter,
 * INR total card, and navigation to AddExpense / ExpenseDetails.
 */
export default function ExpensesScreen({ navigation, route, expenses }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  const expenseList = useMemo(() => {
    if (Array.isArray(expenses)) return expenses;
    if (Array.isArray(route?.params?.expenses)) return route.params.expenses;
    return [];
  }, [expenses, route?.params?.expenses]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredExpenses = useMemo(() => {
    return expenseList.filter((item) => {
      const cat = String(item.category || 'Other');
      const matchesCat =
        activeCategory === 'All' ||
        cat.toLowerCase() === activeCategory.toLowerCase();
      if (!matchesCat) return false;
      if (!normalizedQuery) return true;

      return [item.title, item.category, item.propertyName, item.description]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery));
    });
  }, [expenseList, activeCategory, normalizedQuery]);

  const totalAmount = filteredExpenses.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );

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
        title="Expenses"
        subtitle="Property Outflows & Maintenance"
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.headerAddButton}
            onPress={() => goTo(STACK_ROUTES.ADD_EXPENSE)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add Expense"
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
        <DashboardCard
          title="Total Expenses"
          value={formatINR(totalAmount)}
          subtitle={`${filteredExpenses.length} expense ${
            filteredExpenses.length === 1 ? 'record' : 'records'
          }`}
          iconName="receipt-outline"
          iconColor={COLORS.error}
          iconBackgroundColor={COLORS.errorSoft}
          accentColor={COLORS.error}
        />

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search expense title, property, or category..."
          style={styles.searchBar}
        />

        <FilterChipRow
          options={CATEGORY_FILTERS}
          selectedValue={activeCategory}
          onSelect={setActiveCategory}
          scrollable
        />

        <CustomButton
          title="Add Expense"
          variant="primary"
          leftIcon={<Ionicons name="add-outline" size={20} color={COLORS.white} />}
          onPress={() => goTo(STACK_ROUTES.ADD_EXPENSE)}
          fullWidth
          style={styles.addButton}
        />

        <SectionHeader
          title="Expense History"
          subtitle={`${filteredExpenses.length} items`}
        />

        {filteredExpenses.length > 0 ? (
          filteredExpenses.map((item, idx) => (
            <TouchableOpacity
              key={item.id || `expense-${idx}`}
              style={styles.card}
              onPress={() => goTo(STACK_ROUTES.EXPENSE_DETAILS, { expense: item })}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`Expense ${item.title}`}
            >
              <View style={styles.cardTop}>
                <View style={styles.cardCopy}>
                  <Text style={styles.categoryText}>{item.category}</Text>
                  <Text style={styles.expenseTitle}>{item.title}</Text>
                  <Text style={styles.propertyText}>{item.propertyName}</Text>
                </View>
                <Text style={styles.amountText}>{formatINR(item.amount)}</Text>
              </View>

              <View style={styles.cardBottom}>
                <Text style={styles.dateText}>{formatShortDate(item.expenseDate)}</Text>
                {item.description ? (
                  <Text style={styles.descPreview} numberOfLines={1}>
                    {item.description}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))
        ) : expenseList.length === 0 ? (
          <>
            <EmptyState
              iconName="receipt-outline"
              title="No expenses recorded yet"
              description="Property repair and utility expenses will appear here once SQLite expense storage is connected."
              actionLabel="Add Expense"
              onActionPress={() => goTo(STACK_ROUTES.ADD_EXPENSE)}
              style={styles.emptyCard}
            />

            <View style={styles.prototypeCard}>
              <View style={styles.prototypeHeader}>
                <Text style={styles.prototypeTitle}>Pre-Database UI Preview</Text>
                <StatusBadge status="In Progress" label="UI Prototype" size="sm" />
              </View>
              <Text style={styles.prototypeBody}>
                Inspect Expense Details and receipt attachment flows before SQLite
                integration.
              </Text>
              <CustomButton
                title="Preview Expense Details"
                variant="outlined"
                onPress={() =>
                  goTo(STACK_ROUTES.EXPENSE_DETAILS, { isPrototypePreview: true })
                }
                fullWidth
              />
            </View>
          </>
        ) : (
          <EmptyState
            iconName="search"
            title="No matching expenses"
            description="No expenses matched your search or category filter."
            actionLabel="Reset Filters"
            onActionPress={() => {
              setSearchQuery('');
              setActiveCategory('All');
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
    marginBottom: SPACING.SM,
    gap: SPACING.MD,
  },
  cardCopy: {
    flex: 1,
  },
  categoryText: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  expenseTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  propertyText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  amountText: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 18,
    color: COLORS.error,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  dateText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  descPreview: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    flex: 1,
    textAlign: 'right',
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
