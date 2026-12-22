import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  DashboardCard,
  EmptyState,
  Header,
  SearchBar,
  SectionHeader,
  StatusBadge,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR } from '../utils/formatters';

/**
 * Security deposits overview displaying deposit totals, refunds,
 * remaining refundable balances, and navigation to RefundDeposit.
 */
export default function DepositsScreen({ navigation, route, deposits, summary }) {
  const [searchQuery, setSearchQuery] = useState('');

  const depositList = useMemo(() => {
    if (Array.isArray(deposits)) return deposits;
    if (Array.isArray(route?.params?.deposits)) return route.params.deposits;
    return [];
  }, [deposits, route?.params?.deposits]);

  const stats = summary || route?.params?.summary || {
    totalDeposits: 0,
    totalRefunded: 0,
    remainingBalance: 0,
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredDeposits = useMemo(() => {
    if (!normalizedQuery) return depositList;
    return depositList.filter((item) =>
      [item.tenantName, item.propertyName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(normalizedQuery))
    );
  }, [depositList, normalizedQuery]);

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const goToRefund = (depositRecord) => {
    navigation?.navigate(STACK_ROUTES.REFUND_DEPOSIT, {
      deposit: depositRecord || null,
      isPrototypePreview: !depositRecord,
    });
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Security Deposits"
        subtitle="Balances & Refund Tracking"
        showBack
        onBackPress={handleBack}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.statsGrid}>
          <DashboardCard
            title="Total Deposits"
            value={formatINR(stats.totalDeposits)}
            subtitle="Held across leases"
            iconName="shield-checkmark-outline"
            style={styles.gridCard}
          />
          <DashboardCard
            title="Total Refunded"
            value={formatINR(stats.totalRefunded)}
            subtitle="Returned to tenants"
            iconName="cash-outline"
            iconColor={COLORS.secondaryEmerald}
            iconBackgroundColor={COLORS.secondaryEmeraldSoft}
            style={styles.gridCard}
          />
        </View>

        <DashboardCard
          title="Remaining Deposit Balance"
          value={formatINR(stats.remainingBalance)}
          subtitle="Net refundable security deposits held"
          iconName="wallet-outline"
          accentColor={COLORS.primaryNavy}
        />

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search tenant or property..."
          style={styles.searchBar}
        />

        <SectionHeader
          title="Deposit Ledger"
          subtitle={`${filteredDeposits.length} ${
            filteredDeposits.length === 1 ? 'record' : 'records'
          }`}
          actionLabel="Process Refund"
          onActionPress={() => goToRefund(null)}
        />

        {filteredDeposits.length > 0 ? (
          filteredDeposits.map((item, idx) => {
            const depositAmt = Number(item.depositAmount) || 0;
            const refundAmt = Number(item.refundAmount) || 0;
            const remainingAmt =
              item.remainingAmount !== undefined
                ? Number(item.remainingAmount)
                : Math.max(0, depositAmt - refundAmt);

            return (
              <View key={item.id || `deposit-${idx}`} style={styles.depositCard}>
                <View style={styles.cardTop}>
                  <View style={styles.cardCopy}>
                    <Text style={styles.tenantName}>{item.tenantName}</Text>
                    <Text style={styles.propertyName}>{item.propertyName}</Text>
                  </View>
                  <StatusBadge
                    status={remainingAmt > 0 ? 'Active' : 'Completed'}
                    label={remainingAmt > 0 ? 'Held' : 'Refunded'}
                    size="sm"
                  />
                </View>

                <View style={styles.amountsRow}>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Deposit</Text>
                    <Text style={styles.amountValue}>{formatINR(depositAmt)}</Text>
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Refunded</Text>
                    <Text style={styles.amountValue}>{formatINR(refundAmt)}</Text>
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Remaining</Text>
                    <Text style={[styles.amountValue, styles.remainingValue]}>
                      {formatINR(remainingAmt)}
                    </Text>
                  </View>
                </View>

                <CustomButton
                  title="Refund Deposit"
                  variant="outlined"
                  onPress={() =>
                    goToRefund({
                      ...item,
                      remainingAmount: remainingAmt,
                    })
                  }
                  disabled={remainingAmt <= 0}
                  fullWidth
                  style={styles.refundBtn}
                />
              </View>
            );
          })
        ) : depositList.length === 0 ? (
          <>
            <EmptyState
              iconName="shield-checkmark-outline"
              title="No security deposits yet"
              description="Deposit balances and refund entries will appear here once SQLite tenant and deposit modules are integrated."
              actionLabel="Open Refund Form"
              onActionPress={() => goToRefund(null)}
              style={styles.emptyCard}
            />

            <View style={styles.prototypeCard}>
              <View style={styles.prototypeHeader}>
                <Text style={styles.prototypeTitle}>Pre-Database UI Preview</Text>
                <StatusBadge status="In Progress" label="UI Prototype" size="sm" />
              </View>
              <Text style={styles.prototypeBody}>
                Test the Refund Deposit form and remaining-balance cap validation
                before SQLite persistence.
              </Text>
              <CustomButton
                title="Preview Refund Deposit Form"
                variant="outlined"
                onPress={() => goToRefund(null)}
                fullWidth
              />
            </View>
          </>
        ) : (
          <EmptyState
            iconName="search"
            title="No matching deposits"
            description={`No deposit records matched "${searchQuery}".`}
            actionLabel="Clear Search"
            onActionPress={() => setSearchQuery('')}
          />
        )}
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
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  gridCard: {
    flex: 1,
  },
  searchBar: {
    marginBottom: SPACING.LG,
  },
  depositCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.MD,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  cardCopy: {
    flex: 1,
  },
  tenantName: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  propertyName: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: 2,
  },
  amountsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  amountCol: {
    flex: 1,
    alignItems: 'center',
  },
  amountLabel: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.secondaryText,
    marginBottom: 2,
  },
  amountValue: {
    ...TYPOGRAPHY.financialCompact,
    fontSize: 14,
    color: COLORS.primaryText,
  },
  remainingValue: {
    color: COLORS.primaryNavy,
  },
  refundBtn: {
    minHeight: 40,
  },
  emptyCard: {
    marginBottom: SPACING.LG,
  },
  prototypeCard: {
    ...COMPONENT_STYLES.whiteCard,
    backgroundColor: COLORS.surfaceAlt,
    marginBottom: SPACING.XXL,
  },
  prototypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  prototypeTitle: {
    ...TYPOGRAPHY.cardTitle,
    color: COLORS.primaryNavy,
  },
  prototypeBody: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
});
