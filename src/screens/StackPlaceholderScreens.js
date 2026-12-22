import PlaceholderScreen from './PlaceholderScreen';
import { STACK_ROUTES } from '../navigation/routes';

/**
 * Placeholder stack screens for secondary flows introduced across upcoming milestones.
 */

export function PropertyDetailsScreen({ navigation, route }) {
  const { propertyId = 'sample-prop-01', propertyName = 'Sample Property' } =
    route?.params || {};

  return (
    <PlaceholderScreen
      title="Property Details"
      subtitle={propertyName}
      description="Inspect property address, total flats, occupancy summary, and unit rent rates."
      iconName="business-outline"
      routeName={STACK_ROUTES.PROPERTY_DETAILS}
      showBack
      onBackPress={() => navigation.goBack()}
      metaItems={[
        { label: 'Property ID', value: String(propertyId) },
        { label: 'Property Name', value: String(propertyName) },
      ]}
      actions={[
        {
          title: 'Edit Property',
          variant: 'primary',
          onPress: () =>
            navigation.navigate(STACK_ROUTES.EDIT_PROPERTY, {
              propertyId,
              propertyName,
            }),
        },
      ]}
    />
  );
}

export function AddPropertyScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Add Property"
      subtitle="New Building / Property"
      description="Create a new rental property record and define its address and flat units."
      iconName="business-outline"
      routeName={STACK_ROUTES.ADD_PROPERTY}
      showBack
      onBackPress={() => navigation.goBack()}
    />
  );
}

export function EditPropertyScreen({ navigation, route }) {
  const { propertyName = 'Sample Property' } = route?.params || {};

  return (
    <PlaceholderScreen
      title="Edit Property"
      subtitle={propertyName}
      description="Update existing building details, flat configurations, or ownership notes."
      iconName="business-outline"
      routeName={STACK_ROUTES.EDIT_PROPERTY}
      showBack
      onBackPress={() => navigation.goBack()}
    />
  );
}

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
