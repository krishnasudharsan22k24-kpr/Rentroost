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
  ConfirmationDialog,
  CustomButton,
  EmptyState,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import { getInitials } from '../components/TenantCard';
import {
  deactivateTenant,
  deleteTenantSafely,
  endTenantAssignment,
  getTenantRentalDetails,
} from '../database';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';

function buildFallbackDetails(tenantObj) {
  if (!tenantObj) return null;
  return {
    tenant: tenantObj,
    activeAssignment: tenantObj.activeAssignmentId
      ? {
          id: tenantObj.activeAssignmentId,
          propertyName: tenantObj.propertyName,
          flatNumber: tenantObj.flatNumber,
          joiningDate: tenantObj.joiningDate,
          monthlyRent: tenantObj.monthlyRent,
          securityDeposit: tenantObj.securityDeposit,
          status: 'Active',
        }
      : null,
    latestAssignment: null,
    assignmentHistory: [],
    agreement: tenantObj.agreement || null,
    depositSummary: null,
    rentRecords: [],
    currentMonthRent: null,
    rentSummary: null,
    paymentHistory: Array.isArray(tenantObj.paymentHistory)
      ? tenantObj.paymentHistory
      : [],
    maintenanceSummary: {
      totalRequests: 0,
      pendingCount: 0,
      completedCount: 0,
      totalActualExpenses: 0,
      requests: [],
    },
    depositAmount: Number(tenantObj.securityDeposit) || 0,
  };
}

/**
 * SQLite-backed tenant profile screen displaying personal details, active and historical
 * flat assignments, End Tenancy / Deactivate / Delete safety workflows, and linked sections.
 */
