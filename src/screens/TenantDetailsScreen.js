import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  EmptyState,
  Header,
  SectionHeader,
  StatusBadge,
} from '../components';
import { getInitials } from '../components/TenantCard';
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

const DEFAULT_PREVIEW_TENANT = {
  id: 'ui-preview-tenant',
  fullName: 'Tenant Profile Preview',
  mobile: '—',
  email: 'Not recorded yet',
  emergencyContact: 'Not recorded yet',
  joiningDate: '',
  propertyName: 'Not assigned (SQLite pending)',
  flatNumber: '—',
  monthlyRent: 0,
  securityDeposit: 0,
  status: 'Active',
  paymentHistory: [],
  agreement: null,
};

/**
 * Full tenant profile screen displaying personal info, rental unit summary,
 * payment history, rental agreement, security deposit info, and actions.
 */
export default function TenantDetailsScreen({ navigation, route, tenant: propTenant }) {
  const incomingTenant = propTenant || route?.params?.tenant;
  const isPrototypePreview =
    Boolean(route?.params?.isPrototypePreview) || !incomingTenant;

  const tenant = {
    ...DEFAULT_PREVIEW_TENANT,
    ...(incomingTenant || {}),
  };

  const initials = getInitials(tenant.fullName);
  const paymentHistory = Array.isArray(tenant.paymentHistory)
    ? tenant.paymentHistory
    : [];
  const depositAmount = Number(tenant.securityDeposit) || 0;

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Tenant Details"
        subtitle={tenant.propertyName || 'Tenant Profile'}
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
              {tenant.joiningDate ? formatShortDate(tenant.joiningDate) : 'Not set'}
            </Text>
          </View>
        </View>

        {/* RENTAL INFORMATION */}
        <SectionHeader title="Rental Information" />
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Property</Text>
            <Text style={styles.detailValue}>{tenant.propertyName || '—'}</Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Flat Number</Text>
            <Text style={styles.detailValue}>
              {tenant.flatNumber && tenant.flatNumber !== '—'
                ? `Flat ${tenant.flatNumber}`
                : '—'}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Monthly Rent</Text>
            <Text style={[styles.detailValue, styles.amountValue]}>
              {formatINR(tenant.monthlyRent)}
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Security Deposit</Text>
            <Text style={[styles.detailValue, styles.amountValue]}>
              {formatINR(depositAmount)}
            </Text>
          </View>
        </View>

        {/* SECURITY DEPOSIT INFORMATION */}
        <SectionHeader title="Security Deposit" />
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
              <Text style={styles.depositTitle}>{formatINR(depositAmount)}</Text>
              <Text style={styles.depositCaption}>
                {depositAmount > 0
                  ? 'Refundable security deposit balance'
                  : 'No security deposit recorded yet'}
              </Text>
            </View>
            <StatusBadge
              status={depositAmount > 0 ? 'Paid' : 'Pending'}
              label={depositAmount > 0 ? 'Held' : 'Pending'}
              size="sm"
            />
          </View>
        </View>

        {/* RENTAL AGREEMENT */}
        <SectionHeader
          title="Rental Agreement"
          actionLabel="View Agreement"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.AGREEMENTS, { tenant })
          }
        />
        <View style={styles.card}>
          {tenant.agreement ? (
            <>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Lease Term</Text>
                <Text style={styles.detailValue}>
                  {formatShortDate(tenant.agreement.startDate)} –{' '}
                  {formatShortDate(tenant.agreement.endDate)}
                </Text>
              </View>
              <View style={styles.rowDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Agreement Status</Text>
                <StatusBadge
                  status={tenant.agreement.status || 'Active'}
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
                No rental agreement linked yet. Agreement records will load once SQLite
                modules are integrated.
              </Text>
            </View>
          )}
        </View>

        {/* PAYMENT HISTORY */}
        <SectionHeader
          title="Payment History"
          actionLabel="View Payments"
          onActionPress={() =>
            navigation?.navigate(STACK_ROUTES.MAIN_TABS, {
              screen: TAB_ROUTES.PAYMENTS,
            })
          }
        />
        {paymentHistory.length > 0 ? (
          <View style={styles.card}>
            {paymentHistory.map((item, idx) => (
              <View
                key={item.id || `pay-${idx}`}
                style={[
                  styles.paymentRow,
                  idx < paymentHistory.length - 1 ? styles.rowDivider : null,
                ]}
              >
                <View>
                  <Text style={styles.paymentMonth}>{item.monthLabel || 'Rent'}</Text>
                  <Text style={styles.paymentDate}>
                    {formatShortDate(item.paymentDate)}
                  </Text>
                </View>
                <View style={styles.paymentRight}>
                  <Text style={styles.amountValue}>{formatINR(item.amount)}</Text>
                  <StatusBadge status={item.status || 'Paid'} size="sm" />
                </View>
              </View>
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

        {/* ACTIONS */}
        <SectionHeader title="Tenant Actions" />
        <View style={styles.card}>
          <CustomButton
            title="Edit Tenant"
            variant="primary"
            leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.EDIT_TENANT, { tenant })
            }
            fullWidth
            style={styles.buttonGap}
          />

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
            onPress={() => navigation?.navigate(STACK_ROUTES.AGREEMENTS, { tenant })}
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
    paddingVertical: SPACING.SM + 2,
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
});
