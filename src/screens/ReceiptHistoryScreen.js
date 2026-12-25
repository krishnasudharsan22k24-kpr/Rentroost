import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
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
  CustomInput,
  EmptyState,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  ensureReceiptPdf,
  getAllReceipts,
  getAvailableReceiptMonths,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import {
  formatBillingMonthLabel,
  formatINR,
  formatShortDate,
  getBillingMonthKey,
} from '../utils/formatters';
import { openReceiptPdf, shareReceiptPdf } from '../utils/receiptPdf';

const MONTH_OPTIONS = [
  { value: 1, label: 'Jan' },
  { value: 2, label: 'Feb' },
  { value: 3, label: 'Mar' },
  { value: 4, label: 'Apr' },
  { value: 5, label: 'May' },
  { value: 6, label: 'Jun' },
  { value: 7, label: 'Jul' },
  { value: 8, label: 'Aug' },
  { value: 9, label: 'Sep' },
  { value: 10, label: 'Oct' },
  { value: 11, label: 'Nov' },
  { value: 12, label: 'Dec' },
];

/**
 * SQLite-backed Receipt History screen supporting tenant search, month/year filtering,
 * Open PDF, Share PDF, missing-PDF regeneration, and Receipt Details inspection.
 */
export default function ReceiptHistoryScreen({ navigation, route }) {
  const initialTenantId = route?.params?.tenantId || '';
  const initialBillingMonth = route?.params?.billingMonth || '';

  const nowDate = new Date();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(initialBillingMonth);
  const [monthsList, setMonthsList] = useState([]);
  const [receipts, setReceipts] = useState([]);

  const [monthModalVisible, setMonthModalVisible] = useState(false);
  const [customYear, setCustomYear] = useState(String(nowDate.getFullYear()));
  const [customMonth, setCustomMonth] = useState(nowDate.getMonth() + 1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyReceiptId, setBusyReceiptId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  const seqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const filterRef = useRef({ searchQuery, selectedMonth });
  filterRef.current = { searchQuery, selectedMonth };

  const loadReceipts = useCallback(
    async (
      queryText = filterRef.current.searchQuery,
      monthFilter = filterRef.current.selectedMonth,
      { isRefresh = false } = {}
    ) => {
      const seq = ++seqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const [rows, months] = await Promise.all([
          getAllReceipts({
            query: queryText,
            billingMonth: monthFilter,
            tenantId: initialTenantId || undefined,
          }),
          getAvailableReceiptMonths(),
        ]);

        if (seq === seqRef.current) {
          hasLoadedRef.current = true;
          setReceipts(rows);
          setMonthsList(months);
        }
      } catch (error) {
        if (seq === seqRef.current) {
          setErrorMessage(
            error?.message || 'Unable to load rent receipts from SQLite.'
          );
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [initialTenantId]
  );

  useEffect(() => {
    loadReceipts(searchQuery, selectedMonth);
  }, [searchQuery, selectedMonth, loadReceipts]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadReceipts();
    });
    return unsubscribe;
  }, [navigation, loadReceipts]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleOpenReceiptPdf = async (item) => {
    if (!item?.id || busyReceiptId) return;
    setBusyReceiptId(item.id);
    setErrorMessage('');
    setFeedback('');

    try {
      const ensured = await ensureReceiptPdf(item.id);
      await loadReceipts();
      await openReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Receipt ${ensured.receipt.receiptNumber}`
      );
      if (ensured.regenerated) {
        setFeedback(`Regenerated PDF for ${ensured.receipt.receiptNumber}.`);
      }
    } catch (error) {
      setErrorMessage(error?.message || 'Unable to open receipt PDF.');
    } finally {
      setBusyReceiptId('');
    }
  };

  const handleShareReceiptPdf = async (item) => {
    if (!item?.id || busyReceiptId) return;
    setBusyReceiptId(item.id);
    setErrorMessage('');
    setFeedback('');

    try {
      const ensured = await ensureReceiptPdf(item.id);
      await loadReceipts();
      await shareReceiptPdf(
        ensured.receipt.pdfFilePath,
        `Share Rent Receipt ${ensured.receipt.receiptNumber}`
      );
    } catch (error) {
      setErrorMessage(error?.message || 'Unable to share receipt PDF.');
    } finally {
      setBusyReceiptId('');
    }
  };

  const applyCustomMonthYear = () => {
    const y = Number(customYear);
    if (!Number.isInteger(y) || y < 1950 || y > 2100) return;
    setSelectedMonth(getBillingMonthKey(y, customMonth));
    setMonthModalVisible(false);
  };

  const hasFiltersActive = Boolean(searchQuery.trim() || selectedMonth);
  const selectedMonthLabel = selectedMonth
    ? formatBillingMonthLabel(selectedMonth)
    : 'All Months';

  return (
    <View style={styles.screen}>
      <Header
        title="Receipt History"
        subtitle="Rent Payment PDFs & Archive"
        showBack
        onBackPress={handleBack}
        rightAction={
          <TouchableOpacity
            style={styles.monthFilterBtn}
            onPress={() => setMonthModalVisible(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Filter receipts by month and year"
          >
            <Ionicons name="calendar-outline" size={16} color={COLORS.primaryNavy} />
            <Text style={styles.monthFilterBtnText}>{selectedMonthLabel}</Text>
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
            onRefresh={() => loadReceipts(searchQuery, selectedMonth, { isRefresh: true })}
            colors={[COLORS.primaryNavy]}
            tintColor={COLORS.primaryNavy}
          />
        }
      >
        {feedback ? (
          <View style={styles.successBanner} accessibilityRole="text">
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={styles.bannerIcon}
            />
            <Text style={styles.successText}>{feedback}</Text>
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
          </View>
        ) : null}

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search tenant name, receipt no., property, or flat..."
          style={styles.searchBar}
        />

        {/* Quick Month Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <TouchableOpacity
            style={[styles.chip, !selectedMonth ? styles.chipActive : null]}
            onPress={() => setSelectedMonth('')}
          >
            <Text style={[styles.chipText, !selectedMonth ? styles.chipTextActive : null]}>
              All Months
            </Text>
          </TouchableOpacity>

          {monthsList.map((m) => {
            const active = selectedMonth === m;
            return (
              <TouchableOpacity
                key={`rcp-m-${m}`}
                style={[styles.chip, active ? styles.chipActive : null]}
                onPress={() => setSelectedMonth(m)}
              >
                <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
                  {formatBillingMonthLabel(m)}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={styles.chip}
            onPress={() => setMonthModalVisible(true)}
          >
            <Ionicons name="options-outline" size={14} color={COLORS.primaryNavy} />
            <Text style={styles.chipText}>Custom Year</Text>
          </TouchableOpacity>
        </ScrollView>

        <SectionHeader
          title="Generated Receipts"
          subtitle={`${receipts.length} ${receipts.length === 1 ? 'receipt' : 'receipts'}`}
          actionLabel={hasFiltersActive ? 'Reset' : undefined}
          onActionPress={
            hasFiltersActive
              ? () => {
                  setSearchQuery('');
                  setSelectedMonth('');
                }
              : undefined
          }
        />

        {loading && !refreshing ? (
          <LoadingIndicator message="Loading receipt archive..." />
        ) : receipts.length > 0 ? (
          receipts.map((item) => {
            const isBusy = busyReceiptId === item.id;
            const pdfReady =
              item.pdfExists && item.generationStatus === 'Generated';

            return (
              <View key={item.id} style={styles.receiptCard}>
                <TouchableOpacity
                  onPress={() =>
                    navigation?.navigate(STACK_ROUTES.RECEIPT_DETAILS, {
                      receiptId: item.id,
                      receipt: item,
                    })
                  }
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityLabel={`Receipt ${item.receiptNumber} for ${item.tenantName}`}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.cardCopy}>
                      <Text style={styles.receiptNo}>{item.receiptNumber}</Text>
                      <Text style={styles.tenantName}>{item.tenantName}</Text>
                      <Text style={styles.propertyMeta}>
                        {item.propertyName} • Flat {item.flatNumber}
                      </Text>
                    </View>
                    <View style={styles.cardRight}>
                      <Text style={styles.amount}>{formatINR(item.amountReceived)}</Text>
                      <StatusBadge
                        status={
                          pdfReady
                            ? 'Paid'
                            : item.generationStatus === 'Failed'
                            ? 'Overdue'
                            : 'Pending'
                        }
                        label={item.generationStatus}
                        size="sm"
                      />
                    </View>
                  </View>

                  <View style={styles.metaStrip}>
                    <Text style={styles.metaText}>
                      {item.monthLabel} • {item.paymentMethod} • Paid{' '}
                      {formatShortDate(item.paymentDate)}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.cardBtn}
                    disabled={isBusy}
                    onPress={() => handleOpenReceiptPdf(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open PDF for ${item.receiptNumber}`}
                  >
                    <Ionicons
                      name="eye-outline"
                      size={16}
                      color={COLORS.primaryNavy}
                    />
                    <Text style={styles.cardBtnText}>
                      {isBusy ? 'Working...' : pdfReady ? 'Open PDF' : 'Generate PDF'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.cardBtn, styles.shareBtn]}
                    disabled={isBusy}
                    onPress={() => handleShareReceiptPdf(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Share PDF for ${item.receiptNumber}`}
                  >
                    <Ionicons
                      name="share-social-outline"
                      size={16}
                      color={COLORS.success}
                    />
                    <Text style={[styles.cardBtnText, { color: COLORS.success }]}>
                      Share PDF
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.cardBtn}
                    disabled={isBusy}
                    onPress={() =>
                      navigation?.navigate(STACK_ROUTES.RECEIPT_DETAILS, {
                        receiptId: item.id,
                        receipt: item,
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Details for ${item.receiptNumber}`}
                  >
                    <Ionicons
                      name="receipt-outline"
                      size={16}
                      color={COLORS.primaryNavy}
                    />
                    <Text style={styles.cardBtnText}>Details</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        ) : hasFiltersActive ? (
          <EmptyState
            iconName="search"
            title="No matching receipts"
            description="No rent receipts match your tenant search or selected month/year."
            actionLabel="Reset Filters"
            onActionPress={() => {
              setSearchQuery('');
              setSelectedMonth('');
            }}
          />
        ) : (
          <EmptyState
            iconName="receipt-outline"
            title="No rent receipts yet"
            description="PDF rent receipts are generated automatically each time you record a rent payment."
            actionLabel="Record Payment"
            onActionPress={() => navigation?.navigate(STACK_ROUTES.RECORD_PAYMENT)}
          />
        )}
      </ScrollView>

      {/* Month & Year Picker Modal */}
      <Modal
        visible={monthModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMonthModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter Receipts by Month</Text>
              <TouchableOpacity onPress={() => setMonthModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.primaryNavy} />
              </TouchableOpacity>
            </View>

            <CustomInput
              label="Year"
              value={customYear}
              onChangeText={(t) => setCustomYear(t.replace(/[^\d]/g, ''))}
              keyboardType="numeric"
              maxLength={4}
              placeholder="2026"
            />

            <View style={styles.monthGrid}>
              {MONTH_OPTIONS.map((m) => {
                const active = customMonth === m.value;
                return (
                  <TouchableOpacity
                    key={`mopt-${m.value}`}
                    style={[styles.monthPill, active ? styles.monthPillActive : null]}
                    onPress={() => setCustomMonth(m.value)}
                  >
                    <Text
                      style={[
                        styles.monthPillText,
                        active ? styles.monthPillTextActive : null,
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <CustomButton
                title="All Months"
                variant="outlined"
                onPress={() => {
                  setSelectedMonth('');
                  setMonthModalVisible(false);
                }}
                style={styles.halfBtn}
              />
              <CustomButton
                title="Apply Filter"
                variant="primary"
                onPress={applyCustomMonthYear}
                style={styles.halfBtn}
              />
            </View>
          </View>
        </View>
      </Modal>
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
  monthFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
    gap: 5,
  },
  monthFilterBtnText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: COLORS.success,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
    flex: 1,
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
  errorBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  searchBar: {
    marginBottom: SPACING.MD,
  },
  chipsRow: {
    gap: SPACING.SM,
    paddingBottom: SPACING.MD,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  chipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  chipTextActive: {
    color: COLORS.white,
  },
  receiptCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.SM,
    marginBottom: SPACING.SM,
  },
  cardCopy: {
    flex: 1,
  },
  receiptNo: {
    ...TYPOGRAPHY.label,
    fontSize: 11,
    color: COLORS.secondaryEmerald,
    marginBottom: 2,
  },
  tenantName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  propertyMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: SPACING.XS,
  },
  amount: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 17,
    color: COLORS.primaryNavy,
  },
  metaStrip: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 3,
    marginBottom: SPACING.MD,
  },
  metaText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  cardActions: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  cardBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.SM,
    gap: 5,
  },
  shareBtn: {
    backgroundColor: COLORS.secondaryEmeraldSoft,
    borderColor: COLORS.secondaryEmerald,
  },
  cardBtnText: {
    ...TYPOGRAPHY.caption,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryNavy,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 43, 74, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.container,
    borderTopRightRadius: RADIUS.container,
    paddingHorizontal: SPACING.XL,
    paddingTop: SPACING.LG,
    paddingBottom: SPACING.XXL,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginBottom: SPACING.LG,
  },
  monthPill: {
    width: '22.5%',
    paddingVertical: SPACING.SM + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
  },
  monthPillActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  monthPillText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  monthPillTextActive: {
    color: COLORS.white,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfBtn: {
    flex: 1,
  },
});
