import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, SectionHeader, StatusBadge } from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';

const DEFAULT_PREVIEW_EXPENSE = {
  title: 'Expense UI Preview',
  category: 'Repairs',
  propertyName: 'Not loaded (SQLite pending)',
  expenseDate: '',
  amount: 0,
  description:
    'Saved expense records and attached receipts will load once SQLite expense storage is connected.',
  receipt: null,
};

/**
 * Expense details screen with Edit Expense action.
 */
export default function ExpenseDetailsScreen({ navigation, route, expense: propItem }) {
  const incoming = propItem || route?.params?.expense;
  const isPrototypePreview =
    Boolean(route?.params?.isPrototypePreview) || !incoming;

  const expense = {
    ...DEFAULT_PREVIEW_EXPENSE,
    ...(incoming || {}),
  };

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Expense Details"
        subtitle={expense.category || 'Expense Record'}
        showBack
        onBackPress={handleBack}
        rightAction={
          isPrototypePreview ? (
            <StatusBadge status="In Progress" label="UI Preview" size="sm" />
          ) : null
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIconBox}>
              <Ionicons name="receipt-outline" size={22} color={COLORS.white} />
            </View>
            <StatusBadge status="Active" label={expense.category} size="sm" />
          </View>
          <Text style={styles.heroEyebrow}>EXPENSE AMOUNT</Text>
          <Text style={styles.heroAmount}>{formatINR(expense.amount)}</Text>
          <Text style={styles.heroTitle}>{expense.title}</Text>
        </View>

        <SectionHeader title="Expense Breakdown" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Category</Text>
            <Text style={styles.value}>{expense.category}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Property</Text>
            <Text style={styles.value}>{expense.propertyName}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Expense Date</Text>
            <Text style={styles.value}>
              {expense.expenseDate ? formatShortDate(expense.expenseDate) : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Receipt Attachment</Text>
            <Text style={styles.value}>
              {expense.receipt?.name || 'No receipt attached'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.descWrap}>
            <Text style={styles.label}>Description</Text>
            <Text style={styles.descText}>
              {expense.description || 'No additional notes.'}
            </Text>
          </View>
        </View>

        <CustomButton
          title="Edit Expense"
          variant="primary"
          leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
          onPress={() =>
            navigation?.navigate(STACK_ROUTES.ADD_EXPENSE, { expense })
          }
          fullWidth
        />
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
  heroCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XXL,
    ...SHADOWS.propertyCard,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.primaryNavyLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
  },
  heroAmount: {
    ...TYPOGRAPHY.financialHero,
    color: COLORS.white,
    marginVertical: SPACING.XS,
  },
  heroTitle: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XL,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  label: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  value: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
    textAlign: 'right',
    flexShrink: 1,
  },
  descWrap: {
    paddingTop: SPACING.SM + 2,
  },
  descText: {
    ...TYPOGRAPHY.bodySecondary,
    marginTop: SPACING.XS,
  },
});
