import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ConfirmationDialog,
  CustomButton,
  CustomInput,
  EmptyState,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import { getInitials } from '../components/TenantCard';
import {
  TENANT_DOCUMENT_TYPES,
  addTenantDocument,
  deactivateTenant,
  deleteTenantDocument,
  deleteTenantSafely,
  endTenantAssignment,
  getTenantRentalDetails,
  markTenantVacated,
  startTenantNoticePeriod,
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
import { openPhotoPermissionsSettings } from '../utils/maintenancePhotoStorage';
import { formatLocalDateISO } from '../utils/rentStatus';
import {
  pickAndPersistTenantDocument,
  viewTenantDocument,
} from '../utils/tenantDocumentStorage';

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
    rentalHistory: [],
    agreement: tenantObj.agreement || null,
    agreements: [],
    leaseSummary: null,
    depositSummary: null,
    rentRecords: [],
    currentMonthRent: null,
    rentSummary: null,
    financialSummary: null,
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
    documents: [],
    activityTimeline: [],
    depositAmount: Number(tenantObj.securityDeposit) || 0,
  };
}

/**
 * SQLite-backed Advanced Tenant Profile screen displaying profile photo, emergency contact,
 * lifecycle transitions (Notice Period / Vacated), rental history, 30/60/90-day lease tracking,
 * local documents, accurate rent financials, maintenance summary, and activity timeline.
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
  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Notice period prompt modal state
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [noticeDateInput, setNoticeDateInput] = useState(() =>
    formatLocalDateISO(new Date())
  );
  const [expectedMoveOutInput, setExpectedMoveOutInput] = useState('');

  // Mark vacated confirmation / move-out date state
  const [vacateDateInput, setVacateDateInput] = useState(() =>
    formatLocalDateISO(new Date())
  );
  const [vacateModalOpen, setVacateModalOpen] = useState(false);

  // Document attachment modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState('Identity Document');
  const [docNotes, setDocNotes] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [docPermissionPrompt, setDocPermissionPrompt] = useState('');
  const [docToDelete, setDocToDelete] = useState(null);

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

  const handleStartNoticeSubmit = async () => {
    if (!details?.tenant?.id || actionLoading) return;
    setActionLoading(true);
    setActionError('');
    try {
      const updated = await startTenantNoticePeriod(details.tenant.id, {
        noticeDate: noticeDateInput.trim(),
        expectedMoveOutDate: expectedMoveOutInput.trim(),
      });
      setNoticeModalOpen(false);
      setFeedbackMessage(
        `"${updated.fullName}" marked as entering Notice Period.`
      );
      await loadDetails();
    } catch (error) {
      setActionError(error?.message || 'Unable to start notice period.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmVacated = async () => {
    if (!details?.tenant?.id || actionLoading) return;
    setActionLoading(true);
    setActionError('');
    try {
      const updated = await markTenantVacated(details.tenant.id, {
        moveOutDate: vacateDateInput.trim(),
      });
      setVacateModalOpen(false);
      setFeedbackMessage(
        `"${updated.fullName}" marked Vacated on ${updated.moveOutDate}. History preserved.`
      );
      await loadDetails();
    } catch (error) {
      setVacateModalOpen(false);
      setActionError(error?.message || 'Unable to mark tenant as vacated.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAttachDocument = async (source) => {
    if (!details?.tenant?.id || docBusy) return;
    setDocBusy(true);
    setDocPermissionPrompt('');
    setActionError('');
    try {
      const picked = await pickAndPersistTenantDocument({
        source,
        hint: `tenant_${details.tenant.id}`,
      });
      if (picked.permissionDenied) {
        setDocPermissionPrompt(
          picked.error || 'Enable file/photo permission in Android Settings.'
        );
        return;
      }
      if (picked.error) {
        setActionError(picked.error);
        return;
      }
      if (picked.canceled || !picked.asset?.uri) return;

      const resolvedTitle = docTitle.trim() || picked.asset.name || docType;
      await addTenantDocument({
        tenantId: details.tenant.id,
        documentType: docType,
        title: resolvedTitle,
        fileUri: picked.asset.uri,
        fileName: picked.asset.name,
        mimeType: picked.asset.mimeType,
        fileSize: picked.asset.size,
        notes: docNotes.trim(),
      });
      setDocModalOpen(false);
      setDocTitle('');
      setDocNotes('');
      setFeedbackMessage(`Document "${resolvedTitle}" saved locally.`);
      await loadDetails();
    } catch (error) {
      setActionError(error?.message || 'Unable to attach tenant document.');
    } finally {
      setDocBusy(false);
    }
  };

  const handleOpenDocument = async (docItem) => {
    setActionError('');
    try {
      await viewTenantDocument(docItem.fileUri, {
        title: docItem.title || docItem.fileName,
        mimeType: docItem.mimeType,
      });
    } catch (error) {
      setActionError(
        error?.message || 'Document could not be opened from local device storage.'
      );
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
      } else if (confirmAction === 'deleteDoc' && docToDelete?.id) {
        await deleteTenantDocument(docToDelete.id);
        setDocToDelete(null);
        setConfirmAction(null);
        setFeedbackMessage(`Removed document "${docToDelete.title}".`);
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
    rentalHistory = [],
    assignmentHistory = [],
    agreement,
    depositSummary = null,
    currentMonthRent = null,
    rentSummary = null,
    financialSummary = null,
    paymentHistory = [],
    documents = [],
    activityTimeline = [],
    depositAmount = 0,
  } = details;

  const displayRental = activeAssignment || latestAssignment || tenant;
  const focusRent = rentSummary?.focusRent || currentMonthRent || null;
  const finExpected = financialSummary?.totalRentExpected ?? rentSummary?.totalExpected ?? 0;
  const finCollected = financialSummary?.totalRentCollected ?? rentSummary?.totalPaid ?? 0;
  const finOutstanding =
    financialSummary?.totalOutstandingRent ?? rentSummary?.totalOutstanding ?? 0;
  const finOverdue = financialSummary?.totalOverdueRent ?? rentSummary?.totalOverdue ?? 0;
  const finLatestPayDate = financialSummary?.latestPaymentDate || '';

  const depositOriginal = depositSummary?.originalDeposit ?? depositAmount;
  const depositRefunded = depositSummary?.refundedAmount ?? 0;
  const depositRemaining = depositSummary?.remainingBalance ?? depositOriginal;
  const depositBadgeStatus =
    depositSummary?.badgeStatus || (depositRemaining > 0 ? 'Paid' : 'Pending');
  const depositStatusLabel =
    depositSummary?.statusLabel || (depositOriginal > 0 ? 'Held' : 'Pending');

  const initials = getInitials(tenant.fullName);
  const shownHistoryList = rentalHistory.length > 0 ? rentalHistory : assignmentHistory;
  const showNoticeAction =
    tenant.rawStatus === 'active' || tenant.rawStatus === 'upcoming';
  const showVacateAction =
    tenant.rawStatus === 'active' ||
    tenant.rawStatus === 'upcoming' ||
    tenant.rawStatus === 'notice_period';

  const dialogConfig =
    confirmAction === 'endTenancy'
      ? {
          title: 'End Tenancy?',
          description: `Ending tenancy for "${tenant.fullName}" (Flat ${activeAssignment?.flatNumber || tenant.flatNumber}) marks the flat Vacant while preserving tenant, assignment, and financial history.`,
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
      : confirmAction === 'deleteDoc'
      ? {
          title: 'Remove Tenant Document?',
          description: `Remove "${docToDelete?.title || 'this document'}" from "${tenant.fullName}"'s profile?`,
          confirmText: 'Remove',
          confirmVariant: 'danger',
        }
      : confirmAction === 'delete'
      ? {
          title: 'Delete Tenant?',
          description: `Permanent deletion is only permitted when "${tenant.fullName}" has zero flat assignments, agreements, deposits, rent, payment, or maintenance records. Otherwise, mark them Vacated or Inactive to preserve history.`,
          confirmText: 'Delete Tenant',
          confirmVariant: 'danger',
        }
      : null;

  return (
    <View style={styles.screen}>
      <Header
        title="Tenant Details"
        subtitle={displayRental?.propertyName || tenant.propertyName || 'Tenant Profile'}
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

        {/* HERO PROFILE SECTION */}
        <View style={styles.profileCard}>
          <View style={styles.profileTop}>
            {tenant.profilePhotoUri && tenant.profilePhotoAvailable !== false ? (
              <Image
                source={{ uri: tenant.profilePhotoUri }}
                style={styles.heroAvatarImage}
              />
            ) : (
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
            )}
            <StatusBadge status={tenant.status || 'Active'} size="sm" />
          </View>

          <Text style={styles.profileName}>{tenant.fullName}</Text>
          {displayRental?.propertyName ? (
            <Text style={styles.heroUnitSubtitle}>
              {displayRental.propertyName}
              {displayRental.flatNumber && displayRental.flatNumber !== '—'
                ? ` • Flat ${displayRental.flatNumber}`
                : ''}
            </Text>
          ) : null}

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

          {tenant.profilePhotoUri && tenant.profilePhotoAvailable === false ? (
            <Text style={styles.heroPhotoMissing}>
              Profile photo file missing from device storage. Edit profile to re-attach.
            </Text>
          ) : null}
        </View>

        {/* PERSONAL & LIFECYCLE DETAILS */}
        <SectionHeader
          title="Personal & Lifecycle Profile"
          actionLabel="Edit"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.EDIT_TENANT, {
              tenantId: tenant.id,
              tenant,
            })
          }
        />
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Tenant Status</Text>
            <StatusBadge status={tenant.status || 'Active'} size="sm" />
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Occupancy Start Date</Text>
            <Text style={styles.detailValue}>
              {displayRental?.joiningDate || tenant.joiningDate
                ? formatShortDate(displayRental?.joiningDate || tenant.joiningDate)
                : 'Not set'}
            </Text>
          </View>
          {tenant.noticeDate ? (
            <>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Notice Started</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(tenant.noticeDate)}
                </Text>
              </View>
            </>
          ) : null}
          {tenant.expectedMoveOutDate ? (
            <>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Expected Move-Out</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(tenant.expectedMoveOutDate)}
                </Text>
              </View>
            </>
          ) : null}
          {tenant.moveOutDate ? (
            <>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Move-Out Date</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(tenant.moveOutDate)}
                </Text>
              </View>
            </>
          ) : null}
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Permanent Address</Text>
            <Text style={styles.detailValue}>
              {tenant.permanentAddress || 'Not provided'}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Additional Notes</Text>
            <Text style={styles.detailValue}>
              {tenant.notes || 'None added'}
            </Text>
          </View>
        </View>

        {/* EMERGENCY CONTACT INFORMATION */}
        <SectionHeader
          title="Emergency Contact"
          actionLabel="Edit"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.EDIT_TENANT, {
              tenantId: tenant.id,
              tenant,
            })
          }
        />
        <View style={styles.card}>
          {tenant.emergencyContactName ||
          tenant.emergencyContactPhone ||
          tenant.emergencyContact ? (
            <>
              {tenant.emergencyContactName ? (
                <>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Contact Person</Text>
                    <Text style={styles.detailValue}>
                      {tenant.emergencyContactName}
                    </Text>
                  </View>
                  <View style={styles.rowDivider} />
                </>
              ) : null}
              {tenant.emergencyContactRelationship ? (
                <>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Relationship</Text>
                    <Text style={styles.detailValue}>
                      {tenant.emergencyContactRelationship}
                    </Text>
                  </View>
                  <View style={styles.rowDivider} />
                </>
              ) : null}
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Primary Phone</Text>
                <Text style={styles.detailValue}>
                  {tenant.emergencyContactPhone || tenant.emergencyContact || '—'}
                </Text>
              </View>
              {tenant.emergencyContactAltPhone ? (
                <>
                  <View style={styles.rowDivider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Alternative Phone</Text>
                    <Text style={styles.detailValue}>
                      {tenant.emergencyContactAltPhone}
                    </Text>
                  </View>
                </>
              ) : null}
            </>
          ) : (
            <View style={styles.inlineNotice}>
              <Ionicons
                name="call-outline"
                size={18}
                color={COLORS.secondaryText}
                style={styles.inlineNoticeIcon}
              />
              <Text style={styles.inlineNoticeText}>
                No emergency contact recorded. Tap Edit to add a contact name, relationship, and phone.
              </Text>
            </View>
          )}
        </View>

        {/* FINANCIAL SUMMARY (COLLECTED RENT VS DEPOSITS STRICTLY SEPARATED) */}
        <SectionHeader
          title="Tenant Financial Summary"
          subtitle="Rent & Payment Summary"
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
            <Text style={styles.detailLabel}>Total Rent Expected</Text>
            <Text style={styles.detailValue}>{formatINR(finExpected)}</Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Total Rent Collected</Text>
            <Text style={[styles.detailValue, { color: COLORS.success }]}>
              {formatINR(finCollected)}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Outstanding Balance</Text>
            <Text
              style={[
                styles.detailValue,
                { color: finOutstanding > 0 ? COLORS.warning : COLORS.success },
              ]}
            >
              {formatINR(finOutstanding)}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Overdue Rent</Text>
            <Text
              style={[
                styles.detailValue,
                { color: finOverdue > 0 ? COLORS.error : COLORS.secondaryText },
              ]}
            >
              {formatINR(finOverdue)}
            </Text>
          </View>
          {focusRent ? (
            <>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>
                  Current Rent ({focusRent.monthLabel || 'Monthly'})
                </Text>
                <StatusBadge
                  status={focusRent.badgeStatus || focusRent.status || 'Pending'}
                  label={focusRent.badgeLabel}
                  size="sm"
                />
              </View>
            </>
          ) : null}
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Security Deposit Held (Separate)</Text>
            <Text style={[styles.detailValue, styles.amountValue]}>
              {formatINR(depositRemaining)}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Latest Payment Date</Text>
            <Text style={styles.detailValue}>
              {finLatestPayDate ? formatShortDate(finLatestPayDate) : 'No payments yet'}
            </Text>
          </View>
        </View>

        {/* LEASE EXPIRY TRACKING */}
        <SectionHeader
          title="Lease Expiry & Agreement"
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
                <Text style={styles.detailLabel}>Start Date</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(agreement.startDate)}
                </Text>
              </View>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Expiry Date</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(agreement.endDate)}
                </Text>
              </View>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Remaining Lease Duration</Text>
                <Text
                  style={[
                    styles.detailValue,
                    {
                      color:
                        agreement.expiryBucket === 'expired'
                          ? COLORS.error
                          : agreement.expiryBucket === 'within_30'
                          ? COLORS.warning
                          : COLORS.primaryNavy,
                    },
                  ]}
                >
                  {agreement.durationText || '—'}
                </Text>
              </View>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Expiry Window & Status</Text>
                <StatusBadge
                  status={agreement.status || 'Active'}
                  label={
                    agreement.expiryLabel
                      ? `${agreement.status} • ${agreement.expiryLabel}`
                      : agreement.status
                  }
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
                No rental agreement linked yet. Create one in Agreements to track 30/60/90-day expiry reminders.
              </Text>
            </View>
          )}
        </View>

        {/* RENTAL & ASSIGNMENT HISTORY */}
        <SectionHeader
          title="Rental & Assignment History"
          subtitle={`${shownHistoryList.length} ${
            shownHistoryList.length === 1 ? 'record' : 'records'
          }`}
        />
        {shownHistoryList.length > 0 ? (
          <View style={styles.card}>
            {shownHistoryList.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.rentalHistoryItem,
                  idx < shownHistoryList.length - 1 ? styles.historyRowBorder : null,
                ]}
              >
                <View style={styles.rentalHistoryTop}>
                  <Text style={styles.paymentMonth}>
                    {item.propertyName} • Flat {item.flatNumber}
                  </Text>
                  <StatusBadge status={item.status || 'Active'} size="sm" />
                </View>
                <Text style={styles.paymentDate}>
                  Move-in: {formatShortDate(item.moveInDate || item.joiningDate)} • Move-out:{' '}
                  {item.moveOutDate || item.endDate
                    ? formatShortDate(item.moveOutDate || item.endDate)
                    : 'Present'}
                </Text>
                <Text style={styles.paymentDate}>
                  Rent: {formatINR(item.monthlyRent)} • Deposit: {formatINR(item.securityDeposit)}
                </Text>
                {item.agreementStartDate ? (
                  <Text style={styles.paymentDate}>
                    Lease ({item.agreementNumber || 'Agreement'}):{' '}
                    {formatShortDate(item.agreementStartDate)} –{' '}
                    {formatShortDate(item.agreementEndDate)} ({item.agreementStatus})
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="home-outline"
            title="No rental history recorded"
            description="Current and previous flat stays for this tenant remain preserved here."
            style={styles.sectionGap}
          />
        )}

        {/* TENANT DOCUMENTS (LOCAL DEVICE STORAGE ONLY) */}
        <SectionHeader
          title="Tenant Documents"
          subtitle={`${documents.length} attached`}
          actionLabel="+ Attach"
          onActionPress={() => {
            setDocPermissionPrompt('');
            setDocModalOpen(true);
          }}
        />
        <View style={styles.card}>
          <View style={styles.docPrivacyBox}>
            <Ionicons
              name="lock-closed-outline"
              size={16}
              color={COLORS.primaryNavy}
              style={styles.inlineNoticeIcon}
            />
            <Text style={styles.docPrivacyText}>
              Documents stay private in app storage on this device and are never uploaded externally. Local document files are referenced by path and are not embedded inside JSON database backups.
            </Text>
          </View>

          {documents.length > 0 ? (
            documents.map((docItem, idx) => (
              <View
                key={docItem.id}
                style={[
                  styles.docRow,
                  idx < documents.length - 1 ? styles.historyRowBorder : null,
                ]}
              >
                <View style={styles.historyCopy}>
                  <Text style={styles.paymentMonth}>{docItem.title}</Text>
                  <Text style={styles.paymentDate}>
                    {docItem.documentType} • {docItem.fileName}
                    {docItem.fileSize > 0
                      ? ` (${Math.max(1, Math.round(docItem.fileSize / 1024))} KB)`
                      : ''}
                  </Text>
                  {!docItem.fileExists ? (
                    <Text style={styles.missingFileText}>
                      File missing from device storage
                    </Text>
                  ) : null}
                </View>

                <View style={styles.docActions}>
                  <TouchableOpacity
                    style={styles.docIconBtn}
                    onPress={() => handleOpenDocument(docItem)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${docItem.title}`}
                  >
                    <Ionicons
                      name="open-outline"
                      size={18}
                      color={COLORS.primaryNavy}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.docIconBtn}
                    onPress={() => {
                      setDocToDelete(docItem);
                      setConfirmAction('deleteDoc');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${docItem.title}`}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={COLORS.error}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          ) : (
            <EmptyState
              iconName="folder-open-outline"
              title="No documents attached"
              description="Attach tenant ID proof, address proof, or rental documents privately on-device."
              actionLabel="Attach Document"
              onActionPress={() => setDocModalOpen(true)}
            />
          )}
        </View>

        {/* SECURITY DEPOSIT LEDGER */}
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

        {/* RECENT PAYMENT HISTORY */}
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
        </View>

        {/* TENANT ACTIVITY TIMELINE */}
        <SectionHeader
          title="Activity Timeline"
          subtitle={`${activityTimeline.length} events`}
        />
        {activityTimeline.length > 0 ? (
          <View style={styles.card}>
            {activityTimeline.map((evt, idx) => (
              <View
                key={evt.id}
                style={[
                  styles.timelineRow,
                  idx < activityTimeline.length - 1 ? styles.historyRowBorder : null,
                ]}
              >
                <View style={styles.timelineDotBox}>
                  <Ionicons
                    name={evt.icon || 'time-outline'}
                    size={16}
                    color={
                      evt.tone === 'error'
                        ? COLORS.error
                        : evt.tone === 'warning'
                        ? COLORS.warning
                        : evt.tone === 'success' || evt.tone === 'emerald'
                        ? COLORS.secondaryEmerald
                        : COLORS.primaryNavy
                    }
                  />
                </View>
                <View style={styles.historyCopy}>
                  <View style={styles.rentalHistoryTop}>
                    <Text style={styles.paymentMonth}>{evt.title}</Text>
                    <Text style={styles.timelineDate}>
                      {formatShortDate(evt.eventDate)}
                    </Text>
                  </View>
                  {evt.description ? (
                    <Text style={styles.paymentDate}>{evt.description}</Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <EmptyState
            iconName="time-outline"
            title="No activity recorded yet"
            description="Tenant registrations, agreements, payments, notice periods, and repairs appear chronologically here."
            style={styles.sectionGap}
          />
        )}

        {/* LIFECYCLE & PROFILE ACTIONS */}
        <SectionHeader title="Lifecycle & Profile Actions" />
        <View style={styles.card}>
          <CustomButton
            title="Edit Tenant Profile"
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

          {showNoticeAction ? (
            <CustomButton
              title="Start Notice Period"
              variant="outlined"
              leftIcon={
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={COLORS.warning}
                />
              }
              onPress={() => {
                setNoticeDateInput(formatLocalDateISO(new Date()));
                setExpectedMoveOutInput('');
                setNoticeModalOpen(true);
              }}
              fullWidth
              style={styles.buttonGap}
            />
          ) : null}

          {showVacateAction ? (
            <CustomButton
              title="Mark as Vacated"
              variant="danger"
              leftIcon={
                <Ionicons name="log-out-outline" size={18} color={COLORS.white} />
              }
              onPress={() => {
                setVacateDateInput(
                  tenant.expectedMoveOutDate || formatLocalDateISO(new Date())
                );
                setVacateModalOpen(true);
              }}
              fullWidth
              style={styles.buttonGap}
            />
          ) : null}

          <CustomButton
            title="Attach Tenant Document"
            variant="secondary"
            leftIcon={
              <Ionicons name="document-attach-outline" size={18} color={COLORS.white} />
            }
            onPress={() => {
              setDocPermissionPrompt('');
              setDocModalOpen(true);
            }}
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

          {activeAssignment ? (
            <CustomButton
              title="End Tenancy"
              variant="outlined"
              onPress={() => {
                setActionError('');
                setConfirmAction('endTenancy');
              }}
              fullWidth
              style={styles.buttonGap}
            />
          ) : null}

          {tenant.status === 'Active' ? (
            <CustomButton
              title="Deactivate Tenant"
              variant="outlined"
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

      {/* NOTICE PERIOD MODAL */}
      {noticeModalOpen ? (
        <Modal
          visible
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => !actionLoading && setNoticeModalOpen(false)}
        >
          <TouchableWithoutFeedback
            onPress={() => !actionLoading && setNoticeModalOpen(false)}
          >
            <View style={styles.modalBackdrop}>
              <TouchableWithoutFeedback>
                <View style={styles.modalCard}>
                  <Text style={styles.modalTitle}>Start Notice Period</Text>
                  <Text style={styles.modalDesc}>
                    Marks &quot;{tenant.fullName}&quot; as entering their notice period while preserving occupancy & rent billing until move-out.
                  </Text>
                  <CustomInput
                    label="Notice Date"
                    value={noticeDateInput}
                    onChangeText={setNoticeDateInput}
                    placeholder="YYYY-MM-DD"
                    maxLength={10}
                  />
                  <CustomInput
                    label="Expected Move-Out Date (Optional)"
                    value={expectedMoveOutInput}
                    onChangeText={setExpectedMoveOutInput}
                    placeholder="YYYY-MM-DD"
                    maxLength={10}
                  />
                  <View style={styles.modalBtnRow}>
                    <CustomButton
                      title="Cancel"
                      variant="outlined"
                      onPress={() => setNoticeModalOpen(false)}
                      disabled={actionLoading}
                      style={styles.halfBtn}
                    />
                    <CustomButton
                      title="Confirm Notice"
                      variant="primary"
                      onPress={handleStartNoticeSubmit}
                      loading={actionLoading}
                      disabled={actionLoading}
                      style={styles.halfBtn}
                    />
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      ) : null}

      {/* MARK VACATED MODAL */}
      {vacateModalOpen ? (
        <Modal
          visible
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => !actionLoading && setVacateModalOpen(false)}
        >
          <TouchableWithoutFeedback
            onPress={() => !actionLoading && setVacateModalOpen(false)}
          >
            <View style={styles.modalBackdrop}>
              <TouchableWithoutFeedback>
                <View style={styles.modalCard}>
                  <Text style={styles.modalTitle}>Mark Tenant Vacated</Text>
                  <Text style={styles.modalDesc}>
                    Records move-out date for &quot;{tenant.fullName}&quot;, frees any occupied flat to Vacant, and keeps all rental & payment history intact. The tenant is never deleted.
                  </Text>
                  <CustomInput
                    label="Move-Out Date"
                    value={vacateDateInput}
                    onChangeText={setVacateDateInput}
                    placeholder="YYYY-MM-DD"
                    maxLength={10}
                  />
                  <View style={styles.modalBtnRow}>
                    <CustomButton
                      title="Cancel"
                      variant="outlined"
                      onPress={() => setVacateModalOpen(false)}
                      disabled={actionLoading}
                      style={styles.halfBtn}
                    />
                    <CustomButton
                      title="Mark Vacated"
                      variant="danger"
                      onPress={handleConfirmVacated}
                      loading={actionLoading}
                      disabled={actionLoading}
                      style={styles.halfBtn}
                    />
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      ) : null}

      {/* ATTACH DOCUMENT MODAL */}
      {docModalOpen ? (
        <Modal
          visible
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => !docBusy && setDocModalOpen(false)}
        >
          <TouchableWithoutFeedback
            onPress={() => !docBusy && setDocModalOpen(false)}
          >
            <View style={styles.modalBackdrop}>
              <TouchableWithoutFeedback>
                <View style={styles.modalCard}>
                  <Text style={styles.modalTitle}>Attach Tenant Document</Text>
                  <Text style={styles.modalDesc}>
                    Stored privately inside app storage on this Android device (PDF or image, up to 15 MB).
                  </Text>

                  <Text style={styles.modalSubLabel}>Document Category</Text>
                  <View style={styles.docTypeWrap}>
                    {TENANT_DOCUMENT_TYPES.map((typeOption) => {
                      const sel = docType === typeOption;
                      return (
                        <TouchableOpacity
                          key={typeOption}
                          style={[
                            styles.docTypeChip,
                            sel ? styles.docTypeChipSel : null,
                          ]}
                          onPress={() => setDocType(typeOption)}
                        >
                          <Text
                            style={[
                              styles.docTypeText,
                              sel ? styles.docTypeTextSel : null,
                            ]}
                          >
                            {typeOption}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <CustomInput
                    label="Document Title (Optional)"
                    value={docTitle}
                    onChangeText={setDocTitle}
                    placeholder="e.g., Aadhaar Card Copy / Signed Agreement"
                  />

                  {docPermissionPrompt ? (
                    <View style={styles.permBox}>
                      <Text style={styles.permText}>{docPermissionPrompt}</Text>
                      <CustomButton
                        title="Open Android Settings"
                        variant="outlined"
                        onPress={openPhotoPermissionsSettings}
                      />
                    </View>
                  ) : null}

                  <CustomButton
                    title={docBusy ? 'Attaching...' : 'Choose PDF or Document File'}
                    variant="primary"
                    onPress={() => handleAttachDocument('document')}
                    loading={docBusy}
                    disabled={docBusy}
                    fullWidth
                    style={styles.buttonGap}
                  />
                  <View style={styles.modalBtnRow}>
                    <CustomButton
                      title="Gallery Image"
                      variant="outlined"
                      onPress={() => handleAttachDocument('library')}
                      disabled={docBusy}
                      style={styles.halfBtn}
                    />
                    <CustomButton
                      title="Close"
                      variant="outlined"
                      onPress={() => setDocModalOpen(false)}
                      disabled={docBusy}
                      style={styles.halfBtn}
                    />
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      ) : null}

      <ConfirmationDialog
        visible={Boolean(confirmAction)}
        title={dialogConfig?.title || 'Confirm'}
        description={dialogConfig?.description || ''}
        cancelText="Cancel"
        confirmText={dialogConfig?.confirmText || 'Confirm'}
        confirmVariant={dialogConfig?.confirmVariant || 'danger'}
        loading={actionLoading}
        onCancel={() => {
          if (!actionLoading) {
            setConfirmAction(null);
            setDocToDelete(null);
          }
        }}
        onConfirm={handleConfirmAction}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...COMPONENT_STYLES.screenContainer },
  centerWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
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
  bannerIcon: { marginRight: SPACING.SM },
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
  heroAvatarImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: COLORS.secondaryEmerald,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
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
    marginBottom: 4,
  },
  heroUnitSubtitle: {
    ...TYPOGRAPHY.caption,
    color: '#A7F3D0',
    fontWeight: '600',
    marginBottom: SPACING.SM,
  },
  heroPhotoMissing: {
    ...TYPOGRAPHY.caption,
    color: '#FDE68A',
    marginTop: SPACING.SM,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.XS,
  },
  contactIcon: { marginRight: SPACING.SM },
  contactText: {
    ...TYPOGRAPHY.body,
    color: '#E2E8F0',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  sectionGap: { marginBottom: SPACING.XXL },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    gap: SPACING.MD,
  },
  rowDivider: { height: 1, backgroundColor: COLORS.divider },
  historyRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  detailLabel: { ...TYPOGRAPHY.caption, color: COLORS.secondaryText },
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
  rentalHistoryItem: {
    paddingVertical: SPACING.SM + 2,
    gap: 2,
  },
  rentalHistoryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
  },
  docPrivacyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  docPrivacyText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    flex: 1,
    lineHeight: 17,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  docActions: { flexDirection: 'row', gap: SPACING.SM },
  docIconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingFileText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.warning,
    fontWeight: '600',
    marginTop: 2,
  },
  depositTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.MD },
  depositIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depositCopy: { flex: 1 },
  depositTitle: {
    ...TYPOGRAPHY.financialAmount,
    fontSize: 18,
    color: COLORS.primaryNavy,
  },
  depositCaption: { ...TYPOGRAPHY.caption, color: COLORS.secondaryText },
  inlineNotice: { flexDirection: 'row', alignItems: 'center' },
  inlineNoticeIcon: { marginRight: SPACING.SM },
  inlineNoticeText: { ...TYPOGRAPHY.caption, color: COLORS.secondaryText, flex: 1 },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    gap: SPACING.MD,
  },
  historyCopy: { flex: 1 },
  paymentMonth: { ...TYPOGRAPHY.cardTitle, fontSize: 14 },
  paymentDate: { ...TYPOGRAPHY.caption, color: COLORS.secondaryText },
  paymentRight: { alignItems: 'flex-end', gap: SPACING.XS },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  timelineDotBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  timelineDate: { ...TYPOGRAPHY.caption, color: COLORS.secondaryText, fontSize: 11 },
  buttonGap: { marginBottom: SPACING.MD },
  deleteOutlineText: { color: COLORS.error },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.XS,
  },
  modalDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: SPACING.MD,
    lineHeight: 18,
  },
  modalSubLabel: {
    ...COMPONENT_STYLES.inputLabel,
    marginBottom: SPACING.XS,
  },
  docTypeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  docTypeChip: {
    paddingVertical: 5,
    paddingHorizontal: SPACING.MD,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
  },
  docTypeChipSel: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  docTypeText: { ...TYPOGRAPHY.caption, color: COLORS.primaryText, fontWeight: '600' },
  docTypeTextSel: { color: COLORS.white },
  permBox: {
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  permText: { ...TYPOGRAPHY.caption, color: COLORS.warning, fontWeight: '600' },
  modalBtnRow: { flexDirection: 'row', gap: SPACING.MD, marginTop: SPACING.XS },
  halfBtn: { flex: 1 },
});
