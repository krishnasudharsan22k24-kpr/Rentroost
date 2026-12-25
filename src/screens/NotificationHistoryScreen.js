import { useCallback, useEffect, useMemo, useState } from 'react';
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
  ConfirmationDialog,
  CustomButton,
  EmptyState,
  FilterChipRow,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  clearNotificationHistory,
  getNotificationHistory,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import {
  getNotificationPermissionStatus,
  openAndroidNotificationSettings,
  reconcileRentReminders,
} from '../services/notificationService';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatShortDate } from '../utils/formatters';

const TYPE_FILTER_OPTIONS = [
  { label: 'All', value: 'All' },
  { label: 'Upcoming', value: 'upcoming' },
  { label: 'Due Date', value: 'due_date' },
  { label: 'Overdue', value: 'overdue' },
  { label: 'Partial Payment', value: 'partial_payment' },
];

function formatDateTimeLabel(isoStr = '') {
  if (!isoStr) return '—';
  const datePart = isoStr.slice(0, 10);
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) {
    return formatShortDate(datePart);
  }
  const hours = parsed.getHours();
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${formatShortDate(parsed)} • ${hour12}:${minutes} ${ampm}`;
}

/**
 * Chronological RentRoost local notification & rent reminder log with type filtering,
 * unread tracking, direct rent record navigation, and safe history clearing.
 */
export default function NotificationHistoryScreen({ navigation }) {
  const [selectedType, setSelectedType] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [permissionGranted, setPermissionGranted] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClearVisible, setConfirmClearVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadHistory = useCallback(async ({ isRefresh = false, type = selectedType } = {}) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMessage('');

    try {
      const [rows, perm] = await Promise.all([
        getNotificationHistory({ type }),
        getNotificationPermissionStatus(),
      ]);
      setNotifications(Array.isArray(rows) ? rows : []);
      setPermissionGranted(Boolean(perm?.granted));
    } catch (error) {
      setErrorMessage(
        error?.message || 'Unable to load notification history.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedType]);

  useEffect(() => {
    loadHistory({ type: selectedType });
  }, [loadHistory, selectedType]);

  useEffect(() => {
    const unsubscribe =
      navigation && typeof navigation.addListener === 'function'
        ? navigation.addListener('focus', () =>
            loadHistory({ isRefresh: true, type: selectedType })
          )
        : null;
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [loadHistory, navigation, selectedType]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notifications;
    return notifications.filter((item) => {
      return (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.message || '').toLowerCase().includes(q) ||
        String(item.tenantName || '').toLowerCase().includes(q) ||
        String(item.propertyName || '').toLowerCase().includes(q) ||
        String(item.flatNumber || '').toLowerCase().includes(q)
      );
    });
  }, [notifications, searchQuery]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.readStatus).length,
    [notifications]
  );

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleOpenNotification = async (item) => {
    setSelectedItem({ ...item, readStatus: true, isRead: true });
    if (!item.readStatus) {
      try {
        await markNotificationAsRead(item.id);
        setNotifications((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, readStatus: true, isRead: true } : row
          )
        );
      } catch {
        // Non-fatal
      }
    }
  };

  const handleMarkAllRead = async () => {
    setFeedback('');
    try {
      await markAllNotificationsAsRead();
      setNotifications((prev) =>
        prev.map((row) => ({ ...row, readStatus: true, isRead: true }))
      );
      setFeedback('All notifications marked as read.');
    } catch (error) {
      setErrorMessage(
        error?.message || 'Unable to update read status.'
      );
    }
  };

  const handleSyncReminders = async () => {
    setFeedback('');
    setRefreshing(true);
    try {
      const result = await reconcileRentReminders();
      await loadHistory({ isRefresh: true, type: selectedType });
      setFeedback(
        `Reminders synced (${result.scheduledCount} scheduled, ${result.sentCount} alerted).`
      );
    } catch (error) {
      setErrorMessage(error?.message || 'Failed to sync rent reminders.');
      setRefreshing(false);
    }
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    setErrorMessage('');
    try {
      await clearNotificationHistory();
      setConfirmClearVisible(false);
      setNotifications([]);
      setSelectedItem(null);
      setFeedback(
        'Notification history cleared. Your rent records and payment history were preserved.'
      );
    } catch (error) {
      setErrorMessage(error?.message || 'Failed to clear notification history.');
    } finally {
      setClearing(false);
    }
  };

  const navigateToRentRecord = (item) => {
    setSelectedItem(null);
    if (!navigation || typeof navigation.navigate !== 'function') return;
    if (item?.rentRecordId) {
      navigation.navigate(STACK_ROUTES.PAYMENT_DETAILS, {
        rentRecordId: item.rentRecordId,
      });
    } else if (item?.tenantId) {
      navigation.navigate(STACK_ROUTES.TENANT_DETAILS, {
        tenantId: item.tenantId,
      });
    }
  };

  const navigateToTenant = (item) => {
    setSelectedItem(null);
    if (item?.tenantId && navigation && typeof navigation.navigate === 'function') {
      navigation.navigate(STACK_ROUTES.TENANT_DETAILS, {
        tenantId: item.tenantId,
      });
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Notification History"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread reminder${unreadCount === 1 ? '' : 's'}`
            : 'Rent Reminders & Alerts'
        }
        showBack
        onBackPress={handleBack}
        rightAction={
          <CustomButton
            title="Settings"
            variant="outlined"
            size="sm"
            onPress={() => navigation?.navigate(STACK_ROUTES.NOTIFICATION_SETTINGS)}
          />
        }
      />

      {loading ? (
        <LoadingIndicator message="Loading notification history..." fullScreen />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadHistory({ isRefresh: true, type: selectedType })}
              colors={[COLORS.primaryNavy]}
              tintColor={COLORS.primaryNavy}
            />
          }
        >
          {!permissionGranted ? (
            <View style={styles.permissionWarnCard}>
              <View style={styles.permTextWrap}>
                <Text style={styles.permWarnTitle}>Android Notifications Disabled</Text>
                <Text style={styles.permWarnBody}>
                  Enable notifications in Android Settings to receive lock-screen reminders. In-app history continues tracking here.
                </Text>
              </View>
              <CustomButton
                title="Enable"
                variant="outlined"
                size="sm"
                onPress={openAndroidNotificationSettings}
              />
            </View>
          ) : null}

          {feedback ? (
            <View style={styles.feedbackBanner} accessibilityRole="text">
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color={COLORS.success}
                style={styles.bannerIcon}
              />
              <Text style={styles.feedbackText}>{feedback}</Text>
            </View>
          ) : null}

          {errorMessage ? (
            <View style={styles.errorBanner} accessibilityRole="text">
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={COLORS.error}
                style={styles.bannerIcon}
              />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by tenant, property, flat, or alert..."
            accessibilityLabel="Search notification history"
            style={styles.searchBar}
          />

          <FilterChipRow
            options={TYPE_FILTER_OPTIONS}
            selectedValue={selectedType}
            onSelect={setSelectedType}
            scrollable
            style={styles.filterRow}
          />

          {/* Quick Management Bar */}
          <View style={styles.actionsStrip}>
            <CustomButton
              title="Sync Reminders"
              variant="outlined"
              size="sm"
              leftIcon={
                <Ionicons name="sync-outline" size={15} color={COLORS.primaryNavy} />
              }
              onPress={handleSyncReminders}
            />
            {unreadCount > 0 ? (
              <CustomButton
                title="Mark All Read"
                variant="outlined"
                size="sm"
                onPress={handleMarkAllRead}
              />
            ) : null}
            {notifications.length > 0 ? (
              <CustomButton
                title="Clear History"
                variant="danger"
                size="sm"
                onPress={() => setConfirmClearVisible(true)}
              />
            ) : null}
          </View>

          <SectionHeader
            title="Reminder Log"
            subtitle={`${filteredItems.length} ${
              filteredItems.length === 1 ? 'item' : 'items'
            }`}
          />

          {filteredItems.length === 0 ? (
            <EmptyState
              iconName="notifications-off-outline"
              title={
                searchQuery.trim() || selectedType !== 'All'
                  ? 'No Matching Notifications'
                  : 'No Notifications Yet'
              }
              description={
                searchQuery.trim() || selectedType !== 'All'
                  ? 'Try clearing your filter or search query to inspect other rent alerts.'
                  : 'Rent reminders, due-date alerts, overdue notifications, and partial payment confirmations will appear here once monthly rent records are generated.'
              }
              actionLabel={
                searchQuery.trim() || selectedType !== 'All'
                  ? 'Show All Notifications'
                  : 'Configure Reminder Settings'
              }
              onActionPress={() => {
                if (searchQuery.trim() || selectedType !== 'All') {
                  setSearchQuery('');
                  setSelectedType('All');
                } else {
                  navigation?.navigate(STACK_ROUTES.NOTIFICATION_SETTINGS);
                }
              }}
            />
          ) : (
            filteredItems.map((item) => {
              const timestampStr =
                item.sentAt || item.scheduledAt || item.createdAt;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.card,
                    !item.readStatus ? styles.unreadCard : null,
                  ]}
                  onPress={() => handleOpenNotification(item)}
                  activeOpacity={0.82}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title} for ${item.tenantName}`}
                >
                  <View style={styles.cardTopRow}>
                    <View style={styles.titleCluster}>
                      {!item.readStatus ? <View style={styles.unreadDot} /> : null}
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                    </View>
                    <StatusBadge
                      status={item.notificationType}
                      label={item.typeLabel}
                      size="sm"
                    />
                  </View>

                  <Text style={styles.cardMessage}>{item.message}</Text>

                  <View style={styles.metaRow}>
                    <View style={styles.metaLeft}>
                      <Text style={styles.metaEntity} numberOfLines={1}>
                        {item.tenantName || 'Tenant'}
                        {item.propertyName
                          ? ` • ${item.propertyName}${
                              item.flatNumber ? ` - ${item.flatNumber}` : ''
                            }`
                          : ''}
                      </Text>
                      <Text style={styles.metaTime}>
                        {item.status === 'scheduled' ? 'Scheduled: ' : ''}
                        {formatDateTimeLabel(timestampStr)}
                      </Text>
                    </View>
                    <View style={styles.metaRight}>
                      <StatusBadge
                        status={item.status}
                        size="sm"
                        showDot={false}
                      />
                      <Text
                        style={[
                          styles.readLabel,
                          !item.readStatus ? styles.unreadLabel : null,
                        ]}
                      >
                        {item.readStatus ? 'Read' : 'Unread'}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Notification Details Modal */}
      <Modal
        visible={Boolean(selectedItem)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSelectedItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedItem?.title || 'Notification Details'}
              </Text>
              <StatusBadge
                status={selectedItem?.notificationType || 'upcoming'}
                label={selectedItem?.typeLabel}
                size="sm"
              />
            </View>

            <Text style={styles.modalMessage}>{selectedItem?.message}</Text>

            <View style={styles.modalInfoBox}>
              <View style={styles.modalInfoRow}>
                <Text style={styles.modalInfoLabel}>Tenant</Text>
                <Text style={styles.modalInfoValue}>
                  {selectedItem?.tenantName || '—'}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.modalInfoRow}>
                <Text style={styles.modalInfoLabel}>Property &amp; Flat</Text>
                <Text style={styles.modalInfoValue}>
                  {selectedItem?.propertyName
                    ? `${selectedItem.propertyName}${
                        selectedItem.flatNumber ? ` • ${selectedItem.flatNumber}` : ''
                      }`
                    : '—'}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.modalInfoRow}>
                <Text style={styles.modalInfoLabel}>Delivery Status</Text>
                <StatusBadge
                  status={selectedItem?.status || 'scheduled'}
                  size="sm"
                />
              </View>
              <View style={styles.divider} />
              <View style={styles.modalInfoRow}>
                <Text style={styles.modalInfoLabel}>Date &amp; Time</Text>
                <Text style={styles.modalInfoValue}>
                  {formatDateTimeLabel(
                    selectedItem?.sentAt ||
                      selectedItem?.scheduledAt ||
                      selectedItem?.createdAt
                  )}
                </Text>
              </View>
            </View>

            <View style={styles.modalButtons}>
              {selectedItem?.rentRecordId ? (
                <CustomButton
                  title="View Rent Record"
                  variant="primary"
                  onPress={() => navigateToRentRecord(selectedItem)}
                  fullWidth
                  style={styles.modalActionGap}
                />
              ) : null}
              {selectedItem?.tenantId ? (
                <CustomButton
                  title="View Tenant Profile"
                  variant="outlined"
                  onPress={() => navigateToTenant(selectedItem)}
                  fullWidth
                  style={styles.modalActionGap}
                />
              ) : null}
              <CustomButton
                title="Close"
                variant="secondary"
                onPress={() => setSelectedItem(null)}
                fullWidth
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Clear Confirmation Dialog */}
      <ConfirmationDialog
        visible={confirmClearVisible}
        title="Clear Notification History?"
        description="This removes recorded reminder logs from Notification History only. Your properties, tenants, agreements, rent records, and payments remain safe."
        cancelText="Keep History"
        confirmText="Clear History"
        confirmVariant="danger"
        loading={clearing}
        onCancel={() => setConfirmClearVisible(false)}
        onConfirm={handleConfirmClear}
      />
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
    paddingHorizontal: SPACING.LG,
    paddingTop: SPACING.LG,
    paddingBottom: SPACING.XXXL,
  },
  searchBar: {
    marginBottom: SPACING.MD,
  },
  filterRow: {
    marginBottom: SPACING.MD,
  },
  actionsStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginBottom: SPACING.XL,
  },
  permissionWarnCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.MD,
    backgroundColor: COLORS.warningSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADIUS.card,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  permTextWrap: {
    flex: 1,
  },
  permWarnTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: '#92400E',
    marginBottom: 2,
  },
  permWarnBody: {
    ...TYPOGRAPHY.caption,
    color: '#92400E',
    lineHeight: 17,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: RADIUS.card,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  feedbackText: {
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
    borderColor: '#FECACA',
    borderRadius: RADIUS.card,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  bannerIcon: {
    marginRight: SPACING.SM,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  unreadCard: {
    borderLeftWidth: 4,
    borderLeftColor: COLORS.secondaryEmerald,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    marginBottom: SPACING.XS,
  },
  titleCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondaryEmerald,
    marginRight: SPACING.SM,
  },
  cardTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    flex: 1,
  },
  cardMessage: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    marginBottom: SPACING.MD,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.SM,
  },
  metaLeft: {
    flex: 1,
  },
  metaEntity: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    marginBottom: 2,
  },
  metaTime: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  metaRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  readLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.mutedText,
  },
  unreadLabel: {
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.XL,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    flex: 1,
  },
  modalMessage: {
    ...TYPOGRAPHY.body,
    marginBottom: SPACING.LG,
  },
  modalInfoBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  modalInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.MD,
    paddingVertical: SPACING.XS,
  },
  modalInfoLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  modalInfoValue: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
    marginVertical: 4,
  },
  modalButtons: {
    width: '100%',
  },
  modalActionGap: {
    marginBottom: SPACING.SM,
  },
});
