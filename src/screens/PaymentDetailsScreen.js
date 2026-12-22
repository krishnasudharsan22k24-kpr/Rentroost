import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, SectionHeader, StatusBadge } from '../components';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';

const DEFAULT_PREVIEW_PAYMENT = {
  id: 'ui-preview-payment',
  tenantName: 'Payment UI Preview',
  propertyName: 'Not loaded (SQLite pending)',
  flatNumber: '—',
  billingMonth: '—',
  amount: 0,
  paymentDate: '',
  paymentMethod: '—',
  transactionRef: 'Not recorded yet',
  description:
    'Saved rent payment details and digital PDF receipts will load once SQLite and Expo Print are connected.',
  status: 'Pending',
};

/**
 * Payment breakdown screen with digital receipt section placeholder.
 */
export default function PaymentDetailsScreen({ navigation, route, payment: propPayment }) {
  const incomingPayment = propPayment || route?.params?.payment;
  const isPrototypePreview =
    Boolean(route?.params?.isPrototypePreview) || !incomingPayment;

  const payment = {
    ...DEFAULT_PREVIEW_PAYMENT,
    ...(incomingPayment || {}),
  };

  const [receiptPreviewVisible, setReceiptPreviewVisible] = useState(false);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Payment Details"
        subtitle={payment.billingMonth || 'Rent Payment'}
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
              <Ionicons name="wallet-outline" size={22} color={COLORS.white} />
            </View>
            <StatusBadge status={payment.status || 'Paid'} size="sm" />
          </View>
          <Text style={styles.heroLabel}>PAYMENT AMOUNT</Text>
          <Text style={styles.heroAmount}>{formatINR(payment.amount)}</Text>
          <Text style={styles.heroTenant}>{payment.tenantName}</Text>
        </View>

        <SectionHeader title="Transaction Information" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Tenant</Text>
            <Text style={styles.value}>{payment.tenantName}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Property &amp; Flat</Text>
            <Text style={styles.value}>
              {payment.propertyName} • Flat {payment.flatNumber}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Billing Month</Text>
            <Text style={styles.value}>{payment.billingMonth || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Payment Date</Text>
            <Text style={styles.value}>
              {payment.paymentDate ? formatShortDate(payment.paymentDate) : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Payment Method</Text>
            <Text style={styles.value}>{payment.paymentMethod || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Transaction Reference</Text>
            <Text style={styles.value}>{payment.transactionRef || '—'}</Text>
          </View>
          {payment.description ? (
            <>
              <View style={styles.divider} />
              <View style={styles.descWrap}>
                <Text style={styles.label}>Notes</Text>
                <Text style={styles.descText}>{payment.description}</Text>
              </View>
            </>
          ) : null}
        </View>

        <SectionHeader title="Digital Receipt" />
        <View style={styles.card}>
          <Text style={styles.receiptDescription}>
            Digital PDF rent receipts can be generated and shared with tenants once
            Expo Print and Expo Sharing are integrated in a later milestone.
          </Text>

          {receiptPreviewVisible ? (
            <View style={styles.receiptNotice}>
              <Ionicons
                name="receipt-outline"
                size={18}
                color={COLORS.primaryNavy}
                style={styles.noticeIcon}
              />
              <Text style={styles.noticeText}>
                Receipt interface ready (UI Prototype). PDF export will be enabled after
                SQLite payment integration.
              </Text>
            </View>
          ) : null}

          <CustomButton
            title={
              receiptPreviewVisible ? 'Hide Receipt Info' : 'Open Receipt Section'
            }
            variant="primary"
            leftIcon={<Ionicons name="receipt-outline" size={18} color={COLORS.white} />}
            onPress={() => setReceiptPreviewVisible((prev) => !prev)}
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
  heroLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 10,
    color: COLORS.secondaryEmeraldSoft,
  },
  heroAmount: {
    ...TYPOGRAPHY.financialHero,
    color: COLORS.white,
    marginVertical: SPACING.XS,
  },
  heroTenant: {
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
  descWrap: {
    paddingTop: SPACING.SM + 2,
  },
  descText: {
    ...TYPOGRAPHY.bodySecondary,
    marginTop: SPACING.XS,
  },
  receiptDescription: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
  receiptNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryNavySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  noticeIcon: {
    marginRight: SPACING.SM,
  },
  noticeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryNavy,
    fontWeight: '600',
    flex: 1,
  },
});
