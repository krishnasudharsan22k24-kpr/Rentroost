import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ConfirmationDialog,
  CustomButton,
  Header,
} from '../components';
import { useAppTheme } from '../context/ThemeContext';
import { getComprehensiveFinancialReportData } from '../database';
import {
  createLocalBackup,
  pickAndValidateBackupFile,
  restoreFromBackupPayload,
  shareBackupFile,
} from '../services/backupService';
import { RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatShortDate } from '../utils/formatters';
import {
  exportAndShareFinancialCsv,
  generateFinancialReportPdf,
  shareOrOpenFinancialReportPdf,
} from '../utils/financialExport';

const EXPORT_SHORTCUTS = [
  { key: 'tenant_list', label: 'Tenant List (CSV)', variant: 'outlined' },
  { key: 'property_list', label: 'Property List (CSV)', variant: 'outlined' },
  { key: 'rent_collection', label: 'Rent Collection (CSV)', variant: 'outlined' },
  { key: 'outstanding_rent', label: 'Outstanding Rent (CSV)', variant: 'outlined' },
  { key: 'maintenance_expenses', label: 'Maintenance Expenses (CSV)', variant: 'outlined' },
];

/**
 * Backup, Restore, and Structured Data Export screen.
 */
export default function BackupRestoreScreen({ navigation }) {
  const { colors, refreshPreferences } = useAppTheme();

  const [busyAction, setBusyAction] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [lastBackup, setLastBackup] = useState(null);
  const [pendingRestore, setPendingRestore] = useState(null);
  const [restoreConfirmVisible, setRestoreConfirmVisible] = useState(false);

  const handleCreateBackup = async () => {
    setBusyAction('create_backup');
    setFeedback(null);
    try {
      const result = await createLocalBackup();
      setLastBackup(result);
      setFeedback({
        type: 'success',
        text: `Local backup created: ${result.fileName} (${result.manifest.properties} properties, ${result.manifest.tenants} tenants, ${result.manifest.payments} rent records).`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to create local JSON backup.',
      });
    } finally {
      setBusyAction('');
    }
  };

  const handleShareBackup = async () => {
    setBusyAction('share_backup');
    setFeedback(null);
    try {
      const target = lastBackup?.uri ? lastBackup : await createLocalBackup();
      setLastBackup(target);
      if (target.uri) {
        await shareBackupFile(target.uri, target.fileName);
        setFeedback({
          type: 'success',
          text: `Ready to share backup: ${target.fileName}`,
        });
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to share backup file.',
      });
    } finally {
      setBusyAction('');
    }
  };

  const handlePickRestoreFile = async () => {
    setBusyAction('pick_restore');
    setFeedback(null);
    try {
      const picked = await pickAndValidateBackupFile();
      if (picked.canceled) return;
      setPendingRestore(picked);
      setRestoreConfirmVisible(true);
    } catch (error) {
      setPendingRestore(null);
      setRestoreConfirmVisible(false);
      setFeedback({
        type: 'error',
        text: error?.message || 'Selected backup file is invalid. Existing records were not modified.',
      });
    } finally {
      setBusyAction('');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore?.payload) return;
    setBusyAction('apply_restore');
    try {
      const result = await restoreFromBackupPayload(pendingRestore.payload, {
        createSafetySnapshot: true,
      });
      await refreshPreferences();
      setRestoreConfirmVisible(false);
      setPendingRestore(null);

      const missingMsg =
        result.missingMediaCount > 0
          ? ` Note: ${result.missingMediaCount} attached photo/PDF path(s) were unavailable on this device; rent receipts can be regenerated from Receipt History.`
          : '';
      setFeedback({
        type: 'success',
        text: `Restore complete (${result.manifest.properties} properties, ${result.manifest.tenants} tenants, ${result.manifest.payments} rent records). Safety snapshot saved as ${result.safetyBackupFileName || 'local backup'}.${missingMsg}`,
      });
    } catch (error) {
      setRestoreConfirmVisible(false);
      setFeedback({
        type: 'error',
        text: `Restore aborted safely with zero changes: ${error?.message || 'Unknown error'}`,
      });
    } finally {
      setBusyAction('');
    }
  };

  const handleExportCsv = async (reportType) => {
    setBusyAction(`csv_${reportType}`);
    setFeedback(null);
    try {
      const reportData = await getComprehensiveFinancialReportData({
        period: 'THIS_YEAR',
      });
      const res = await exportAndShareFinancialCsv(reportData, reportType);
      setFeedback({
        type: 'success',
        text: `Exported ${res.fileName}`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to export CSV report.',
      });
    } finally {
      setBusyAction('');
    }
  };

  const handleExportFinancialPdf = async () => {
    setBusyAction('pdf_summary');
    setFeedback(null);
    try {
      const reportData = await getComprehensiveFinancialReportData({
        period: 'THIS_YEAR',
      });
      const pdf = await generateFinancialReportPdf(reportData);
      await shareOrOpenFinancialReportPdf(pdf.uri, { mode: 'share' });
      setFeedback({
        type: 'success',
        text: 'Financial Summary PDF generated and ready to share.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to generate PDF summary.',
      });
    } finally {
      setBusyAction('');
    }
  };

  const isBusy = Boolean(busyAction);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="Backup, Restore & Export"
        subtitle="Local JSON snapshots and CSV/PDF reports"
        onBackPress={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {feedback ? (
          <View
            style={[
              styles.feedbackBanner,
              {
                backgroundColor:
                  feedback.type === 'error'
                    ? colors.errorSoft
                    : colors.successSoft,
                borderColor:
                  feedback.type === 'error' ? colors.error : colors.success,
              },
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                {
                  color:
                    feedback.type === 'error' ? colors.error : colors.success,
                },
              ]}
            >
              {feedback.text}
            </Text>
          </View>
        ) : null}

        {/* BACKUP SECTION */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
            Create Full Database Backup (JSON)
          </Text>
          <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
            Exports all properties, flats, tenants, agreements, security deposits,
            rent records, payments, maintenance requests, expenses, landlord
            profile, and settings into a structured local JSON file.
          </Text>

          <View
            style={[
              styles.noteBox,
              {
                backgroundColor: colors.primaryNavySoft,
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons
              name="document-attach-outline"
              size={18}
              color={colors.secondaryEmerald}
              style={styles.noteIcon}
            />
            <Text style={[styles.noteText, { color: colors.primaryText }]}>
              Attached photos, agreement PDFs, and generated receipt PDFs remain
              saved by URI on this device and are not embedded in JSON backups.
              Receipt PDFs can be regenerated anytime after restore.
            </Text>
          </View>

          {lastBackup?.manifest ? (
            <View
              style={[
                styles.manifestBox,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.manifestTitle, { color: colors.primaryText }]}>
                Latest Backup: {lastBackup.fileName}
              </Text>
              <Text style={[styles.manifestDetail, { color: colors.secondaryText }]}>
                Properties: {lastBackup.manifest.properties} • Flats:{' '}
                {lastBackup.manifest.flats} • Tenants: {lastBackup.manifest.tenants}{' '}
                • Agreements: {lastBackup.manifest.agreements}
              </Text>
              <Text style={[styles.manifestDetail, { color: colors.secondaryText }]}>
                Payments: {lastBackup.manifest.payments} • Transactions:{' '}
                {lastBackup.manifest.paymentTransactions} • Maintenance:{' '}
                {lastBackup.manifest.maintenance}
              </Text>
            </View>
          ) : null}

          <View style={styles.row}>
            <CustomButton
              title={busyAction === 'create_backup' ? 'Creating...' : 'Create Backup'}
              variant="primary"
              onPress={handleCreateBackup}
              loading={busyAction === 'create_backup'}
              disabled={isBusy}
              style={styles.flexBtn}
            />
            <CustomButton
              title={busyAction === 'share_backup' ? 'Preparing...' : 'Share JSON'}
              variant="outlined"
              onPress={handleShareBackup}
              loading={busyAction === 'share_backup'}
              disabled={isBusy}
              style={styles.flexBtn}
            />
          </View>
        </View>

        {/* RESTORE SECTION */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
            Restore From Backup File
          </Text>
          <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
            Select a RentRoost JSON backup file from device storage. The file is
            validated before modifying any records, and a pre-restore safety
            snapshot is saved automatically first.
          </Text>

          <CustomButton
            title={
              busyAction === 'pick_restore'
                ? 'Validating Backup...'
                : 'Select JSON Backup to Restore'
            }
            variant="secondary"
            onPress={handlePickRestoreFile}
            loading={busyAction === 'pick_restore' || busyAction === 'apply_restore'}
            disabled={isBusy}
            fullWidth
          />
        </View>

        {/* DATA EXPORT SECTION (REUSING MODULE 18) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
            Structured Data Exports (CSV & PDF)
          </Text>
          <Text style={[styles.bodyText, { color: colors.secondaryText }]}>
            Export readable spreadsheets or printable financial summaries using
            your configured currency and date preferences.
          </Text>

          <CustomButton
            title={
              busyAction === 'pdf_summary'
                ? 'Generating PDF...'
                : 'Export Financial Summary (PDF)'
            }
            variant="primary"
            onPress={handleExportFinancialPdf}
            loading={busyAction === 'pdf_summary'}
            disabled={isBusy}
            fullWidth
            style={styles.pdfBtn}
          />

          <View style={styles.exportList}>
            {EXPORT_SHORTCUTS.map((item) => (
              <CustomButton
                key={item.key}
                title={
                  busyAction === `csv_${item.key}`
                    ? 'Exporting...'
                    : item.label
                }
                variant={item.variant}
                onPress={() => handleExportCsv(item.key)}
                loading={busyAction === `csv_${item.key}`}
                disabled={isBusy}
                fullWidth
              />
            ))}
          </View>
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={restoreConfirmVisible}
        title="Confirm Database Restore"
        description={
          pendingRestore?.manifest
            ? `File: ${pendingRestore.fileName}${pendingRestore.createdAt ? `\nCreated: ${formatShortDate(pendingRestore.createdAt.slice(0, 10))}` : ''}\nRecords: ${pendingRestore.manifest.properties} properties, ${pendingRestore.manifest.flats} flats, ${pendingRestore.manifest.tenants} tenants, ${pendingRestore.manifest.agreements} agreements, ${pendingRestore.manifest.payments} rent records, ${pendingRestore.manifest.maintenance} maintenance requests.\n\nA local safety backup of your current data will be saved before restoring.`
            : 'Restore selected JSON backup?'
        }
        cancelText="Cancel"
        confirmText="Restore Now"
        confirmVariant="primary"
        loading={busyAction === 'apply_restore'}
        disabled={busyAction === 'apply_restore'}
        onCancel={() => {
          setRestoreConfirmVisible(false);
          setPendingRestore(null);
        }}
        onConfirm={handleConfirmRestore}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: SPACING.LG, paddingBottom: SPACING.XXXL },
  feedbackBanner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  feedbackText: { ...TYPOGRAPHY.bodySecondary, fontWeight: '600', lineHeight: 20 },
  card: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.LG,
    marginBottom: SPACING.LG,
  },
  sectionTitle: { ...TYPOGRAPHY.cardTitle, marginBottom: SPACING.XS },
  bodyText: { ...TYPOGRAPHY.bodySecondary, marginBottom: SPACING.MD, lineHeight: 20 },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  noteIcon: { marginRight: SPACING.SM, marginTop: 2 },
  noteText: { ...TYPOGRAPHY.caption, flex: 1, lineHeight: 18 },
  manifestBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  manifestTitle: { ...TYPOGRAPHY.caption, fontWeight: '700', marginBottom: 4 },
  manifestDetail: { ...TYPOGRAPHY.caption, lineHeight: 18 },
  row: { flexDirection: 'row', gap: SPACING.MD },
  flexBtn: { flex: 1 },
  pdfBtn: { marginBottom: SPACING.MD },
  exportList: { gap: SPACING.SM },
});
