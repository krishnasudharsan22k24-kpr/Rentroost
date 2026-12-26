import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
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
  Header,
  LoadingIndicator,
  SectionHeader,
  StatusBadge,
} from '../components';
import {
  addPropertyDocument,
  deleteProperty,
  deletePropertyDocument,
  getFinancialSummary,
  getPropertyDetailedWorkspace,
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
import {
  PROPERTY_DOCS_DIR,
  pickAndPersistPropertyDocument,
  viewPropertyDocumentFile,
} from '../utils/propertyDocumentStorage';
import { PROPERTY_DOCUMENT_TYPES } from '../utils/validators';

const DETAIL_TABS = [
  'All',
  'Overview',
  'Flats',
  'Tenants',
  'Agreements',
  'Payments',
  'Maintenance',
  'Expenses',
  'Documents',
  'Analytics',
  'History',
];

function formatFileSize(bytes = 0) {
  const num = Number(bytes) || 0;
  if (num <= 0) return 'Local file';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Complete SQLite-backed Property Details & Multi-Section Workspace screen.
 * Hosts Overview, Building/Flats, Tenants, Agreements, Payments, Maintenance,
 * Property Expenses, Document Vault, Financial Analytics, Activity Timeline, and Actions.
 */
export default function PropertyDetailsScreen({ navigation, route, property: propItem }) {
  const incomingProperty = propItem || route?.params?.property || null;
  const propertyId = route?.params?.propertyId || incomingProperty?.id || '';

  const [activeTab, setActiveTab] = useState('All');
  const [analyticsPeriod, setAnalyticsPeriod] = useState('THIS_MONTH');
  const [workspace, setWorkspace] = useState(
    incomingProperty ? { property: incomingProperty } : null
  );
  const [analyticsData, setAnalyticsData] = useState(null);

  const [loading, setLoading] = useState(Boolean(propertyId));
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  // Document Vault Add Flow
  const [showDocComposer, setShowDocComposer] = useState(false);
  const [docType, setDocType] = useState(PROPERTY_DOCUMENT_TYPES[0]);
  const [docTitle, setDocTitle] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docActionBusy, setDocActionBusy] = useState(false);
  const [docError, setDocError] = useState('');
  const [docPendingDelete, setDocPendingDelete] = useState(null);

  const hasLoadedRef = useRef(false);

  const loadPropertyDetails = useCallback(
    async ({ isRefresh = false, periodOverride } = {}) => {
      if (!propertyId) {
        setLoading(false);
        if (!incomingProperty) {
          setLoadError('No property selected.');
        }
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setLoadError('');

      try {
        const chosenPeriod = periodOverride || analyticsPeriod;
        const data = await getPropertyDetailedWorkspace(propertyId, {
          period: chosenPeriod,
        });

        if (!data || !data.property) {
          setWorkspace(null);
          setAnalyticsData(null);
          setLoadError('Property record was not found in SQLite storage.');
          return;
        }

        hasLoadedRef.current = true;
        setWorkspace(data);
        setAnalyticsData(data.analytics || null);
      } catch (error) {
        setLoadError(
          error?.message || 'Unable to load property details from database.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [propertyId, incomingProperty, analyticsPeriod]
  );

  const switchAnalyticsPeriod = async (nextPeriod) => {
    setAnalyticsPeriod(nextPeriod);
    if (!propertyId) return;
    try {
      const nextAnalytics = await getFinancialSummary({
        propertyId,
        period: nextPeriod,
      });
      setAnalyticsData(nextAnalytics);
    } catch {
      // Refresh full workspace cleanly on focus or manual reload if needed
    }
  };

  const incomingSuccess = route?.params?.successMessage;
  useEffect(() => {
    if (incomingSuccess) {
      setFeedbackMessage(incomingSuccess);
      navigation?.setParams?.({ successMessage: undefined });
    }
  }, [incomingSuccess, navigation]);

  useEffect(() => {
    loadPropertyDetails();
  }, [propertyId]);

  useEffect(() => {
    if (!navigation || typeof navigation.addListener !== 'function') {
      return undefined;
    }
    const unsubscribe = navigation.addListener('focus', () => {
      loadPropertyDetails();
    });
    return unsubscribe;
  }, [navigation, loadPropertyDetails]);

  const handleBack = () => {
    if (deleting) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleConfirmDelete = async () => {
    const property = workspace?.property;
    if (!property?.id || deleting) return;
    setDeleting(true);
    setDeleteError('');

    try {
      await deleteProperty(property.id);
      setDeleteDialogVisible(false);

      const successMessage = `Property "${property.name}" deleted successfully.`;
      if (navigation && typeof navigation.navigate === 'function') {
        navigation.navigate(STACK_ROUTES.MAIN_TABS, {
          screen: TAB_ROUTES.PROPERTIES,
          params: { successMessage },
        });
      } else {
        navigation?.goBack?.();
      }
    } catch (error) {
      setDeleteDialogVisible(false);
      setDeleteError(
        error?.message || 'Unable to delete this property safely.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handlePickAndAttachDoc = async (source = 'document') => {
    const prop = workspace?.property;
    if (!prop?.id || docActionBusy) return;
    setDocError('');
    setDocActionBusy(true);
    try {
      const picked = await pickAndPersistPropertyDocument({
        source,
        directory: PROPERTY_DOCS_DIR,
        hint: `${prop.name}_${docType}`,
      });
      if (picked.canceled) {
        if (picked.error) setDocError(picked.error);
        return;
      }

      const resolvedTitle =
        String(docTitle || '').trim() ||
        picked.asset?.name?.replace(/\.[^.]+$/, '') ||
        `${docType} Document`;

      await addPropertyDocument({
        propertyId: prop.id,
        documentType: docType,
        title: resolvedTitle,
        fileUri: picked.asset.uri,
        fileName: picked.asset.name,
        mimeType: picked.asset.mimeType,
        fileSize: picked.asset.size,
        notes: docNotes,
      });

      setDocTitle('');
      setDocNotes('');
      setShowDocComposer(false);
      setFeedbackMessage(`"${resolvedTitle}" attached to property documents.`);
      await loadPropertyDetails({ isRefresh: true });
    } catch (error) {
      setDocError(error?.message || 'Unable to save property document.');
    } finally {
      setDocActionBusy(false);
    }
  };

  const handleOpenDocument = async (doc) => {
    setDocError('');
    try {
      await viewPropertyDocumentFile(doc.fileUri, {
        title: doc.title || 'Property Document',
        mimeType: doc.mimeType,
      });
    } catch (error) {
      setDocError(
        error?.message ||
          'Document file is missing from local storage. Database metadata stays preserved.'
      );
    }
  };

  const handleConfirmDeleteDocument = async () => {
    if (!docPendingDelete?.id || docActionBusy) return;
    setDocActionBusy(true);
    setDocError('');
    try {
      await deletePropertyDocument(docPendingDelete.id, { deleteLocalFile: true });
      const title = docPendingDelete.title;
      setDocPendingDelete(null);
      setFeedbackMessage(`Document "${title}" removed.`);
      await loadPropertyDetails({ isRefresh: true });
    } catch (error) {
      setDocPendingDelete(null);
      setDocError(error?.message || 'Unable to delete document.');
    } finally {
      setDocActionBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <Header
          title="Property Details"
          subtitle="Loading Property"
          showBack
          onBackPress={handleBack}
        />
        <LoadingIndicator fullScreen message="Loading property workspace..." />
      </View>
    );
  }

  const property = workspace?.property || null;
  if (loadError || !property) {
    return (
      <View style={styles.screen}>
        <Header
          title="Property Details"
          subtitle="Unavailable"
          showBack
          onBackPress={handleBack}
        />
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="business-outline"
            title="Property Not Found"
            description={loadError || 'This property could not be loaded.'}
            actionLabel="Back to Properties"
            onActionPress={handleBack}
          />
        </View>
      </View>
    );
  }

  const flatStats = workspace?.flatStats || null;
  const flatGroups = workspace?.flatGroups || [];
  const tenants = workspace?.tenants || [];
  const upcomingMoveIns = workspace?.upcomingMoveIns || [];
  const upcomingMoveOuts = workspace?.upcomingMoveOuts || [];
  const agreements = workspace?.agreements || [];
  const rentRecords = workspace?.rentRecords || [];
  const maintenanceSummary = workspace?.maintenanceSummary || null;
  const expenses = workspace?.expenses || [];
  const expenseSummary = workspace?.expenseSummary || { totalExpenses: 0 };
  const documents = workspace?.documents || [];
  const timeline = workspace?.activityTimeline || [];

  const totalFlats = Math.max(0, Number(property.totalFlats) || 0);
  const addedFlats =
    flatStats?.totalFlats ?? Math.max(0, Number(property.addedFlatsCount) || 0);
  const occupiedFlats =
    flatStats?.occupiedFlats ?? Math.max(0, Number(property.occupiedFlats) || 0);
  const reservedFlats =
    flatStats?.reservedFlats ?? Math.max(0, Number(property.reservedFlats) || 0);
  const vacantFlats =
    flatStats?.vacantFlats !== undefined
      ? Math.max(0, Number(flatStats.vacantFlats) || 0)
      : property.vacantFlats !== undefined
      ? Math.max(0, Number(property.vacantFlats) || 0)
      : Math.max(0, Math.max(totalFlats, addedFlats) - occupiedFlats - reservedFlats);
  const monthlyRentalValue =
    flatStats?.expectedMonthlyRent ?? Number(property.monthlyRentalValue || 0);
  const effectiveDenominator = Math.max(totalFlats, addedFlats);
  const occupancyPercent =
    effectiveDenominator > 0
      ? Math.round((occupiedFlats / effectiveDenominator) * 100)
      : 0;

  const fullAddress = [
    property.address,
    property.city,
    property.state,
    property.pinCode ? `PIN ${property.pinCode}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const showSection = (tabName) => activeTab === 'All' || activeTab === tabName;

  const currentAnalytics = analyticsData || {
    periodInfo: { label: 'Current Month' },
    expectedRent: monthlyRentalValue,
    rentCollected: 0,
    outstandingRent: 0,
    totalExpenses: expenseSummary.totalExpenses || 0,
    maintenanceExpenses: expenseSummary.totalExpenses || 0,
    netRentalIncome: -(expenseSummary.totalExpenses || 0),
    securityDeposits: { currentlyHeld: 0 },
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Property Details"
        subtitle={property.propertyType || 'Property Overview'}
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
            onRefresh={() => loadPropertyDetails({ isRefresh: true })}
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
              style={styles.noticeIcon}
            />
            <Text style={styles.successText}>{feedbackMessage}</Text>
            <TouchableOpacity
              onPress={() => setFeedbackMessage('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss update notice"
            >
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {deleteError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color={COLORS.error}
              style={styles.noticeIcon}
            />
            <Text style={styles.errorText}>{deleteError}</Text>
            <TouchableOpacity
              onPress={() => setDeleteError('')}
              accessibilityRole="button"
              accessibilityLabel="Dismiss delete restriction message"
            >
              <Text style={styles.errorDismiss}>Close</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Hero Summary + Photos */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            {property.imageUri ? (
              <Image
                source={{ uri: property.imageUri }}
                style={styles.heroPhoto}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.heroIconBox}>
                <Ionicons name="business-outline" size={24} color={COLORS.white} />
              </View>
            )}
            <StatusBadge
              status={
                effectiveDenominator === 0
                  ? 'Unavailable'
                  : vacantFlats === 0 && reservedFlats === 0
                  ? 'Occupied'
                  : 'Vacant'
              }
              size="sm"
            />
          </View>

          <Text style={styles.heroTitle}>{property.name}</Text>
          <Text style={styles.heroType}>
            {property.propertyType || 'Property'}
            {property.purchaseDate
              ? ` • Purchased ${formatShortDate(property.purchaseDate)}`
              : ''}
          </Text>

          <View style={styles.addressRow}>
            <Ionicons
              name="location-outline"
              size={15}
              color={COLORS.secondaryEmeraldSoft}
              style={styles.addressIcon}
            />
            <Text style={styles.addressText}>
              {fullAddress || property.address}
            </Text>
          </View>

          {(property.galleryUris || []).length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.galleryStrip}
            >
              {property.galleryUris.map((uri) => (
                <Image
                  key={uri}
                  source={{ uri }}
                  style={styles.galleryThumb}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* Property Section Navigation Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {DETAIL_TABS.map((tab) => {
            const selected = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.tabPill, selected ? styles.tabPillSelected : null]}
                onPress={() => setActiveTab(tab)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    selected ? styles.tabPillTextSelected : null,
                  ]}
                >
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 1. OVERVIEW */}
        {showSection('Overview') ? (
          <>
            <SectionHeader
              title="Building & Flats Overview"
              subtitle={`${addedFlats} of ${totalFlats} configured flats added • ${occupancyPercent}% occupied`}
            />
            <View style={styles.card}>
              <View style={styles.statsRow}>
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>Floors</Text>
                  <Text style={styles.statValue}>{Number(property.floors) || 0}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>Total</Text>
                  <Text style={styles.statValue}>{totalFlats}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>Occupied</Text>
                  <Text style={[styles.statValue, styles.occupiedValue]}>
                    {occupiedFlats}
                  </Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>Vacant</Text>
                  <Text style={[styles.statValue, styles.vacantValue]}>
                    {vacantFlats}
                  </Text>
                </View>
              </View>

              {reservedFlats > 0 ? (
                <Text style={styles.reservedLine}>
                  Reserved units: {reservedFlats}
                </Text>
              ) : null}

              <View style={styles.addressMetaGrid}>
                <View style={styles.metaColumn}>
                  <Text style={styles.metaLabel}>City / State</Text>
                  <Text style={styles.metaValue}>
                    {[property.city, property.state].filter(Boolean).join(', ') || '—'}
                  </Text>
                </View>
                <View style={styles.metaColumn}>
                  <Text style={styles.metaLabel}>PIN Code</Text>
                  <Text style={styles.metaValue}>{property.pinCode || '—'}</Text>
                </View>
              </View>

              <View style={styles.rentalBox}>
                <View style={styles.rentalTextWrap}>
                  <Text style={styles.rentalLabel}>Monthly Rental Overview</Text>
                  <Text style={styles.rentalSubtext}>
                    Combined expected rent across {addedFlats} registered{' '}
                    {addedFlats === 1 ? 'flat' : 'flats'}
                  </Text>
                </View>
                <Text style={styles.rentalAmount}>
                  {formatINR(monthlyRentalValue)}
                </Text>
              </View>

              {(property.amenitiesList || []).length > 0 ? (
                <View style={styles.amenitiesBlock}>
                  <Text style={styles.descriptionLabel}>Amenities</Text>
                  <View style={styles.amenitiesWrap}>
                    {property.amenitiesList.map((am) => (
                      <View key={am} style={styles.amenityChip}>
                        <Text style={styles.amenityChipText}>{am}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {property.description ? (
                <View style={styles.descriptionBlock}>
                  <Text style={styles.descriptionLabel}>Description</Text>
                  <Text style={styles.descriptionText}>{property.description}</Text>
                </View>
              ) : null}

              {property.notes ? (
                <View style={styles.descriptionBlock}>
                  <Text style={styles.descriptionLabel}>Additional Notes</Text>
                  <Text style={styles.descriptionText}>{property.notes}</Text>
                </View>
              ) : null}
            </View>
          </>
        ) : null}

        {/* 2. FLATS BY FLOOR / BLOCK */}
        {showSection('Flats') ? (
          <>
            <SectionHeader
              title="Flats by Floor & Block"
              subtitle={`${addedFlats} unit(s) configured`}
              actionLabel="Manage Flats"
              onActionPress={() =>
                navigation?.navigate(STACK_ROUTES.FLAT_MANAGEMENT, {
                  propertyId: property.id,
                  property,
                })
              }
            />
            <View style={styles.card}>
              {flatGroups.length > 0 ? (
                flatGroups.map((group) => (
                  <View key={group.key} style={styles.groupBlock}>
                    <Text style={styles.groupTitle}>{group.title}</Text>
                    {group.flats.map((fl) => (
                      <TouchableOpacity
                        key={fl.id}
                        style={styles.flatMiniRow}
                        onPress={() =>
                          navigation?.navigate(STACK_ROUTES.EDIT_FLAT, {
                            flatId: fl.id,
                            flat: fl,
                            property,
                          })
                        }
                        activeOpacity={0.8}
                      >
                        <View style={styles.rentalTextWrap}>
                          <Text style={styles.listItemTitle}>
                            Flat {fl.flatNumber}
                            {fl.flatType ? ` (${fl.flatType})` : ''}
                          </Text>
                          <Text style={styles.listItemMeta}>
                            {fl.tenantName || fl.furnishingStatus || 'Unassigned'} •{' '}
                            {formatINR(fl.monthlyRent)}/mo
                          </Text>
                        </View>
                        <StatusBadge status={fl.status} size="sm" />
                      </TouchableOpacity>
                    ))}
                  </View>
                ))
              ) : (
                <Text style={styles.emptyInlineText}>
                  No individual flats registered yet. Use Manage Flats to add units.
                </Text>
              )}
              <CustomButton
                title="Add Flat"
                variant="outlined"
                size="sm"
                leftIcon={
                  <Ionicons name="add-outline" size={16} color={COLORS.primaryNavy} />
                }
                onPress={() =>
                  navigation?.navigate(STACK_ROUTES.ADD_FLAT, {
                    propertyId: property.id,
                    property,
                  })
                }
                style={styles.topButtonGap}
              />
            </View>
          </>
        ) : null}

        {/* 3. TENANTS & UPCOMING OCCUPANCY CHANGES */}
        {showSection('Tenants') ? (
          <>
            <SectionHeader
              title="Tenants & Occupancy Queue"
              subtitle={`${tenants.length} active/upcoming`}
            />
            <View style={styles.card}>
              {(upcomingMoveIns.length > 0 || upcomingMoveOuts.length > 0) ? (
                <View style={styles.alertSubBox}>
                  {upcomingMoveIns.map((mi) => (
                    <Text key={`mi-${mi.tenantId}`} style={styles.moveInBannerText}>
                      Upcoming Move-In: {mi.fullName} (Flat {mi.flatNumber}) on{' '}
                      {formatShortDate(mi.joiningDate)}
                    </Text>
                  ))}
                  {upcomingMoveOuts.map((mo) => (
                    <Text key={`mo-${mo.tenantId}`} style={styles.moveOutBannerText}>
                      Upcoming Move-Out: {mo.fullName} (Flat {mo.flatNumber}) on{' '}
                      {formatShortDate(mo.expectedMoveOutDate)}
                    </Text>
                  ))}
                </View>
              ) : null}

              {tenants.length > 0 ? (
                tenants.map((t) => (
                  <TouchableOpacity
                    key={t.assignmentId || t.tenantId}
                    style={styles.flatMiniRow}
                    onPress={() =>
                      navigation?.navigate(STACK_ROUTES.TENANT_DETAILS, {
                        tenantId: t.tenantId,
                      })
                    }
                    activeOpacity={0.8}
                  >
                    <View style={styles.rentalTextWrap}>
                      <Text style={styles.listItemTitle}>{t.fullName}</Text>
                      <Text style={styles.listItemMeta}>
                        Flat {t.flatNumber} • {formatINR(t.monthlyRent)}/mo
                      </Text>
                    </View>
                    <StatusBadge
                      status={t.tenantStatus || 'active'}
                      size="sm"
                    />
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.emptyInlineText}>
                  No tenants currently assigned to this property.
                </Text>
              )}
            </View>
          </>
        ) : null}

        {/* 4. RENTAL AGREEMENTS */}
        {showSection('Agreements') ? (
          <>
            <SectionHeader
              title="Rental Agreements"
              subtitle={`${agreements.length} record(s)`}
              actionLabel="Add Lease"
              onActionPress={() =>
                navigation?.navigate(STACK_ROUTES.ADD_AGREEMENT, {
                  propertyId: property.id,
                })
              }
            />
            <View style={styles.card}>
              {agreements.length > 0 ? (
                agreements.slice(0, 5).map((ag) => (
                  <TouchableOpacity
                    key={ag.id}
                    style={styles.flatMiniRow}
                    onPress={() =>
                      navigation?.navigate(STACK_ROUTES.AGREEMENT_DETAILS, {
                        agreementId: ag.id,
                        agreement: ag,
                      })
                    }
                    activeOpacity={0.8}
                  >
                    <View style={styles.rentalTextWrap}>
                      <Text style={styles.listItemTitle}>
                        {ag.agreementNumber} • {ag.tenantName}
                      </Text>
                      <Text style={styles.listItemMeta}>
                        Flat {ag.flatNumber} • {formatShortDate(ag.startDate)} –{' '}
                        {formatShortDate(ag.endDate)}
                      </Text>
                    </View>
                    <StatusBadge status={ag.status} size="sm" />
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.emptyInlineText}>
                  No rental agreements created for this property yet.
                </Text>
              )}
            </View>
          </>
        ) : null}

        {/* 5. RENT & PAYMENTS */}
        {showSection('Payments') ? (
          <>
            <SectionHeader
              title="Rent & Payments"
              subtitle={`${rentRecords.length} recent billing record(s)`}
              actionLabel="Ledger"
              onActionPress={() => navigation?.navigate(STACK_ROUTES.PAYMENT_HISTORY)}
            />
            <View style={styles.card}>
              {rentRecords.length > 0 ? (
                rentRecords.slice(0, 5).map((rr) => (
                  <TouchableOpacity
                    key={rr.id}
                    style={styles.flatMiniRow}
                    onPress={() =>
                      navigation?.navigate(STACK_ROUTES.PAYMENT_DETAILS, {
                        rentRecordId: rr.id,
                      })
                    }
                    activeOpacity={0.8}
                  >
                    <View style={styles.rentalTextWrap}>
                      <Text style={styles.listItemTitle}>
                        {rr.tenantName} • Flat {rr.flatNumber}
                      </Text>
                      <Text style={styles.listItemMeta}>
                        {rr.billingMonth} • Paid {formatINR(rr.paidAmount)} /{' '}
                        {formatINR(rr.rentDue)}
                      </Text>
                    </View>
                    <StatusBadge status={rr.status} size="sm" />
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.emptyInlineText}>
                  No monthly rent records generated for this property yet.
                </Text>
              )}
            </View>
          </>
        ) : null}

        {/* 6. MAINTENANCE */}
        {showSection('Maintenance') ? (
          <>
            <SectionHeader
              title="Maintenance & Repairs"
              subtitle={`${maintenanceSummary?.totalRequests || 0} logged`}
              actionLabel="Full History"
              onActionPress={() =>
                navigation?.navigate(STACK_ROUTES.MAINTENANCE_HISTORY, {
                  propertyId: property.id,
                })
              }
            />
            <View style={styles.card}>
              <View style={styles.statsRow}>
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>Total</Text>
                  <Text style={styles.statValue}>
                    {maintenanceSummary?.totalRequests || 0}
                  </Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>Pending</Text>
                  <Text style={[styles.statValue, styles.vacantValue]}>
                    {maintenanceSummary?.pendingCount || 0}
                  </Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>Done</Text>
                  <Text style={[styles.statValue, styles.occupiedValue]}>
                    {maintenanceSummary?.completedCount || 0}
                  </Text>
                </View>
              </View>

              <View style={styles.maintExpenseRow}>
                <Text style={styles.metaLabel}>Actual Maintenance Expenses</Text>
                <Text style={styles.maintExpenseAmount}>
                  {formatINR(maintenanceSummary?.totalActualExpenses || 0)}
                </Text>
              </View>

              {(maintenanceSummary?.requests || []).slice(0, 3).map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.maintItemRow}
                  onPress={() =>
                    navigation?.navigate(STACK_ROUTES.MAINTENANCE_DETAILS, {
                      maintenanceId: item.id,
                      maintenance: item,
                    })
                  }
                  activeOpacity={0.8}
                >
                  <View style={styles.rentalTextWrap}>
                    <Text style={styles.maintItemTitle}>{item.title}</Text>
                    <Text style={styles.maintItemMeta}>
                      {item.flatNumber ? `Flat ${item.flatNumber} • ` : ''}
                      {item.category} • {formatShortDate(item.requestDate)}
                    </Text>
                  </View>
                  <StatusBadge
                    status={item.status || 'PENDING'}
                    label={item.statusLabel}
                    size="sm"
                  />
                </TouchableOpacity>
              ))}

              <CustomButton
                title="Log Maintenance Request"
                variant="outlined"
                size="sm"
                leftIcon={
                  <Ionicons name="construct-outline" size={16} color={COLORS.primaryNavy} />
                }
                onPress={() =>
                  navigation?.navigate(STACK_ROUTES.ADD_MAINTENANCE, {
                    propertyId: property.id,
                  })
                }
                style={styles.maintBtnGap}
              />
            </View>
          </>
        ) : null}

        {/* 7. EXPENSES */}
        {showSection('Expenses') ? (
          <>
            <SectionHeader
              title="Property Expenses"
              subtitle={`Combined outflow: ${formatINR(expenseSummary.totalExpenses || 0)}`}
              actionLabel="All Expenses"
              onActionPress={() =>
                navigation?.navigate(STACK_ROUTES.EXPENSES, {
                  propertyId: property.id,
                })
              }
            />
            <View style={styles.card}>
              {expenses.length > 0 ? (
                expenses.slice(0, 5).map((exp) => (
                  <TouchableOpacity
                    key={`${exp.sourceType}-${exp.id}`}
                    style={styles.flatMiniRow}
                    onPress={() =>
                      exp.isMaintenanceLinked
                        ? navigation?.navigate(STACK_ROUTES.MAINTENANCE_DETAILS, {
                            maintenanceId: exp.maintenanceRequestId || exp.maintenanceId,
                          })
                        : navigation?.navigate(STACK_ROUTES.EXPENSE_DETAILS, {
                            expenseId: exp.id,
                            expense: exp,
                          })
                    }
                    activeOpacity={0.8}
                  >
                    <View style={styles.rentalTextWrap}>
                      <Text style={styles.listItemTitle}>{exp.title}</Text>
                      <Text style={styles.listItemMeta}>
                        {exp.category}
                        {exp.flatNumber ? ` • Flat ${exp.flatNumber}` : ''}
                        {` • ${formatShortDate(exp.expenseDate)}`}
                      </Text>
                    </View>
                    <Text style={styles.expenseAmtText}>
                      {formatINR(exp.amount)}
                    </Text>
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.emptyInlineText}>
                  No property expenses recorded yet for {property.name}.
                </Text>
              )}

              <CustomButton
                title="Add Property Expense"
                variant="outlined"
                size="sm"
                leftIcon={
                  <Ionicons name="receipt-outline" size={16} color={COLORS.primaryNavy} />
                }
                onPress={() =>
                  navigation?.navigate(STACK_ROUTES.ADD_EXPENSE, {
                    propertyId: property.id,
                  })
                }
                style={styles.topButtonGap}
              />
            </View>
          </>
        ) : null}

        {/* 8. PROPERTY DOCUMENT VAULT */}
        {showSection('Documents') ? (
          <>
            <SectionHeader
              title="Property Documents"
              subtitle={`${documents.length} file(s) stored privately`}
              actionLabel={showDocComposer ? 'Close Form' : 'Attach Document'}
              onActionPress={() => setShowDocComposer((prev) => !prev)}
            />
            <View style={styles.card}>
              <View style={styles.backupNoticeBox}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={16}
                  color={COLORS.primaryNavy}
                  style={styles.noticeIcon}
                />
                <Text style={styles.backupNoticeText}>
                  Documents stay private on this device and are never uploaded externally. Database JSON backups export file metadata only, not embedded PDF or photo files.
                </Text>
              </View>

              {docError ? <Text style={styles.inlineError}>{docError}</Text> : null}

              {showDocComposer ? (
                <View style={styles.docComposerBox}>
                  <Text style={styles.descriptionLabel}>Document Category</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.docTypeChips}
                  >
                    {PROPERTY_DOCUMENT_TYPES.map((typeItem) => {
                      const active = docType === typeItem;
                      return (
                        <TouchableOpacity
                          key={typeItem}
                          style={[styles.miniChip, active ? styles.miniChipActive : null]}
                          onPress={() => setDocType(typeItem)}
                        >
                          <Text
                            style={[
                              styles.miniChipText,
                              active ? styles.miniChipTextActive : null,
                            ]}
                          >
                            {typeItem}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <CustomInput
                    label="Document Title"
                    value={docTitle}
                    onChangeText={setDocTitle}
                    placeholder="e.g., 2026 Property Tax Receipt"
                  />

                  <CustomInput
                    label="Notes (Optional)"
                    value={docNotes}
                    onChangeText={setDocNotes}
                    placeholder="Receipt number or policy reference"
                  />

                  <View style={styles.docActionBtns}>
                    <CustomButton
                      title={docActionBusy ? 'Saving...' : 'Pick File / PDF'}
                      variant="primary"
                      size="sm"
                      onPress={() => handlePickAndAttachDoc('document')}
                      disabled={docActionBusy}
                      style={styles.halfBtn}
                    />
                    <CustomButton
                      title="Pick Photo"
                      variant="outlined"
                      size="sm"
                      onPress={() => handlePickAndAttachDoc('gallery')}
                      disabled={docActionBusy}
                      style={styles.halfBtn}
                    />
                  </View>
                </View>
              ) : null}

              {documents.length > 0 ? (
                documents.map((doc) => (
                  <View key={doc.id} style={styles.docItemRow}>
                    <View style={styles.rentalTextWrap}>
                      <Text style={styles.listItemTitle}>{doc.title}</Text>
                      <Text style={styles.listItemMeta}>
                        {doc.documentType} • {formatFileSize(doc.fileSize)}
                        {!doc.existsOnDisk ? ' • Missing File on Device' : ''}
                      </Text>
                    </View>
                    <View style={styles.docButtonsInline}>
                      <TouchableOpacity
                        style={styles.docIconBtn}
                        onPress={() => handleOpenDocument(doc)}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${doc.title}`}
                      >
                        <Ionicons name="open-outline" size={18} color={COLORS.primaryNavy} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.docDeleteBtn}
                        onPress={() => setDocPendingDelete(doc)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${doc.title}`}
                      >
                        <Ionicons name="trash-outline" size={18} color={COLORS.error} />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyInlineText}>
                  No ownership deeds, property tax receipts, or insurance PDFs attached yet.
                </Text>
              )}
            </View>
          </>
        ) : null}

        {/* 9. FINANCIAL ANALYTICS */}
        {showSection('Analytics') ? (
          <>
            <SectionHeader
              title="Property Financial Analytics"
              subtitle={currentAnalytics.periodInfo?.label || 'Period Summary'}
            />
            <View style={styles.card}>
              <View style={styles.analyticsPeriodRow}>
                {[
                  { key: 'THIS_MONTH', label: 'Monthly View' },
                  { key: 'THIS_YEAR', label: 'Yearly View' },
                ].map((opt) => {
                  const active = analyticsPeriod === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[
                        styles.periodPillBtn,
                        active ? styles.periodPillBtnActive : null,
                      ]}
                      onPress={() => switchAnalyticsPeriod(opt.key)}
                    >
                      <Text
                        style={[
                          styles.periodPillBtnText,
                          active ? styles.periodPillBtnTextActive : null,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.analyticsGrid}>
                <View style={styles.analyticsBox}>
                  <Text style={styles.statLabel}>Expected Rent</Text>
                  <Text style={styles.analyticsVal}>
                    {formatINR(currentAnalytics.expectedRent || 0)}
                  </Text>
                </View>
                <View style={styles.analyticsBox}>
                  <Text style={styles.statLabel}>Collected Rent</Text>
                  <Text style={[styles.analyticsVal, styles.occupiedValue]}>
                    {formatINR(currentAnalytics.rentCollected || 0)}
                  </Text>
                </View>
                <View style={styles.analyticsBox}>
                  <Text style={styles.statLabel}>Outstanding</Text>
                  <Text style={[styles.analyticsVal, styles.vacantValue]}>
                    {formatINR(currentAnalytics.outstandingRent || 0)}
                  </Text>
                </View>
                <View style={styles.analyticsBox}>
                  <Text style={styles.statLabel}>Expenses</Text>
                  <Text style={[styles.analyticsVal, { color: COLORS.error }]}>
                    {formatINR(
                      currentAnalytics.totalExpenses ??
                        currentAnalytics.maintenanceExpenses ??
                        0
                    )}
                  </Text>
                </View>
              </View>

              <View style={styles.netIncomeBar}>
                <View style={styles.rentalTextWrap}>
                  <Text style={styles.rentalLabel}>Net Rental Income</Text>
                  <Text style={styles.rentalSubtext}>
                    Actual Collected Rent − Actual Property & Maint. Expenses
                  </Text>
                </View>
                <Text style={styles.netIncomeAmount}>
                  {formatINR(currentAnalytics.netRentalIncome || 0)}
                </Text>
              </View>

              <Text style={styles.depositLiabilityNote}>
                Security Deposits Held (Separate Liability):{' '}
                {formatINR(currentAnalytics.securityDeposits?.currentlyHeld || 0)} — not
                counted as rental income.
              </Text>
            </View>
          </>
        ) : null}

        {/* 10. ACTIVITY TIMELINE */}
        {showSection('History') ? (
          <>
            <SectionHeader
              title="Property Activity History"
              subtitle={`${timeline.length} event(s)`}
            />
            <View style={styles.card}>
              {timeline.length > 0 ? (
                timeline.slice(0, 10).map((ev) => (
                  <View key={ev.id} style={styles.timelineItem}>
                    <View style={styles.timelineDot} />
                    <View style={styles.rentalTextWrap}>
                      <Text style={styles.listItemTitle}>{ev.title}</Text>
                      {ev.description ? (
                        <Text style={styles.listItemMeta}>{ev.description}</Text>
                      ) : null}
                      <Text style={styles.timelineDate}>
                        {formatShortDate(ev.eventDate)}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyInlineText}>No activity recorded yet.</Text>
              )}
            </View>
          </>
        ) : null}

        {/* Property Actions */}
        <SectionHeader title="Property Actions" />
        <View style={styles.card}>
          <CustomButton
            title="Edit Property"
            variant="primary"
            leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.EDIT_PROPERTY, {
                propertyId: property.id,
                property,
              })
            }
            fullWidth
            style={styles.buttonGap}
          />

          <CustomButton
            title="Manage Flats"
            variant="secondary"
            leftIcon={<Ionicons name="layers-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.FLAT_MANAGEMENT, {
                propertyId: property.id,
                property,
              })
            }
            fullWidth
            style={styles.buttonGap}
          />

          <CustomButton
            title="Delete Property"
            variant="danger"
            leftIcon={<Ionicons name="trash-outline" size={18} color={COLORS.white} />}
            onPress={() => {
              setDeleteError('');
              setDeleteDialogVisible(true);
            }}
            fullWidth
          />
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={deleteDialogVisible}
        title="Delete Property?"
        description={`Are you sure you want to delete "${property.name}"? Properties with occupied flats, rental agreements, payments, maintenance, or expenses are protected and cannot be deleted. Unassigned vacant flats under this property will also be removed.`}
        cancelText="Cancel"
        confirmText="Delete Property"
        confirmVariant="danger"
        loading={deleting}
        onCancel={() => !deleting && setDeleteDialogVisible(false)}
        onConfirm={handleConfirmDelete}
      />

      {Boolean(docPendingDelete) ? (
        <ConfirmationDialog
          visible
          title="Remove Property Document?"
          description={`Remove "${docPendingDelete.title}" from this property's document vault?`}
          cancelText="Cancel"
          confirmText="Remove Document"
          confirmVariant="danger"
          loading={docActionBusy}
          onCancel={() => !docActionBusy && setDocPendingDelete(null)}
          onConfirm={handleConfirmDeleteDocument}
        />
      ) : null}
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
  noticeIcon: {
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
  heroCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.LG,
    ...SHADOWS.floating,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPhoto: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  heroTitle: {
    ...TYPOGRAPHY.mainHeading,
    color: COLORS.white,
    fontSize: 22,
    marginBottom: 2,
  },
  heroType: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryEmeraldSoft,
    fontWeight: '600',
    marginBottom: SPACING.MD,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  addressIcon: {
    marginRight: SPACING.XS + 2,
    marginTop: 2,
  },
  addressText: {
    ...TYPOGRAPHY.body,
    color: COLORS.surfaceAlt,
    fontSize: 13,
    lineHeight: 19,
    flex: 1,
  },
  galleryStrip: {
    marginTop: SPACING.MD,
  },
  galleryThumb: {
    width: 72,
    height: 52,
    borderRadius: RADIUS.small,
    marginRight: SPACING.SM,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  tabsRow: {
    gap: SPACING.XS + 2,
    paddingBottom: SPACING.MD,
  },
  tabPill: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  tabPillSelected: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  tabPillText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  tabPillTextSelected: {
    color: COLORS.white,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XL,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.divider,
    paddingVertical: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 26,
    backgroundColor: COLORS.border,
  },
  statLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  statValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 15,
    color: COLORS.primaryNavy,
  },
  occupiedValue: {
    color: COLORS.success,
  },
  vacantValue: {
    color: COLORS.warning,
  },
  reservedLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    marginBottom: SPACING.SM,
  },
  addressMetaGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
    paddingVertical: SPACING.MD,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.divider,
    marginBottom: SPACING.MD,
  },
  metaColumn: {
    flex: 1,
  },
  metaLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  metaValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
  rentalBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.secondaryEmeraldSoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.MD,
  },
  rentalTextWrap: {
    flex: 1,
  },
  rentalLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  rentalSubtext: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  rentalAmount: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 17,
    color: COLORS.primaryNavy,
  },
  amenitiesBlock: {
    marginTop: SPACING.MD,
  },
  amenitiesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.XS,
    marginTop: SPACING.XS,
  },
  amenityChip: {
    paddingHorizontal: SPACING.SM + 2,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavySoft,
  },
  amenityChipText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  descriptionBlock: {
    marginTop: SPACING.MD,
  },
  descriptionLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginBottom: 4,
    fontWeight: '600',
  },
  descriptionText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    lineHeight: 20,
  },
  groupBlock: {
    marginBottom: SPACING.MD,
  },
  groupTitle: {
    ...TYPOGRAPHY.label,
    fontSize: 11,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.XS,
  },
  flatMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: SPACING.SM,
  },
  listItemTitle: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primaryNavy,
  },
  listItemMeta: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginTop: 1,
  },
  emptyInlineText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    lineHeight: 18,
  },
  topButtonGap: {
    marginTop: SPACING.MD,
  },
  alertSubBox: {
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.SM + 2,
    marginBottom: SPACING.SM,
    gap: 4,
  },
  moveInBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
  },
  moveOutBannerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.warning,
    fontWeight: '600',
  },
  maintExpenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  maintExpenseAmount: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
    color: COLORS.primaryNavy,
  },
  maintItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: SPACING.SM,
  },
  maintItemTitle: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primaryText,
  },
  maintItemMeta: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
  },
  maintBtnGap: {
    marginTop: SPACING.MD,
  },
  expenseAmtText: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
    color: COLORS.error,
  },
  backupNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.SM + 2,
    marginBottom: SPACING.MD,
  },
  backupNoticeText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryNavy,
    flex: 1,
    lineHeight: 16,
  },
  inlineError: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    fontWeight: '600',
    marginBottom: SPACING.SM,
  },
  docComposerBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  docTypeChips: {
    gap: SPACING.XS,
    paddingBottom: SPACING.MD,
  },
  miniChip: {
    paddingHorizontal: SPACING.SM + 2,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  miniChipActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  miniChipText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  miniChipTextActive: {
    color: COLORS.white,
  },
  docActionBtns: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  halfBtn: {
    flex: 1,
  },
  docItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: SPACING.SM,
  },
  docButtonsInline: {
    flexDirection: 'row',
    gap: SPACING.XS,
  },
  docIconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.small,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docDeleteBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.small,
    backgroundColor: COLORS.errorSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyticsPeriodRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  periodPillBtn: {
    flex: 1,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
  },
  periodPillBtnActive: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  periodPillBtnText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  periodPillBtnTextActive: {
    color: COLORS.white,
  },
  analyticsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  analyticsBox: {
    width: '48%',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.divider,
    padding: SPACING.MD,
  },
  analyticsVal: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 15,
    color: COLORS.primaryNavy,
    marginTop: 2,
  },
  netIncomeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    gap: SPACING.MD,
  },
  netIncomeAmount: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 18,
    color: COLORS.primaryNavy,
  },
  depositLiabilityNote: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.secondaryText,
    marginTop: SPACING.SM,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: SPACING.SM,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: SPACING.SM,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondaryEmerald,
    marginTop: 5,
  },
  timelineDate: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
});
