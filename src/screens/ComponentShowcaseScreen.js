import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ConfirmationDialog,
  CustomButton,
  CustomInput,
  DashboardCard,
  EmptyState,
  Header,
  LoadingIndicator,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

const ALL_STATUSES = [
  'Paid',
  'Pending',
  'Overdue',
  'Occupied',
  'Vacant',
  'Completed',
  'In Progress',
  'Active',
  'Inactive',
];

const EMPTY_PRESETS = [
  {
    iconName: 'business-outline',
    title: 'No properties found.',
    description: 'Add your first building or house to start organizing flats and rents.',
  },
  {
    iconName: 'people-outline',
    title: 'No tenants found.',
    description: 'Assign a tenant and rental agreement to any vacant flat.',
  },
  {
    iconName: 'receipt-outline',
    title: 'No payments available.',
    description: 'Monthly INR rent entries and digital receipts will appear here.',
  },
];

/**
 * Temporary Milestone 04 showcase screen allowing interactive verification
 * of all 10 reusable UI components.
 */
export default function ComponentShowcaseScreen({ onBack }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllMetrics, setShowAllMetrics] = useState(true);
  const [propertyName, setPropertyName] = useState('Sunrise Residency');
  const [monthlyRent, setMonthlyRent] = useState('18500');
  const [managerPin, setManagerPin] = useState('4820');
  const [leaseNotes, setLeaseNotes] = useState('Includes covered parking and water supply.');
  const [propertyError, setPropertyError] = useState('');
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [showLoaderPreview, setShowLoaderPreview] = useState(false);
  const [emptyPresetIndex, setEmptyPresetIndex] = useState(0);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState('');

  const timerIdsRef = useRef([]);

  useEffect(() => {
    return () => {
      timerIdsRef.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  const scheduleTimeout = (callback, delayMs) => {
    const id = setTimeout(callback, delayMs);
    timerIdsRef.current.push(id);
    return id;
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredStatuses = ALL_STATUSES.filter((status) =>
    status.toLowerCase().includes(normalizedQuery)
  );

  const handleResetAll = () => {
    setSearchQuery('');
    setShowAllMetrics(true);
    setPropertyName('Sunrise Residency');
    setMonthlyRent('18500');
    setManagerPin('4820');
    setLeaseNotes('Includes covered parking and water supply.');
    setPropertyError('');
    setSaveLoading(false);
    setSaveNotice('');
    setShowLoaderPreview(false);
    setEmptyPresetIndex(0);
    setDialogVisible(false);
    setDialogLoading(false);
    setFeedbackBanner('All showcase controls reset to defaults.');
  };

  const handleSimulateSave = () => {
    if (!propertyName.trim()) {
      setPropertyError('Property name is required.');
      setSaveNotice('');
      return;
    }
    setPropertyError('');
    setSaveLoading(true);
    setSaveNotice('');

    scheduleTimeout(() => {
      setSaveLoading(false);
      setSaveNotice(`Validated "${propertyName.trim()}" • ₹${monthlyRent || '0'}/mo`);
    }, 900);
  };

  const handleConfirmDelete = () => {
    setDialogLoading(true);
    scheduleTimeout(() => {
      setDialogLoading(false);
      setDialogVisible(false);
      setFeedbackBanner('ConfirmationDialog onConfirm callback executed.');
    }, 700);
  };

  const currentEmptyPreset = EMPTY_PRESETS[emptyPresetIndex];

  return (
    <View style={styles.screen}>
      <Header
        title="Component Showcase"
        subtitle="Milestone 04 • 10 Reusable Components"
        showBack
        onBackPress={onBack}
        rightAction={
          <TouchableOpacity
            style={styles.resetPill}
            onPress={handleResetAll}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Reset component showcase"
          >
            <Ionicons name="refresh-outline" size={16} color={COLORS.primaryNavy} />
            <Text style={styles.resetText}>Reset</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {feedbackBanner ? (
          <View style={styles.feedbackBanner}>
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={COLORS.success}
              style={styles.feedbackIcon}
            />
            <Text style={styles.feedbackText}>{feedbackBanner}</Text>
          </View>
        ) : null}

        {/* 10. SearchBar */}
        <SectionHeader
          title="Search & Filtering"
          subtitle="SearchBar + StatusBadge + EmptyState"
        />
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Filter statuses (e.g., Paid, Vacant, Overdue)..."
          style={styles.searchSpacing}
        />

        {/* 5. SectionHeader + 6. StatusBadge */}
        <View style={styles.card}>
          <SectionHeader
            title="Status Badges"
            subtitle={`${filteredStatuses.length} of ${ALL_STATUSES.length} shown`}
            actionLabel={searchQuery ? 'Clear' : undefined}
            onActionPress={searchQuery ? () => setSearchQuery('') : undefined}
          />
          {filteredStatuses.length > 0 ? (
            <View style={styles.badgeGrid}>
              {filteredStatuses.map((status) => (
                <StatusBadge key={status} status={status} />
              ))}
            </View>
          ) : (
            <EmptyState
              iconName="search"
              title="No matching statuses"
              description={`Nothing matched "${searchQuery}".`}
              actionLabel="Clear Search"
              onActionPress={() => setSearchQuery('')}
            />
          )}
        </View>

        {/* 3. DashboardCard */}
        <SectionHeader
          title="Dashboard Cards"
          subtitle="Portfolio & INR Rent Metrics"
          actionLabel={showAllMetrics ? 'Compact' : 'See All'}
          onActionPress={() => setShowAllMetrics((prev) => !prev)}
        />
        <View style={styles.metricsGrid}>
          <DashboardCard
            title="Total Properties"
            value="4"
            subtitle="14 total flats"
            iconName="business-outline"
            style={styles.halfCard}
            onPress={() => setFeedbackBanner('Tapped Total Properties DashboardCard.')}
          />
          <DashboardCard
            title="Total Tenants"
            value="12"
            subtitle="85.7% occupancy"
            iconName="people-outline"
            iconColor={COLORS.secondaryEmerald}
            iconBackgroundColor={COLORS.secondaryEmeraldSoft}
            style={styles.halfCard}
            onPress={() => setFeedbackBanner('Tapped Total Tenants DashboardCard.')}
          />
        </View>

        <DashboardCard
          title="Expected Rent (Monthly)"
          value="₹1,44,000"
          subtitle="12 active leases"
          iconName="wallet-outline"
          accentColor={COLORS.primaryNavy}
        />

        {showAllMetrics ? (
          <>
            <DashboardCard
              title="Collected Rent"
              value="₹1,26,000"
              subtitle="10 flats paid"
              iconName="cash-outline"
              iconColor={COLORS.success}
              iconBackgroundColor={COLORS.successSoft}
              trend="+8.4%"
              trendDirection="up"
              accentColor={COLORS.success}
            />
            <DashboardCard
              title="Pending Rent"
              value="₹18,000"
              subtitle="2 flats awaiting payment"
              iconName="time-outline"
              iconColor={COLORS.warning}
              iconBackgroundColor={COLORS.warningSoft}
              trend="2 due"
              trendDirection="down"
              accentColor={COLORS.warning}
            />
          </>
        ) : null}

        {/* 2. CustomInput */}
        <SectionHeader
          title="Form Inputs"
          subtitle="Validation, numeric, secure, multiline & disabled"
        />
        <View style={styles.card}>
          <CustomInput
            label="Property Name"
            required
            value={propertyName}
            onChangeText={(text) => {
              setPropertyName(text);
              if (propertyError && text.trim()) {
                setPropertyError('');
              }
            }}
            placeholder="e.g., Sunrise Residency"
            error={propertyError}
          />

          <CustomInput
            label="Monthly Rent (INR)"
            value={monthlyRent}
            onChangeText={setMonthlyRent}
            placeholder="e.g., 18500"
            keyboardType="numeric"
            helperText="Amounts are recorded in Indian Rupees (₹)."
          />

          <CustomInput
            label="Manager Passcode"
            value={managerPin}
            onChangeText={setManagerPin}
            placeholder="Enter 4-digit passcode"
            secureTextEntry
            keyboardType="number-pad"
            maxLength={6}
          />

          <CustomInput
            label="Lease Notes"
            value={leaseNotes}
            onChangeText={setLeaseNotes}
            placeholder="Enter lease conditions or utility details"
            multiline
            numberOfLines={3}
          />

          <CustomInput
            label="Default Currency (Disabled)"
            value="INR (₹)"
            disabled
            style={styles.lastInput}
          />
        </View>

        {/* 1. CustomButton */}
        <SectionHeader
          title="Action Buttons"
          subtitle="Primary, secondary, outlined, disabled & loading"
        />
        <View style={styles.card}>
          <CustomButton
            title={saveLoading ? 'Validating Input...' : 'Validate & Simulate Save'}
            variant="primary"
            loading={saveLoading}
            onPress={handleSimulateSave}
            fullWidth
            style={styles.buttonGap}
          />

          {saveNotice ? <Text style={styles.saveNotice}>{saveNotice}</Text> : null}

          <View style={styles.buttonPair}>
            <CustomButton
              title="Secondary"
              variant="secondary"
              onPress={() => setFeedbackBanner('Secondary CustomButton pressed.')}
              style={styles.flexButton}
            />
            <CustomButton
              title="Outlined"
              variant="outlined"
              onPress={() => setFeedbackBanner('Outlined CustomButton pressed.')}
              style={styles.flexButton}
            />
          </View>

          <CustomButton
            title="Disabled Button"
            variant="primary"
            disabled
            width="100%"
            style={styles.topGap}
          />
        </View>

        {/* 8. LoadingIndicator */}
        <SectionHeader
          title="Loading Indicator"
          subtitle="Configurable size & status message"
          actionLabel={showLoaderPreview ? 'Hide' : 'Show'}
          onActionPress={() => setShowLoaderPreview((prev) => !prev)}
        />
        <View style={styles.card}>
          {showLoaderPreview ? (
            <View style={styles.loaderRow}>
              <LoadingIndicator size="small" message="Small spinner" style={styles.halfCard} />
              <LoadingIndicator
                size="large"
                color={COLORS.secondaryEmerald}
                message="Syncing SQLite..."
                style={styles.halfCard}
              />
            </View>
          ) : (
            <LoadingIndicator
              size="large"
              message="Loading RentRoost ledger data..."
            />
          )}
        </View>

        {/* 7. EmptyState */}
        <SectionHeader
          title="Empty State Examples"
          subtitle={`Example ${emptyPresetIndex + 1} of ${EMPTY_PRESETS.length}`}
          actionLabel="Next Example"
          onActionPress={() =>
            setEmptyPresetIndex((prev) => (prev + 1) % EMPTY_PRESETS.length)
          }
        />
        <EmptyState
          iconName={currentEmptyPreset.iconName}
          title={currentEmptyPreset.title}
          description={currentEmptyPreset.description}
          actionLabel="Switch Empty State"
          onActionPress={() =>
            setEmptyPresetIndex((prev) => (prev + 1) % EMPTY_PRESETS.length)
          }
          style={styles.sectionGap}
        />

        {/* 9. ConfirmationDialog */}
        <SectionHeader
          title="Confirmation Dialog"
          subtitle="Modal guard before deleting records"
        />
        <View style={styles.card}>
          <Text style={styles.dialogExplain}>
            Used before permanently removing properties, tenants, or payment records.
          </Text>
          <CustomButton
            title="Open Delete Confirmation"
            variant="danger"
            leftIcon={<Ionicons name="trash-outline" size={18} color={COLORS.white} />}
            onPress={() => setDialogVisible(true)}
            fullWidth
          />
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={dialogVisible}
        title="Delete Sample Property?"
        description="This action permanently removes Sunrise Residency and its associated flat records."
        cancelText="Keep Property"
        confirmText="Delete Property"
        confirmVariant="danger"
        loading={dialogLoading}
        onCancel={() => setDialogVisible(false)}
        onConfirm={handleConfirmDelete}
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
  resetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS + 2,
    borderRadius: RADIUS.pill,
  },
  resetText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '700',
    marginLeft: SPACING.XS,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  feedbackIcon: {
    marginRight: SPACING.SM,
  },
  feedbackText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
    flex: 1,
  },
  searchSpacing: {
    marginBottom: SPACING.LG,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  halfCard: {
    flex: 1,
  },
  lastInput: {
    marginBottom: 0,
  },
  buttonGap: {
    marginBottom: SPACING.MD,
  },
  topGap: {
    marginTop: SPACING.MD,
  },
  buttonPair: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  flexButton: {
    flex: 1,
  },
  saveNotice: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
    marginBottom: SPACING.MD,
  },
  loaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sectionGap: {
    marginBottom: SPACING.XXL,
  },
  dialogExplain: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
});
