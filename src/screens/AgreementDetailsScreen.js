import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, SectionHeader, StatusBadge } from '../components';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';

const DEFAULT_PREVIEW_AGREEMENT = {
  agreementNumber: 'Agreement UI Preview',
  tenantName: 'Not loaded (SQLite pending)',
  propertyName: '—',
  flatNumber: '—',
  startDate: '',
  endDate: '',
  renewalDate: '',
  monthlyRent: 0,
  securityDeposit: 0,
  status: 'Active',
  document: null,
};

/**
 * Rental agreement details screen with PDF document selection via Expo Document Picker.
 */
export default function AgreementDetailsScreen({ navigation, route, agreement: propItem }) {
  const incoming = propItem || route?.params?.agreement;
  const isPrototypePreview =
    Boolean(route?.params?.isPrototypePreview) || !incoming;

  const agreement = {
    ...DEFAULT_PREVIEW_AGREEMENT,
    ...(incoming || {}),
  };

  const [attachedPdf, setAttachedPdf] = useState(agreement.document || null);
  const [pickerError, setPickerError] = useState('');

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSelectPdf = async () => {
    try {
      setPickerError('');
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (!result.canceled && Array.isArray(result.assets) && result.assets[0]) {
        setAttachedPdf(result.assets[0]);
      }
    } catch (error) {
      setPickerError(error?.message || 'Unable to pick PDF document.');
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Agreement Details"
        subtitle={agreement.agreementNumber}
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
              <Ionicons name="document-text-outline" size={22} color={COLORS.white} />
            </View>
            <StatusBadge status={agreement.status || 'Active'} size="sm" />
          </View>
          <Text style={styles.heroEyebrow}>AGREEMENT NUMBER</Text>
          <Text style={styles.heroTitle}>{agreement.agreementNumber}</Text>
          <Text style={styles.heroSubtitle}>
            {agreement.tenantName} • {agreement.propertyName} (Flat {agreement.flatNumber})
          </Text>
        </View>

        <SectionHeader title="Lease Terms & Financials" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Start Date</Text>
            <Text style={styles.value}>
              {agreement.startDate ? formatShortDate(agreement.startDate) : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>End Date</Text>
            <Text style={styles.value}>
              {agreement.endDate ? formatShortDate(agreement.endDate) : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Renewal Date</Text>
            <Text style={styles.value}>
              {agreement.renewalDate
                ? formatShortDate(agreement.renewalDate)
                : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Monthly Rent</Text>
            <Text style={[styles.value, styles.amountValue]}>
              {formatINR(agreement.monthlyRent)}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Security Deposit</Text>
            <Text style={[styles.value, styles.amountValue]}>
              {formatINR(agreement.securityDeposit)}
            </Text>
          </View>
        </View>

        <SectionHeader title="Agreement PDF Document" />
        <View style={styles.card}>
          <View style={styles.pdfRow}>
            <View style={styles.pdfIconBox}>
              <Ionicons name="attach-outline" size={20} color={COLORS.primaryNavy} />
            </View>
            <View style={styles.pdfInfo}>
              <Text style={styles.pdfTitle}>
                {attachedPdf?.name || 'No PDF attached yet'}
              </Text>
              <Text style={styles.pdfSubtitle}>
                {attachedPdf?.size
                  ? `${Math.max(1, Math.round(attachedPdf.size / 1024))} KB • Local PDF selected`
                  : 'Select an existing PDF agreement from device storage'}
              </Text>
            </View>
          </View>

          {pickerError ? <Text style={styles.errorText}>{pickerError}</Text> : null}

          <CustomButton
            title={attachedPdf ? 'Replace PDF Document' : 'Select PDF Document'}
            variant="primary"
            leftIcon={<Ionicons name="document-text-outline" size={18} color={COLORS.white} />}
            onPress={handleSelectPdf}
            fullWidth
          />
        </View>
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
  amountValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  pdfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.LG,
    gap: SPACING.MD,
  },
  pdfIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfInfo: {
    flex: 1,
  },
  pdfTitle: {
    ...TYPOGRAPHY.cardTitle,
    fontSize: 14,
  },
  pdfSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginBottom: SPACING.MD,
  },
});
