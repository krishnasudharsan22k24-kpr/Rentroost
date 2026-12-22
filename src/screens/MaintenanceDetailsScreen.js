import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomButton,
  FilterChipRow,
  Header,
  SectionHeader,
  StatusBadge,
} from '../components';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';
import { MAINTENANCE_STATUSES } from '../utils/validators';

const DEFAULT_PREVIEW_MAINTENANCE = {
  title: 'Maintenance UI Preview',
  category: 'Plumbing',
  propertyName: 'Not loaded (SQLite pending)',
  flatNumber: '—',
  tenantName: 'Not assigned',
  requestDate: '',
  estimatedCost: 0,
  assignedPerson: 'Not assigned',
  description:
    'Saved maintenance request details and technician costs will load once SQLite is connected.',
  status: 'Pending',
};

/**
 * Maintenance request details with interactive status selection and Edit action.
 */
export default function MaintenanceDetailsScreen({
  navigation,
  route,
  maintenance: propItem,
}) {
  const incoming = propItem || route?.params?.maintenance;
  const isPrototypePreview =
    Boolean(route?.params?.isPrototypePreview) || !incoming;

  const request = {
    ...DEFAULT_PREVIEW_MAINTENANCE,
    ...(incoming || {}),
  };

  const [currentStatus, setCurrentStatus] = useState(request.status || 'Pending');

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Maintenance Details"
        subtitle={request.category || 'Service Request'}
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
              <Ionicons name="construct-outline" size={22} color={COLORS.white} />
            </View>
            <StatusBadge status={currentStatus} size="sm" />
          </View>
          <Text style={styles.heroCategory}>{request.category}</Text>
          <Text style={styles.heroTitle}>{request.title}</Text>
          <Text style={styles.heroSubtitle}>
            {request.propertyName} • Flat {request.flatNumber}
          </Text>
        </View>

        <SectionHeader title="Request Information" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Tenant</Text>
            <Text style={styles.value}>{request.tenantName || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Request Date</Text>
            <Text style={styles.value}>
              {request.requestDate ? formatShortDate(request.requestDate) : 'Not set'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Estimated Cost</Text>
            <Text style={[styles.value, styles.costValue]}>
              {formatINR(request.estimatedCost || 0)}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Assigned Person</Text>
            <Text style={styles.value}>{request.assignedPerson || 'Unassigned'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.descWrap}>
            <Text style={styles.label}>Description</Text>
            <Text style={styles.descText}>{request.description}</Text>
          </View>
        </View>

        <SectionHeader title="Update Status (UI Preview)" />
        <View style={styles.card}>
          <FilterChipRow
            options={MAINTENANCE_STATUSES}
            selectedValue={currentStatus}
            onSelect={setCurrentStatus}
            style={styles.statusRow}
          />

          <CustomButton
            title="Edit Maintenance Request"
            variant="primary"
            leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
            onPress={() =>
              navigation?.navigate(STACK_ROUTES.ADD_MAINTENANCE, {
                maintenance: { ...request, status: currentStatus },
              })
            }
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
  costValue: {
    ...TYPOGRAPHY.financialCompact,
    color: COLORS.primaryNavy,
  },
  descWrap: {
    paddingTop: SPACING.SM + 2,
  },
  descText: {
    ...TYPOGRAPHY.bodySecondary,
    marginTop: SPACING.XS,
  },
  statusRow: {
    marginBottom: SPACING.LG,
  },
});
