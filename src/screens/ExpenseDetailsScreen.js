import { useCallback, useEffect, useState } from 'react';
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
  ConfirmationDialog,
  CustomButton,
  EmptyState,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import { deletePropertyExpense, getExpenseById } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { viewPropertyDocumentFile } from '../utils/propertyDocumentStorage';

/**
 * SQLite-backed Property Expense Details screen supporting Edit, Receipt viewing,
 * and safe Deletion with ConfirmationDialog.
 */
export default function ExpenseDetailsScreen({ navigation, route, expense: propItem }) {
  const incoming = propItem || route?.params?.expense || null;
  const expenseId = route?.params?.expenseId || incoming?.id || '';

  const [expense, setExpense] = useState(incoming);
  const [loading, setLoading] = useState(Boolean(expenseId) && !propItem);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadExpense = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (propItem) {
        setExpense(propItem);
        setLoading(false);
        return;
      }
      if (!expenseId) {
        setLoading(false);
        return;
      }
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage('');
      try {
        const record = await getExpenseById(expenseId);
        if (!record) {
          setExpense(null);
          setErrorMessage('Expense record could not be found in SQLite storage.');
        } else {
          setExpense(record);
        }
      } catch (error) {
        setErrorMessage(error?.message || 'Unable to load expense details.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [expenseId, propItem]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadExpense();
  }, [loadExpense]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsub = navigation.addListener('focus', () => {
      loadExpense();
    });
    return unsub;
  }, [navigation, loadExpense]);

  const handleBack = () => {
    if (deleting) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleOpenAttachment = async () => {
    if (!expense?.attachmentUri) return;
    setErrorMessage('');
    try {
      await viewPropertyDocumentFile(expense.attachmentUri, {
        title: expense.title || 'Expense Receipt',
      });
    } catch (error) {
      setErrorMessage(
        error?.message || 'Attached receipt file could not be opened on this device.'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!expense?.id || deleting) return;
    setDeleting(true);
    setErrorMessage('');
    try {
      await deletePropertyExpense(expense.id);
      setDeleteDialogVisible(false);
      navigation?.navigate?.(STACK_ROUTES.EXPENSES, {
        successMessage: `Expense "${expense.title}" deleted.`,
      });
    } catch (error) {
      setDeleteDialogVisible(false);
      setErrorMessage(error?.message || 'Unable to delete expense.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header title="Expense Details" subtitle="Loading" showBack onBackPress={handleBack} />
        <LoadingIndicator fullScreen message="Loading expense..." />
      </View>
    );
  }

  if (!expense) {
    return (
      <View style={styles.screen}>
        <Header
          title="Expense Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="receipt-outline"
            title="Expense Not Found"
            description={errorMessage || 'This expense record does not exist.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Header
        title="Expense Details"
        subtitle={expense.category || 'Property Expense'}
        showBack
        onBackPress={handleBack}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadExpense({ isRefresh: true })}
            colors={[COLORS.primaryNavy]}
          />
        }
      >
        {feedbackMessage ? (
          <View style={styles.successBanner}>
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={{ marginRight: SPACING.SM }}
            />
            <Text style={styles.successText}>{feedbackMessage}</Text>
            <TouchableOpacity onPress={() => setFeedbackMessage('')}>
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
              style={{ marginRight: SPACING.SM }}
            />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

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
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Property</Text>
            <Text style={styles.detailValue}>{expense.propertyName || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Flat Unit</Text>
            <Text style={styles.detailValue}>
              {expense.flatNumber ? `Flat ${expense.flatNumber}` : 'Entire Building'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Expense Date</Text>
            <Text style={styles.detailValue}>
              {formatShortDate(expense.expenseDate) || '—'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Payment Method</Text>
            <Text style={styles.detailValue}>{expense.paymentMethod || 'Cash'}</Text>
          </View>
          <View style={styles.divider} />
          <Text style={styles.notesLabel}>Notes & Description</Text>
          <Text style={styles.notesText}>
            {expense.description || 'No additional notes recorded.'}
          </Text>
        </View>

        {expense.attachmentUri ? (
          <View style={styles.card}>
            <SectionHeader title="Attached Receipt" />
            <Text style={styles.attachmentNote}>
              {expense.attachmentExists
                ? 'Receipt file is stored privately on this device.'
                : 'Receipt file is missing from local storage (database record preserved).'}
            </Text>
            <CustomButton
              title="Open / Share Receipt"
              variant="outlined"
              leftIcon={
                <Ionicons
                  name="document-text-outline"
                  size={18}
                  color={COLORS.primaryNavy}
                />
              }
              onPress={handleOpenAttachment}
              fullWidth
            />
          </View>
        ) : null}

        {expense.isEditable !== false ? (
          <View style={styles.actionsSection}>
            <CustomButton
              title="Edit Expense"
              variant="primary"
              leftIcon={
                <Ionicons name="create-outline" size={18} color={COLORS.white} />
              }
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.ADD_EXPENSE, {
                  expenseId: expense.id,
                  expense,
                })
              }
              fullWidth
              style={styles.buttonGap}
            />
            <CustomButton
              title="Delete Expense"
              variant="danger"
              leftIcon={
                <Ionicons name="trash-outline" size={18} color={COLORS.white} />
              }
              onPress={() => setDeleteDialogVisible(true)}
              fullWidth
            />
          </View>
        ) : null}
      </ScrollView>

      <ConfirmationDialog
        visible={deleteDialogVisible}
        title="Delete Expense?"
        description={`Are you sure you want to delete "${expense.title}" (${formatINR(
          expense.amount
        )})? Financial analytics will recalculate immediately.`}
        cancelText="Cancel"
        confirmText="Delete Expense"
        confirmVariant="danger"
        loading={deleting}
        onCancel={() => !deleting && setDeleteDialogVisible(false)}
        onConfirm={handleConfirmDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  centerWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.success,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  dismissText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.error,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  heroCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XL,
    ...SHADOWS.floating,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.MD,
  },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.border,
    marginBottom: 4,
  },
  heroAmount: {
    ...TYPOGRAPHY.financialAmount,
    color: COLORS.white,
    fontSize: 28,
    marginBottom: SPACING.XS,
  },
  heroTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.secondaryEmeraldSoft,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.LG,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.SM,
  },
  detailLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  detailValue: {
    ...TYPOGRAPHY.body,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  notesLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: SPACING.SM,
    marginBottom: SPACING.XS,
  },
  notesText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    lineHeight: 20,
  },
  attachmentNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: SPACING.MD,
  },
  actionsSection: {
    marginBottom: SPACING.XL,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
});
