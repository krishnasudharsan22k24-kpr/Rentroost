import PlaceholderScreen from './PlaceholderScreen';
import { STACK_ROUTES } from '../navigation/routes';

/**
 * Placeholder stack screens for secondary flows introduced across upcoming milestones.
 */

export function TenantDetailsScreen({ navigation, route }) {
  const { tenantId = 'sample-tenant-01', tenantName = 'Sample Tenant' } =
    route?.params || {};

  return (
    <PlaceholderScreen
      title="Tenant Details"
      subtitle={tenantName}
      description="View tenant profile, assigned flat, security deposit balance, and payment history."
      iconName="people-outline"
      routeName={STACK_ROUTES.TENANT_DETAILS}
      showBack
      onBackPress={() => navigation.goBack()}
      metaItems={[
        { label: 'Tenant ID', value: String(tenantId) },
        { label: 'Tenant Name', value: String(tenantName) },
      ]}
      actions={[
        {
          title: 'Edit Tenant',
          variant: 'primary',
          onPress: () =>
            navigation.navigate(STACK_ROUTES.EDIT_TENANT, {
              tenantId,
              tenantName,
            }),
        },
      ]}
    />
  );
}

export function AddTenantScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Add Tenant"
      subtitle="New Tenant Onboarding"
      description="Register a new tenant with contact number, flat assignment, and INR security deposit."
      iconName="people-outline"
      routeName={STACK_ROUTES.ADD_TENANT}
      showBack
      onBackPress={() => navigation.goBack()}
    />
  );
}

export function EditTenantScreen({ navigation, route }) {
  const { tenantName = 'Sample Tenant' } = route?.params || {};

  return (
    <PlaceholderScreen
      title="Edit Tenant"
      subtitle={tenantName}
      description="Modify tenant phone details, flat assignment, or deposit information."
      iconName="people-outline"
      routeName={STACK_ROUTES.EDIT_TENANT}
      showBack
      onBackPress={() => navigation.goBack()}
    />
  );
}

export function AgreementsScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Rental Agreements"
      subtitle="Lease Tracking & Documents"
      description="Manage lease start/end dates, notice periods, monthly INR rent terms, and attached PDF agreements."
      iconName="document-text-outline"
      routeName={STACK_ROUTES.AGREEMENTS}
      showBack
      onBackPress={() => navigation.goBack()}
    />
  );
}

export function MaintenanceScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Maintenance"
      subtitle="Repairs & Service Requests"
      description="Log plumbing, electrical, and flat repair requests with INR cost tracking and completion status."
      iconName="construct-outline"
      routeName={STACK_ROUTES.MAINTENANCE}
      showBack
      onBackPress={() => navigation.goBack()}
    />
  );
}

export function SettingsScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Settings"
      subtitle="App Preferences & Landlord Profile"
      description="Configure landlord receipt header details, INR formatting preferences, and rent reminder schedules."
      iconName="settings-outline"
      routeName={STACK_ROUTES.SETTINGS}
      showBack
      onBackPress={() => navigation.goBack()}
    />
  );
}

export function PaymentDetailsScreen({ navigation, route }) {
  const {
    paymentId = 'RR-PAY-001',
    amount = '₹18,500',
    status = 'Paid',
  } = route?.params || {};

  return (
    <PlaceholderScreen
      title="Payment Details"
      subtitle={`Receipt ${paymentId}`}
      description="Inspect rent payment breakdown, payment mode, date paid, and digital receipt sharing options."
      iconName="wallet-outline"
      badgeStatus={status}
      badgeLabel={status}
      routeName={STACK_ROUTES.PAYMENT_DETAILS}
      showBack
      onBackPress={() => navigation.goBack()}
      metaItems={[
        { label: 'Receipt Reference', value: String(paymentId) },
        { label: 'Amount (INR)', value: String(amount) },
        { label: 'Status', value: String(status) },
      ]}
    />
  );
}