export default function TenantDetailsScreen({ navigation, route, tenant: propTenant }) {
  const incomingTenant = propTenant || route?.params?.tenant || null;
  const tenantId = route?.params?.tenantId || incomingTenant?.id || '';

  const [details, setDetails] = useState(() => buildFallbackDetails(incomingTenant));
  const [loading, setLoading] = useState(Boolean(tenantId) && !incomingTenant);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [confirmAction, setConfirmAction] = useState(null); // 'endTenancy' | 'deactivate' | 'delete' | null
  const [actionLoading, setActionLoading] = useState(false);

  const hasLoadedRef = useRef(false);

  const loadDetails = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (!tenantId) {
        setLoading(false);
        if (!incomingTenant) {
          setLoadError('Tenant ID is missing.');
        }
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current && !incomingTenant) {
        setLoading(true);
      }
      setLoadError('');

      try {
        const result = await getTenantRentalDetails(tenantId);
        if (!result) {
          if (!incomingTenant || hasLoadedRef.current) {
            setDetails(null);
            setLoadError('Tenant profile was not found in SQLite storage.');
          }
          return;
        }
        hasLoadedRef.current = true;
        setDetails(result);
      } catch (error) {
        if (!incomingTenant) {
          setLoadError(
            error?.message || 'Unable to load tenant details from SQLite database.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tenantId, incomingTenant]
  );

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadDetails();
  }, [tenantId]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadDetails();
    });
    return unsubscribe;
  }, [navigation, loadDetails]);

  const handleBack = () => {
    if (actionLoading) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleConfirmAction = async () => {
    if (!details?.tenant?.id || actionLoading) return;
    setActionLoading(true);
    setActionError('');

    try {
      if (confirmAction === 'endTenancy' && details.activeAssignment?.id) {
        const ended = await endTenantAssignment(details.activeAssignment.id);
        setConfirmAction(null);
        setFeedbackMessage(
          `Tenancy for Flat ${ended.flatNumber} ended on ${ended.endDate}. Flat is now Vacant.`
        );
        await loadDetails();
      } else if (confirmAction === 'deactivate') {
        const updated = await deactivateTenant(details.tenant.id);
        setConfirmAction(null);
        setFeedbackMessage(
          `Tenant "${updated.fullName}" marked Inactive while preserving history.`
        );
        await loadDetails();
      } else if (confirmAction === 'delete') {
        const targetName = details.tenant.fullName;
        await deleteTenantSafely(details.tenant.id);
        setConfirmAction(null);
        const msg = `Tenant "${targetName}" deleted permanently.`;
        if (typeof navigation?.navigate === 'function') {
          navigation.navigate(STACK_ROUTES.MAIN_TABS, {
            screen: TAB_ROUTES.TENANTS,
            params: { successMessage: msg },
          });
        } else {
          handleBack();
        }
      }
    } catch (error) {
      setConfirmAction(null);
      setActionError(error?.message || 'Unable to complete action.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Tenant Details"
          subtitle="Loading Profile"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading tenant details..." />
      </View>
    );
  }

  if (loadError || !details?.tenant) {
    return (
      <View style={styles.screen}>
        <Header
          title="Tenant Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="person-outline"
            title="Tenant Not Found"
            description={loadError || 'This tenant profile could not be loaded.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const {
    tenant,
    activeAssignment,
    latestAssignment,
    assignmentHistory = [],
    agreement,
    depositSummary = null,
    currentMonthRent = null,
    rentSummary = null,
    paymentHistory = [],
    depositAmount = 0,
  } = details;

  const focusRent = rentSummary?.focusRent || currentMonthRent || null;
  const displayedMonthlyRent =
    focusRent?.expectedAmount ??
    agreement?.monthlyRent ??
    displayRental?.monthlyRent ??
    0;
  const displayedRentPaid =
    rentSummary?.totalPaid ?? focusRent?.paidAmount ?? 0;
  const displayedRentOutstanding =
    rentSummary?.totalOutstanding ?? focusRent?.outstandingBalance ?? 0;
  const displayedRentStatus = focusRent?.badgeStatus || focusRent?.status || (displayedMonthlyRent > 0 ? 'Unpaid' : 'Pending');
  const displayedRentLabel = focusRent?.badgeLabel || (focusRent ? undefined : 'Not Generated');

  const depositOriginal = depositSummary?.originalDeposit ?? depositAmount;
  const depositRefunded = depositSummary?.refundedAmount ?? 0;
  const depositRemaining = depositSummary?.remainingBalance ?? depositOriginal;
  const depositBadgeStatus = depositSummary?.badgeStatus || (depositRemaining > 0 ? 'Paid' : 'Pending');
  const depositStatusLabel = depositSummary?.statusLabel || (depositOriginal > 0 ? 'Held' : 'Pending');

  const displayRental = activeAssignment || latestAssignment || tenant;
  const initials = getInitials(tenant.fullName);
  const assignmentStatusLabel = activeAssignment
    ? 'Active'
    : latestAssignment
    ? latestAssignment.status || 'Completed'
    : 'Unassigned';

  const dialogConfig =
    confirmAction === 'endTenancy'
      ? {
          title: 'End Tenancy?',
          description: `Ending tenancy for "${tenant.fullName}" (Flat ${activeAssignment?.flatNumber || tenant.flatNumber}) will mark the flat Vacant while preserving tenant, assignment, and financial history.`,
          confirmText: 'End Tenancy',
          confirmVariant: 'danger',
        }
      : confirmAction === 'deactivate'
      ? {
          title: 'Deactivate Tenant?',
          description: `"${tenant.fullName}" will be marked Inactive${
            activeAssignment
              ? ` and Flat ${activeAssignment.flatNumber} will become Vacant`
              : ''
          }. Historical assignments and payment records remain intact.`,
          confirmText: 'Deactivate',
          confirmVariant: 'danger',
        }
      : confirmAction === 'delete'
      ? {
          title: 'Delete Tenant?',
          description: `Permanent deletion is only allowed when "${tenant.fullName}" has zero flat assignments, agreements, deposits, or payment records. Otherwise deletion is safely blocked.`,
          confirmText: 'Delete Tenant',
          confirmVariant: 'danger',
        }
      : null;

  return (
    <View style={styles.screen}>
      <Header
        title="Tenant Details"
        subtitle={
          displayRental?.propertyName || tenant.propertyName || 'Tenant Profile'
        }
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
            onRefresh={() => loadDetails({ isRefresh: true })}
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
            <Text style={styles.successText}>{feedbackMessage}</Text>
            <TouchableOpacity
              onPress={() => setFeedbackMessage('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss notification"
            >
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorText}>{actionError}</Text>
            <TouchableOpacity
              onPress={() => setActionError('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss error"
            >
              <Text style={styles.errorDismiss}>Close</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* PROFILE SECTION */}
        <View style={styles.profileCard}>
          <View style={styles.profileTop}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <StatusBadge status={tenant.status || 'Active'} size="sm" />
          </View>

          <Text style={styles.profileName}>{tenant.fullName}</Text>

          <View style={styles.contactRow}>
            <Ionicons
              name="call-outline"
              size={15}
              color={COLORS.secondaryEmeraldSoft}
              style={styles.contactIcon}
            />
            <Text style={styles.contactText}>{tenant.mobile || '—'}</Text>
          </View>

          <View style={styles.contactRow}>
            <Ionicons
              name="mail-outline"
              size={15}
              color={COLORS.secondaryEmeraldSoft}
              style={styles.contactIcon}
            />
            <Text style={styles.contactText}>
              {tenant.email || 'No email address'}
            </Text>
          </View>
        </View>

        {/* PERSONAL INFORMATION */}
        <SectionHeader title="Personal Information" />
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Emergency Contact</Text>
            <Text style={styles.detailValue}>
              {tenant.emergencyContact || 'Not provided'}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Joining Date</Text>
            <Text style={styles.detailValue}>
              {displayRental?.joiningDate || tenant.joiningDate
                ? formatShortDate(displayRental?.joiningDate || tenant.joiningDate)
                : 'Not set'}
            </Text>
          </View>
        </View>

        {/* RENTAL INFORMATION */}
        <SectionHeader title="Rental Information" />
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Assignment Status</Text>
            <StatusBadge
              status={
                assignmentStatusLabel === 'Unassigned'
                  ? 'Inactive'
                  : assignmentStatusLabel === 'Completed'
                  ? 'Completed'
                  : 'Active'
              }
              label={assignmentStatusLabel}
              size="sm"
            />
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Property</Text>
            <Text style={styles.detailValue}>
              {displayRental?.propertyName || 'No active assignment'}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Flat Number</Text>
            <Text style={styles.detailValue}>
              {displayRental?.flatNumber && displayRental.flatNumber !== '—'
                ? `Flat ${displayRental.flatNumber}`
                : '—'}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Monthly Rent</Text>
            <Text style={[styles.detailValue, styles.amountValue]}>
              {formatINR(displayRental?.monthlyRent ?? tenant.monthlyRent)}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Security Deposit</Text>
            <Text style={[styles.detailValue, styles.amountValue]}>
              {formatINR(displayRental?.securityDeposit ?? depositAmount)}
            </Text>
          </View>
          {latestAssignment?.endDate && !activeAssignment ? (
            <>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Move-out Date</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(latestAssignment.endDate)}
                </Text>
              </View>
            </>
          ) : null}
        </View>

        {/* ASSIGNMENT HISTORY */}
        <SectionHeader
          title="Assignment History"
          subtitle={`${assignmentHistory.length} ${
            assignmentHistory.length === 1 ? 'record' : 'records'
          }`}
        />
        {assignmentHistory.length > 0 ? (
          <View style={styles.card}>
            {assignmentHistory.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.paymentRow,
                  idx < assignmentHistory.length - 1 ? styles.historyRowBorder : null,
                ]}
              >
                <View style={styles.historyCopy}>
                  <Text style={styles.paymentMonth}>
                    {item.propertyName} • Flat {item.flatNumber}
                  </Text>
                  <Text style={styles.paymentDate}>
                    {formatShortDate(item.joiningDate)} –{' '}
                    {item.endDate ? formatShortDate(item.endDate) : 'Present'}
                  </Text>
                </View>
                <View style={styles.paymentRight}>
                  <Text style={styles.amountValue}>{formatINR(item.monthlyRent)}</Text>
                  <StatusBadge status={item.status || 'Active'} size="sm" />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="home-outline"
            title="No flat assignments recorded"
            description="Past and active flat assignments for this tenant appear here."
            style={styles.sectionGap}
          />
        )}

        {/* SECURITY DEPOSIT INFORMATION */}
        <SectionHeader
          title="Security Deposit"
          actionLabel={depositSummary?.depositId ? 'View Ledger' : 'Deposits'}
          onActionPress={() =>
            depositSummary?.depositId
              ? navigation?.navigate(STACK_ROUTES.DEPOSIT_DETAILS, {
                  depositId: depositSummary.depositId,
                })
              : navigation?.navigate(STACK_ROUTES.DEPOSITS)
          }
        />
        <View style={styles.card}>
          <View style={styles.depositTop}>
            <View style={styles.depositIconBox}>
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={COLORS.primaryNavy}
              />
            </View>
            <View style={styles.depositCopy}>
              <Text style={styles.depositTitle}>{formatINR(depositRemaining)}</Text>
              <Text style={styles.depositCaption}>
                {depositSummary
                  ? `Refundable balance • Agreement ${depositSummary.agreementNumber}`
                  : depositOriginal > 0
                  ? 'Recorded deposit on tenancy assignment'
                  : 'No security deposit recorded yet'}
              </Text>
            </View>
            <StatusBadge
              status={depositBadgeStatus}
              label={depositStatusLabel}
              size="sm"
            />
          </View>
          {depositSummary ? (
            <>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Original Deposit</Text>
                <Text style={styles.detailValue}>{formatINR(depositOriginal)}</Text>
              </View>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Total Refunded</Text>
                <Text style={styles.detailValue}>{formatINR(depositRefunded)}</Text>
              </View>
            </>
          ) : null}
        </View>

        {/* RENTAL AGREEMENT */}
        <SectionHeader
          title="Rental Agreement"
          actionLabel={agreement?.id ? 'View Details' : 'Agreements'}
          onActionPress={() =>
            agreement?.id
              ? navigation?.navigate(STACK_ROUTES.AGREEMENT_DETAILS, {
                  agreementId: agreement.id,
                  agreement,
                })
              : navigation?.navigate(STACK_ROUTES.AGREEMENTS, {
                  tenantId: tenant.id,
                  tenant,
                })
          }
        />
        <View style={styles.card}>
          {agreement ? (
            <>
              {agreement.agreementNumber ? (
                <>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Agreement No.</Text>
                    <Text style={styles.detailValue}>{agreement.agreementNumber}</Text>
                  </View>
                  <View style={styles.rowDivider} />
                </>
              ) : null}
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Lease Term</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(agreement.startDate)} –{' '}
                  {formatShortDate(agreement.endDate)}
                </Text>
              </View>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Monthly Rent</Text>
                <Text style={styles.detailValue}>{formatINR(agreement.monthlyRent)}</Text>
              </View>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Agreement Status</Text>
                <StatusBadge
                  status={agreement.status || 'Active'}
                  size="sm"
                />
              </View>
            </>
          ) : (
            <View style={styles.inlineNotice}>
              <Ionicons
                name="document-text-outline"
                size={18}
                color={COLORS.secondaryText}
                style={styles.inlineNoticeIcon}
              />
              <Text style={styles.inlineNoticeText}>
                No rental agreement linked yet. Create one in Agreement Management to track lease terms and deposits.
              </Text>
            </View>
          )}
        </View>

        {/* CURRENT MONTH RENT & PAYMENT SUMMARY */}
        <SectionHeader
          title="Rent & Payment Summary"
          actionLabel={focusRent?.outstandingBalance > 0 ? 'Record Payment' : 'Payments'}
          onActionPress={() =>
            focusRent?.outstandingBalance > 0
              ? navigation?.navigate(STACK_ROUTES.RECORD_PAYMENT, {
                  rentRecordId: focusRent.id,
                  rentRecord: focusRent,
                  tenantId: tenant.id,
                })
              : navigation?.navigate(STACK_ROUTES.MAIN_TABS, {
                  screen: TAB_ROUTES.PAYMENTS,
                })
          }
        />
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              Current Rent ({focusRent?.monthLabel || 'Monthly'})
            </Text>
            <Text style={styles.detailValue}>{formatINR(displayedMonthlyRent)}</Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Total Amount Paid</Text>
            <Text style={[styles.detailValue, { color: COLORS.success }]}>
              {formatINR(displayedRentPaid)}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Outstanding Balance</Text>
            <Text
              style={[
                styles.detailValue,
                {
                  color:
                    displayedRentOutstanding > 0 ? COLORS.warning : COLORS.success,
                },
              ]}
            >
              {formatINR(displayedRentOutstanding)}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Payment Status</Text>
            <StatusBadge
              status={displayedRentStatus}
              label={displayedRentLabel}
              size="sm"
            />
          </View>
          {focusRent?.dueDate ? (
            <>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Due Date</Text>
                <Text style={styles.detailValue}>{formatShortDate(focusRent.dueDate)}</Text>
              </View>
            </>
          ) : null}
        </View>

        {/* PAYMENT HISTORY */}
        <SectionHeader
          title="Payment History"
          actionLabel="Full History"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.PAYMENT_HISTORY, {
              tenantId: tenant.id,
              tenantName: tenant.fullName,
            })
          }
        />
        {paymentHistory.length > 0 ? (
          <View style={styles.card}>
            {paymentHistory.map((item, idx) => (
              <TouchableOpacity
                key={item.id || `pay-${idx}`}
                style={[
                  styles.paymentRow,
                  idx < paymentHistory.length - 1 ? styles.historyRowBorder : null,
                ]}
                onPress={() =>
                  item.rentRecordId || item.paymentId
                    ? navigation?.navigate(STACK_ROUTES.PAYMENT_DETAILS, {
                        transactionId: item.transactionId || item.id,
                        rentRecordId: item.rentRecordId || item.paymentId,
                      })
                    : null
                }
                activeOpacity={0.8}
              >
                <View style={styles.historyCopy}>
                  <Text style={styles.paymentMonth}>{item.monthLabel || 'Rent'}</Text>
                  <Text style={styles.paymentDate}>
                    {formatShortDate(item.paymentDate)}
                    {item.paymentMethod ? ` • ${item.paymentMethod}` : ''}
                    {item.receiptNumber ? ` • ${item.receiptNumber}` : ''}
                  </Text>
                </View>
                <View style={styles.paymentRight}>
                  <Text style={styles.amountValue}>{formatINR(item.amount)}</Text>
                  <StatusBadge status={item.status || 'Paid'} size="sm" />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="wallet-outline"
            title="No payment history"
            description="Monthly INR rent payments for this tenant will appear here once recorded."
            style={styles.sectionGap}
          />
        )}

        {/* MAINTENANCE & COMPLAINTS SUMMARY */}
        <SectionHeader
          title="Maintenance & Complaints"
          subtitle={`${details.maintenanceSummary?.totalRequests || 0} requests`}
          actionLabel="+ Request"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.ADD_MAINTENANCE, {
              tenantId: tenant.id,
              propertyId:
                activeAssignment?.propertyId || latestAssignment?.propertyId || '',
              flatId: activeAssignment?.flatId || latestAssignment?.flatId || '',
            })
          }
        />
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Pending / Open Complaints</Text>
            <Text style={[styles.detailValue, { color: COLORS.warning }]}>
              {details.maintenanceSummary?.pendingCount || 0}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Completed Repairs</Text>
            <Text style={[styles.detailValue, { color: COLORS.success }]}>
              {details.maintenanceSummary?.completedCount || 0}
            </Text>
          </View>
          {(details.maintenanceSummary?.requests || []).slice(0, 3).map((mItem) => (
            <TouchableOpacity
              key={mItem.id}
              style={styles.maintHistoryRow}
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.MAINTENANCE_DETAILS, {
                  maintenanceId: mItem.id,
                  maintenance: mItem,
                })
              }
              activeOpacity={0.8}
            >
              <View style={styles.historyCopy}>
                <Text style={styles.paymentMonth}>{mItem.title}</Text>
                <Text style={styles.paymentDate}>
                  {mItem.category} • {formatShortDate(mItem.requestDate)}
                  {mItem.actualCost > 0
                    ? ` • ${formatINR(mItem.actualCost)}`
                    : ''}
                </Text>
              </View>
              <StatusBadge
                status={mItem.status || 'PENDING'}
                label={mItem.statusLabel}
                size="sm"
              />
            </TouchableOpacity>
          ))}
          {(details.maintenanceSummary?.requests || []).length > 3 ? (
            <CustomButton
              title="View Full Tenant Maintenance History"
              variant="outlined"
              size="sm"
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.MAINTENANCE_HISTORY, {
                  tenantId: tenant.id,
                })
              }
              style={styles.maintAllBtn}
            />
          ) : null}
        </View>

        {/* ACTIONS */}
        <SectionHeader title="Tenant Actions" />
        <View style={styles.card}>
          <CustomButton
            title="Edit Tenant"
            variant="primary"
            leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.EDIT_TENANT, {
                tenantId: tenant.id,
                tenant,
              })
            }
            fullWidth
            style={styles.buttonGap}
          />

          {activeAssignment ? (
            <CustomButton
              title="End Tenancy"
              variant="danger"
              leftIcon={
                <Ionicons name="log-out-outline" size={18} color={COLORS.white} />
              }
              onPress={() => {
                setActionError('');
                setConfirmAction('endTenancy');
              }}
              fullWidth
              style={styles.buttonGap}
            />
          ) : null}

          <CustomButton
            title="View Payments"
            variant="secondary"
            leftIcon={<Ionicons name="wallet-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.MAIN_TABS, {
                screen: TAB_ROUTES.PAYMENTS,
              })
            }
            fullWidth
            style={styles.buttonGap}
          />

          <CustomButton
            title="View Agreement"
            variant="outlined"
            leftIcon={
              <Ionicons
                name="document-text-outline"
                size={18}
                color={COLORS.primaryNavy}
              />
            }
            onPress={() =>
              agreement?.id
                ? navigation?.navigate(STACK_ROUTES.AGREEMENT_DETAILS, {
                    agreementId: agreement.id,
                    agreement,
                  })
                : navigation?.navigate(STACK_ROUTES.AGREEMENTS, {
                    tenantId: tenant.id,
                    tenant,
                  })
            }
            fullWidth
            style={styles.buttonGap}
          />

          <CustomButton
            title="View Deposit History"
            variant="outlined"
            leftIcon={
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={COLORS.primaryNavy}
              />
            }
            onPress={() =>
              depositSummary?.depositId
                ? navigation?.navigate(STACK_ROUTES.DEPOSIT_DETAILS, {
                    depositId: depositSummary.depositId,
                  })
                : navigation?.navigate(STACK_ROUTES.DEPOSITS)
            }
            fullWidth
            style={styles.buttonGap}
          />

          {tenant.status === 'Active' ? (
            <CustomButton
              title="Deactivate Tenant"
              variant="outlined"
              leftIcon={
                <Ionicons name="pause-circle-outline" size={18} color={COLORS.primaryNavy} />
              }
              onPress={() => {
                setActionError('');
                setConfirmAction('deactivate');
              }}
              fullWidth
              style={styles.buttonGap}
            />
          ) : null}

          <CustomButton
            title="Delete Tenant"
            variant="outlined"
            leftIcon={
              <Ionicons name="trash-outline" size={18} color={COLORS.error} />
            }
            textStyle={styles.deleteOutlineText}
            onPress={() => {
              setActionError('');
              setConfirmAction('delete');
            }}
            fullWidth
          />
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={Boolean(confirmAction)}
        title={dialogConfig?.title || 'Confirm'}
        description={dialogConfig?.description || ''}
        cancelText="Cancel"
        confirmText={dialogConfig?.confirmText || 'Confirm'}
        confirmVariant={dialogConfig?.confirmVariant || 'danger'}
        loading={actionLoading}
        onCancel={() => !actionLoading && setConfirmAction(null)}
        onConfirm={handleConfirmAction}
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
  successText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
    flex: 1,
  },
  errorText: {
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
  errorDismiss: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '700',
    marginLeft: SPACING.SM,
  },
  profileCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XXL,
    ...SHADOWS.propertyCard,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavyLight,
    borderWidth: 1.5,
    borderColor: COLORS.secondaryEmerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.white,
  },
  profileName: {
    ...TYPOGRAPHY.mainHeading,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.white,
    marginBottom: SPACING.SM,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.XS,
  },
  contactIcon: {
    marginRight: SPACING.SM,
  },
  contactText: {
    ...TYPOGRAPHY.body,
    color: '#E2E8F0',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  sectionGap: {
    marginBottom: SPACING.XXL,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    gap: SPACING.MD,
  },
  rowDivider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  historyRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  detailLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  detailValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
    textAlign: 'right',
    flexShrink: 1,
  },
  amountValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  depositTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
  },
  depositIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depositCopy: {
    flex: 1,
  },
  depositTitle: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 18,
    color: COLORS.primaryNavy,
  },
  depositCaption: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  inlineNotice: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineNoticeIcon: {
    marginRight: SPACING.SM,
  },
  inlineNoticeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    flex: 1,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    gap: SPACING.MD,
  },
  historyCopy: {
    flex: 1,
  },
  paymentMonth: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
  },
  paymentDate: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  paymentRight: {
    alignItems: 'flex-end',
    gap: SPACING.XS,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
  deleteOutlineText: {
    color: COLORS.error,
  },
  maintHistoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.SM,
    marginTop: SPACING.SM,
    gap: SPACING.SM,
  },
  maintAllBtn: {
    marginTop: SPACING.MD,
  },
});
