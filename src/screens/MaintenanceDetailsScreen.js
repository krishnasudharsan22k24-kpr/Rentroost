import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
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
  CustomInput,
  EmptyState,
  FilterChipRow,
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  addMaintenanceAttachment,
  assignTechnicianToRequest,
  cancelMaintenanceRequest,
  completeMaintenanceRequest,
  getAllServiceProviders,
  getMaintenanceRequestById,
  recordMaintenanceExpense,
  removeMaintenanceAttachment,
  startMaintenanceRequest,
  updateMaintenancePriority,
} from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { formatLocalDateISO } from '../utils/rentStatus';
import {
  openPhotoPermissionsSettings,
  pickMaintenancePhoto,
} from '../utils/maintenancePhotoStorage';
import {
  MAINTENANCE_PHOTO_TYPES,
  MAINTENANCE_PRIORITIES,
  PAYMENT_METHODS,
} from '../utils/validators';

const PHOTO_TYPE_LABELS = {
  before: 'Before Repair',
  after: 'After Repair',
  reference: 'Reference',
};

/**
 * Complete SQLite maintenance request workflow, technician assignment,
 * actual expense tracking, and local before/after photo attachments screen.
 */
export default function MaintenanceDetailsScreen({
  navigation,
  route,
  maintenance: propItem,
}) {
  const incoming = propItem || route?.params?.maintenance || null;
  const maintenanceId =
    route?.params?.maintenanceId || incoming?.id || '';
  const isPrototypePreview =
    Boolean(route?.params?.isPrototypePreview) || (!maintenanceId && !incoming);

  const [request, setRequest] = useState(incoming);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(Boolean(maintenanceId) && !incoming);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState(
    route?.params?.successMessage || ''
  );
  const [actionError, setActionError] = useState('');
  const [photoPermError, setPhotoPermError] = useState('');

  // Complete Modal
  const [completeModalVisible, setCompleteModalVisible] = useState(false);
  const [completionDate, setCompletionDate] = useState(formatLocalDateISO(new Date()));
  const [finalCost, setFinalCost] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [vendorName, setVendorName] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');

  // Expense Modal
  const [expenseModalVisible, setExpenseModalVisible] = useState(false);
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expDate, setExpDate] = useState(formatLocalDateISO(new Date()));
  const [expMethod, setExpMethod] = useState('Cash');
  const [expVendor, setExpVendor] = useState('');
  const [expNotes, setExpNotes] = useState('');

  // Technician Modal & Photo Gallery
  const [techPickerVisible, setTechPickerVisible] = useState(false);
  const [selectedPhotoType, setSelectedPhotoType] = useState('before');
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [confirmCancelVisible, setConfirmCancelVisible] = useState(false);
  const [photoToDelete, setPhotoToDelete] = useState(null);

  const hasLoadedRef = useRef(false);

  const loadDetails = useCallback(
    async ({ isRefresh = false } = {}) => {
      if (isPrototypePreview || !maintenanceId) {
        setLoading(false);
        return;
      }

      if (isRefresh) setRefreshing(true);
      else if (!hasLoadedRef.current && !incoming) setLoading(true);
      setLoadError('');

      try {
        const [reqObj, providerList] = await Promise.all([
          getMaintenanceRequestById(maintenanceId),
          getAllServiceProviders({ activeOnly: true }),
        ]);

        if (!reqObj) {
          setRequest(null);
          setLoadError('Maintenance request not found in local SQLite storage.');
          return;
        }

        hasLoadedRef.current = true;
        setRequest(reqObj);
        setProviders(Array.isArray(providerList) ? providerList : []);
      } catch (error) {
        setLoadError(
          error?.message || 'Unable to load maintenance request details.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isPrototypePreview, maintenanceId, incoming]
  );

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') return undefined;
    return navigation.addListener('focus', () => {
      if (maintenanceId) loadDetails({ isRefresh: true });
    });
  }, [navigation, maintenanceId, loadDetails]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handlePriorityChange = async (nextPriority) => {
    if (!request?.id || busy || request.priority === nextPriority) return;
    setBusy(true);
    setActionError('');
    try {
      const updated = await updateMaintenancePriority(request.id, nextPriority);
      setRequest(updated);
      setFeedbackMessage(`Priority updated to ${nextPriority}.`);
    } catch (error) {
      setActionError(error?.message || 'Unable to update priority.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartWork = async () => {
    if (!request?.id || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const updated = await startMaintenanceRequest(request.id);
      setRequest(updated);
      setFeedbackMessage('Request marked as In Progress.');
    } catch (error) {
      setActionError(error?.message || 'Unable to start maintenance work.');
    } finally {
      setBusy(false);
    }
  };

  const openCompleteModal = () => {
    setCompletionDate(formatLocalDateISO(new Date()));
    setFinalCost(
      request?.actualCost > 0
        ? String(request.actualCost)
        : request?.estimatedCost > 0
        ? String(request.estimatedCost)
        : ''
    );
    setVendorName(request?.assignedPerson || '');
    setCompletionNotes('');
    setActionError('');
    setCompleteModalVisible(true);
  };

  const handleCompleteSubmit = async () => {
    if (!request?.id || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const updated = await completeMaintenanceRequest(request.id, {
        completionDate,
        finalCost: finalCost !== '' ? Number(finalCost) : 0,
        paymentMethod,
        vendorName,
        completionNotes,
      });
      setRequest(updated);
      setCompleteModalVisible(false);
      setFeedbackMessage('Maintenance request marked as Completed.');
    } catch (error) {
      setActionError(error?.message || 'Unable to complete maintenance request.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!request?.id || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const updated = await cancelMaintenanceRequest(request.id);
      setRequest(updated);
      setConfirmCancelVisible(false);
      setFeedbackMessage('Maintenance request cancelled (history preserved).');
    } catch (error) {
      setConfirmCancelVisible(false);
      setActionError(error?.message || 'Unable to cancel maintenance request.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignTechnician = async (provider) => {
    if (!request?.id || busy) return;
    setTechPickerVisible(false);
    setBusy(true);
    setActionError('');
    try {
      const updated = await assignTechnicianToRequest(request.id, {
        technicianId: provider ? provider.id : '',
        assignedDate: formatLocalDateISO(new Date()),
      });
      setRequest(updated);
      setFeedbackMessage(
        provider
          ? `Assigned technician "${provider.name}".`
          : 'Cleared technician assignment.'
      );
    } catch (error) {
      setActionError(error?.message || 'Unable to update technician assignment.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordExpense = async () => {
    if (!request?.id || busy) return;
    setBusy(true);
    setActionError('');
    try {
      await recordMaintenanceExpense({
        maintenanceRequestId: request.id,
        amount: expAmount,
        estimatedCost: request.estimatedCost,
        description: expDesc,
        paymentDate: expDate,
        paymentMethod: expMethod,
        vendorName: expVendor || request.assignedPerson,
        notes: expNotes,
      });
      const updated = await getMaintenanceRequestById(request.id);
      setRequest(updated);
      setExpenseModalVisible(false);
      setExpAmount('');
      setExpDesc('');
      setExpNotes('');
      setFeedbackMessage('Actual maintenance expense recorded.');
    } catch (error) {
      setActionError(error?.message || 'Unable to record maintenance expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPhoto = async (source) => {
    if (!request?.id || busy) return;
    setPhotoPermError('');
    setActionError('');
    const result = await pickMaintenancePhoto({
      source,
      hint: `req_${request.id}_${selectedPhotoType}`,
    });

    if (result.permissionDenied) {
      setPhotoPermError(result.error || 'Permission needed to access photos.');
      return;
    }
    if (result.error) {
      setActionError(result.error);
      return;
    }
    if (!result.canceled && result.asset) {
      setBusy(true);
      try {
        await addMaintenanceAttachment(request.id, {
          photoType: selectedPhotoType,
          fileUri: result.asset.uri,
          fileName: result.asset.fileName,
          mimeType: result.asset.mimeType,
          fileSize: result.asset.fileSize,
        });
        const updated = await getMaintenanceRequestById(request.id);
        setRequest(updated);
        setFeedbackMessage(
          `Attached ${PHOTO_TYPE_LABELS[selectedPhotoType] || selectedPhotoType} photo.`
        );
      } catch (error) {
        setActionError(error?.message || 'Unable to store photograph reference.');
      } finally {
        setBusy(false);
      }
    }
  };

  const handleConfirmDeletePhoto = async () => {
    if (!photoToDelete?.id || busy) return;
    setBusy(true);
    try {
      await removeMaintenanceAttachment(photoToDelete.id);
      setPhotoToDelete(null);
      const updated = await getMaintenanceRequestById(request.id);
      setRequest(updated);
      setFeedbackMessage('Photo attachment removed.');
    } catch (error) {
      setPhotoToDelete(null);
      setActionError(error?.message || 'Unable to remove attachment.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Maintenance Details"
          subtitle="Loading..."
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator message="Loading maintenance record..." fullScreen />
      </View>
    );
  }

  if (!isPrototypePreview && !request && loadError) {
    return (
      <View style={styles.screen}>
        <Header
          title="Maintenance Details"
          subtitle="Service Request"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrap}>
          <EmptyState
            iconName="construct-outline"
            title="Request Not Found"
            description={loadError}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const display = request || {
    title: 'Maintenance Preview',
    category: 'Plumbing',
    priority: 'MEDIUM',
    status: 'PENDING',
    statusLabel: 'Pending',
    propertyName: 'RentRoost Property',
    flatNumber: '—',
    tenantName: '',
    requestDate: '',
    estimatedCost: 0,
    actualCost: 0,
    assignedPerson: '',
    description: 'Maintenance details and photos load from local SQLite storage.',
    expenses: [],
    attachments: [],
  };

  const expensesList = Array.isArray(display.expenses) ? display.expenses : [];
  const attachmentsList = Array.isArray(display.attachments)
    ? display.attachments
    : [];
  const statusCode = String(display.status || 'PENDING').toUpperCase();
  const isTerminal = statusCode === 'COMPLETED' || statusCode === 'CANCELLED';

  return (
    <View style={styles.screen}>
      <Header
        title="Maintenance Details"
        subtitle={display.category || 'Service Request'}
        showBack
        onBackPress={handleBack}
        rightAction={
          !isPrototypePreview && display.id ? (
            <TouchableOpacity
              onPress={() =>
                navigation?.navigate(STACK_ROUTES.ADD_MAINTENANCE, {
                  maintenanceId: display.id,
                  maintenance: display,
                })
              }
              style={styles.headerEditBtn}
              accessibilityRole="button"
              accessibilityLabel="Edit Maintenance Request"
            >
              <Ionicons name="create-outline" size={18} color={COLORS.primaryNavy} />
            </TouchableOpacity>
          ) : null
        }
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
            <TouchableOpacity onPress={() => setFeedbackMessage('')}>
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={COLORS.error}
              style={styles.bannerIcon}
            />
            <Text style={styles.errorText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroIconBox}>
              <Ionicons name="construct-outline" size={22} color={COLORS.white} />
            </View>
            <View style={styles.heroBadges}>
              <StatusBadge status={display.priority || 'MEDIUM'} size="sm" />
              <StatusBadge
                status={display.status || 'PENDING'}
                label={display.statusLabel}
                size="sm"
              />
            </View>
          </View>
          <Text style={styles.heroCategory}>{display.category}</Text>
          <Text style={styles.heroTitle}>{display.title}</Text>
          <Text style={styles.heroSubtitle}>
            {display.propertyName}
            {display.flatNumber ? ` • Flat ${display.flatNumber}` : ''}
          </Text>
        </View>

        {/* Request Info */}
        <SectionHeader title="Request Details" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Tenant</Text>
            <Text style={styles.value}>{display.tenantName || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Request Date</Text>
            <Text style={styles.value}>
              {display.requestDate ? formatShortDate(display.requestDate) : '—'}
            </Text>
          </View>
          {display.expectedCompletionDate ? (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.label}>Expected Completion</Text>
                <Text style={styles.value}>
                  {formatShortDate(display.expectedCompletionDate)}
                </Text>
              </View>
            </>
          ) : null}
          {display.completionDate ? (
            <>
              <View style={styles.divider} />
              <View style={styles.row}>
                <Text style={styles.label}>Completed On</Text>
                <Text style={[styles.value, { color: COLORS.success }]}>
                  {formatShortDate(display.completionDate)}
                </Text>
              </View>
            </>
          ) : null}
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Technician</Text>
            <Text style={styles.value}>{display.assignedPerson || 'Unassigned'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Estimated Cost</Text>
            <Text style={styles.value}>{formatINR(display.estimatedCost || 0)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Actual Cost Spent</Text>
            <Text style={[styles.value, { color: COLORS.primaryNavy }]}>
              {formatINR(display.actualCost || 0)}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.descWrap}>
            <Text style={styles.label}>Description</Text>
            <Text style={styles.descText}>{display.description}</Text>
          </View>
          {display.completionNotes ? (
            <>
              <View style={styles.divider} />
              <View style={styles.descWrap}>
                <Text style={styles.label}>Completion Notes</Text>
                <Text style={styles.descText}>{display.completionNotes}</Text>
              </View>
            </>
          ) : null}
        </View>

        {/* Priority & Status Workflow */}
        {!isPrototypePreview && display.id ? (
          <>
            <SectionHeader title="Priority & Workflow" />
            <View style={styles.card}>
              <FilterChipRow
                label="Priority Level"
                options={MAINTENANCE_PRIORITIES}
                selectedValue={display.priority || 'MEDIUM'}
                onSelect={handlePriorityChange}
              />

              <CustomButton
                title={
                  display.assignedPerson
                    ? `Technician: ${display.assignedPerson} (Change)`
                    : 'Assign Technician'
                }
                variant="outlined"
                leftIcon={
                  <Ionicons name="person-outline" size={18} color={COLORS.primaryNavy} />
                }
                onPress={() => setTechPickerVisible(true)}
                fullWidth
                style={styles.btnGap}
              />

              {statusCode === 'PENDING' ? (
                <CustomButton
                  title="Start Repair Work (Move to In Progress)"
                  variant="secondary"
                  loading={busy}
                  onPress={handleStartWork}
                  fullWidth
                  style={styles.btnGap}
                />
              ) : null}

              {!isTerminal ? (
                <>
                  <CustomButton
                    title="Complete Request"
                    variant="primary"
                    loading={busy}
                    onPress={openCompleteModal}
                    fullWidth
                    style={styles.btnGap}
                  />
                  <CustomButton
                    title="Cancel Request"
                    variant="danger"
                    disabled={busy}
                    onPress={() => setConfirmCancelVisible(true)}
                    fullWidth
                  />
                </>
              ) : null}
            </View>
          </>
        ) : null}

        {/* Actual Maintenance Expenses */}
        <SectionHeader
          title="Maintenance Expenses"
          subtitle={`${expensesList.length} recorded • ${formatINR(
            display.actualCost || 0
          )}`}
          actionLabel={!isPrototypePreview && display.id ? '+ Record' : undefined}
          onActionPress={() => {
            setExpDesc(display.title ? `Repair expense: ${display.title}` : '');
            setExpVendor(display.assignedPerson || '');
            setExpDate(formatLocalDateISO(new Date()));
            setActionError('');
            setExpenseModalVisible(true);
          }}
        />
        {expensesList.length > 0 ? (
          <View style={styles.card}>
            {expensesList.map((exp, idx) => (
              <View
                key={exp.id}
                style={[
                  styles.expenseRow,
                  idx < expensesList.length - 1 ? styles.dividerBottom : null,
                ]}
              >
                <View style={styles.expCopy}>
                  <Text style={styles.expTitle}>{exp.description}</Text>
                  <Text style={styles.expMeta}>
                    {formatShortDate(exp.paymentDate)} • {exp.paymentMethod}
                    {exp.vendorName ? ` • ${exp.vendorName}` : ''}
                  </Text>
                </View>
                <Text style={styles.expAmount}>{formatINR(exp.amount)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.emptyNote}>
              No actual maintenance expenses recorded yet. Estimated costs are never counted as actual spend.
            </Text>
          </View>
        )}

        {/* Photos Section */}
        <SectionHeader
          title="Maintenance Photos"
          subtitle={`${attachmentsList.length} attached`}
        />
        <View style={styles.card}>
          {photoPermError ? (
            <View style={styles.warnBanner}>
              <Text style={styles.warnText}>{photoPermError}</Text>
              <CustomButton
                title="Settings"
                variant="outlined"
                size="sm"
                onPress={openPhotoPermissionsSettings}
              />
            </View>
          ) : null}

          {!isPrototypePreview && display.id ? (
            <>
              <FilterChipRow
                label="Photo Type"
                options={MAINTENANCE_PHOTO_TYPES.map((t) => ({
                  label: PHOTO_TYPE_LABELS[t],
                  value: t,
                }))}
                selectedValue={selectedPhotoType}
                onSelect={setSelectedPhotoType}
              />

              <View style={styles.photoBtnRow}>
                <CustomButton
                  title="Pick Photo"
                  variant="outlined"
                  size="sm"
                  leftIcon={
                    <Ionicons name="images-outline" size={16} color={COLORS.primaryNavy} />
                  }
                  onPress={() => handleAddPhoto('library')}
                  style={styles.halfBtn}
                />
                <CustomButton
                  title="Take Photo"
                  variant="outlined"
                  size="sm"
                  leftIcon={
                    <Ionicons name="camera-outline" size={16} color={COLORS.primaryNavy} />
                  }
                  onPress={() => handleAddPhoto('camera')}
                  style={styles.halfBtn}
                />
              </View>
            </>
          ) : null}

          {attachmentsList.length > 0 ? (
            <View style={styles.galleryGrid}>
              {attachmentsList.map((att) => (
                <View key={att.id} style={styles.galleryCard}>
                  <TouchableOpacity
                    style={styles.galleryThumbWrap}
                    onPress={() => att.fileExists && setPreviewPhoto(att)}
                    activeOpacity={0.85}
                  >
                    {att.fileExists ? (
                      <Image
                        source={{ uri: att.fileUri }}
                        style={styles.galleryThumb}
                      />
                    ) : (
                      <View style={styles.missingThumb}>
                        <Ionicons
                          name="image-outline"
                          size={22}
                          color={COLORS.mutedText}
                        />
                        <Text style={styles.missingText}>Missing file</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                  <View style={styles.galleryFooter}>
                    <StatusBadge
                      status="Pending"
                      label={PHOTO_TYPE_LABELS[att.photoType] || att.photoType}
                      size="sm"
                    />
                    <TouchableOpacity
                      onPress={() => setPhotoToDelete(att)}
                      accessibilityRole="button"
                      accessibilityLabel="Remove photo attachment"
                    >
                      <Ionicons name="trash-outline" size={16} color={COLORS.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.emptyNote}>
              Attach Before Repair, After Repair, or Reference photos locally on this device.
            </Text>
          )}
        </View>
      </ScrollView>

      {/* Complete Modal */}
      <Modal
        visible={completeModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => !busy && setCompleteModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Complete Maintenance Request</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <CustomInput
                label="Completion Date"
                required
                value={completionDate}
                onChangeText={setCompletionDate}
                placeholder="YYYY-MM-DD"
              />
              <CustomInput
                label="Final Repair Cost (INR)"
                value={finalCost}
                onChangeText={setFinalCost}
                placeholder="e.g., 1500"
                keyboardType="numeric"
              />
              <FilterChipRow
                label="Payment Method"
                options={PAYMENT_METHODS}
                selectedValue={paymentMethod}
                onSelect={setPaymentMethod}
              />
              <CustomInput
                label="Vendor / Technician Name"
                value={vendorName}
                onChangeText={setVendorName}
                placeholder="Optional vendor or technician"
              />
              <CustomInput
                label="Completion Notes"
                value={completionNotes}
                onChangeText={setCompletionNotes}
                placeholder="Summary of repair completed"
                multiline
                numberOfLines={3}
              />
            </ScrollView>
            <View style={styles.photoBtnRow}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                disabled={busy}
                onPress={() => setCompleteModalVisible(false)}
                style={styles.halfBtn}
              />
              <CustomButton
                title="Confirm Complete"
                variant="primary"
                loading={busy}
                onPress={handleCompleteSubmit}
                style={styles.halfBtn}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Record Expense Modal */}
      <Modal
        visible={expenseModalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => !busy && setExpenseModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Record Actual Expense</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <CustomInput
                label="Actual Amount (INR)"
                required
                value={expAmount}
                onChangeText={setExpAmount}
                placeholder="e.g., 1250"
                keyboardType="numeric"
              />
              <CustomInput
                label="Expense Description"
                required
                value={expDesc}
                onChangeText={setExpDesc}
                placeholder="Parts, labour, or repair bill"
              />
              <CustomInput
                label="Payment Date"
                required
                value={expDate}
                onChangeText={setExpDate}
                placeholder="YYYY-MM-DD"
              />
              <FilterChipRow
                label="Payment Method"
                options={PAYMENT_METHODS}
                selectedValue={expMethod}
                onSelect={setExpMethod}
              />
              <CustomInput
                label="Vendor / Technician"
                value={expVendor}
                onChangeText={setExpVendor}
                placeholder="Optional payee name"
              />
              <CustomInput
                label="Notes"
                value={expNotes}
                onChangeText={setExpNotes}
                placeholder="Bill reference or remarks"
              />
            </ScrollView>
            <View style={styles.photoBtnRow}>
              <CustomButton
                title="Cancel"
                variant="outlined"
                disabled={busy}
                onPress={() => setExpenseModalVisible(false)}
                style={styles.halfBtn}
              />
              <CustomButton
                title="Save Expense"
                variant="primary"
                loading={busy}
                onPress={handleRecordExpense}
                style={styles.halfBtn}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Technician Picker Modal */}
      <Modal
        visible={techPickerVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setTechPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Technician</Text>
              <TouchableOpacity
                onPress={() => {
                  setTechPickerVisible(false);
                  navigation?.navigate(STACK_ROUTES.SERVICE_PROVIDERS);
                }}
              >
                <Text style={styles.manageLink}>Manage</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={styles.providerRow}
                onPress={() => handleAssignTechnician(null)}
              >
                <Text style={styles.providerName}>Unassign Technician</Text>
              </TouchableOpacity>
              {providers.map((sp) => (
                <TouchableOpacity
                  key={sp.id}
                  style={styles.providerRow}
                  onPress={() => handleAssignTechnician(sp)}
                >
                  <Text style={styles.providerName}>{sp.name}</Text>
                  <Text style={styles.providerSub}>
                    {sp.serviceCategory} • {sp.phone}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <CustomButton
              title="Close"
              variant="outlined"
              onPress={() => setTechPickerVisible(false)}
              fullWidth
            />
          </View>
        </View>
      </Modal>

      {/* Photo Preview Modal */}
      <Modal
        visible={Boolean(previewPhoto)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPreviewPhoto(null)}
      >
        <View style={styles.previewBackdrop}>
          <View style={styles.previewCard}>
            <Image
              source={{ uri: previewPhoto?.fileUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
            <Text style={styles.previewCaption}>
              {PHOTO_TYPE_LABELS[previewPhoto?.photoType] || 'Photo'} •{' '}
              {previewPhoto?.fileName || ''}
            </Text>
            <CustomButton
              title="Close Preview"
              variant="primary"
              onPress={() => setPreviewPhoto(null)}
              fullWidth
            />
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
        visible={confirmCancelVisible}
        title="Cancel Maintenance Request?"
        description="This marks the request as Cancelled while preserving the full repair record and any recorded expenses."
        cancelText="Keep Active"
        confirmText="Cancel Request"
        confirmVariant="danger"
        loading={busy}
        onCancel={() => setConfirmCancelVisible(false)}
        onConfirm={handleConfirmCancel}
      />

      <ConfirmationDialog
        visible={Boolean(photoToDelete)}
        title="Remove Photo Attachment?"
        description="This deletes the attached photograph from this maintenance request."
        cancelText="Keep Photo"
        confirmText="Remove"
        confirmVariant="danger"
        loading={busy}
        onCancel={() => setPhotoToDelete(null)}
        onConfirm={handleConfirmDeletePhoto}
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
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  headerEditBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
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
  dismissText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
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
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    flex: 1,
  },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  warnText: {
    ...TYPOGRAPHY.caption,
    color: '#92400E',
    flex: 1,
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
  heroBadges: {
    flexDirection: 'row',
    gap: SPACING.XS,
  },
  heroCategory: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
  },
  heroTitle: {
    ...TYPOGRAPHY.mainHeading,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.white,
    marginVertical: SPACING.XS,
  },
  heroSubtitle: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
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
  dividerBottom: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  label: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  value: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryText,
    flexShrink: 1,
    textAlign: 'right',
  },
  descWrap: {
    paddingTop: SPACING.SM,
  },
  descText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    marginTop: 4,
  },
  btnGap: {
    marginBottom: SPACING.MD,
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.MD,
    gap: SPACING.MD,
  },
  expCopy: {
    flex: 1,
  },
  expTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  expMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  expAmount: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.error,
  },
  emptyNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  halfBtn: {
    flex: 1,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.MD,
    marginTop: SPACING.SM,
  },
  galleryCard: {
    width: '47%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.XS,
    backgroundColor: COLORS.surfaceAlt,
  },
  galleryThumbWrap: {
    width: '100%',
    height: 110,
    borderRadius: RADIUS.small,
    overflow: 'hidden',
    marginBottom: SPACING.XS,
  },
  galleryThumb: {
    width: '100%',
    height: '100%',
  },
  missingThumb: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  missingText: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.mutedText,
    marginTop: 4,
  },
  galleryFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.container,
    borderTopRightRadius: RADIUS.container,
    maxHeight: '85%',
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
    marginBottom: SPACING.MD,
  },
  manageLink: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmerald,
    fontWeight: '700',
  },
  providerRow: {
    paddingVertical: SPACING.MD,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  providerName: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  providerSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  previewCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    padding: SPACING.LG,
  },
  previewImage: {
    width: '100%',
    height: 300,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
  },
  previewCaption: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    textAlign: 'center',
    marginVertical: SPACING.MD,
  },
});
