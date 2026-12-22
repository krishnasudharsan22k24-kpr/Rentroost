import PlaceholderScreen from './PlaceholderScreen';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';

/**
 * Placeholder Tenants tab screen with temporary navigation actions
 * to AddTenant and TenantDetails stack routes.
 */
export default function TenantsScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Tenants"
      subtitle="Residents & Deposits • Upcoming Milestone"
      description="Store tenant contact details, assigned flat numbers, move-in dates, security deposits (₹ INR), and KYC document records here."
      iconName="people-outline"
      routeName={TAB_ROUTES.TENANTS}
      actions={[
        {
          title: 'Add Tenant',
          variant: 'primary',
          onPress: () => navigation.navigate(STACK_ROUTES.ADD_TENANT),
        },
        {
          title: 'View Tenant Details',
          variant: 'outlined',
          onPress: () =>
            navigation.navigate(STACK_ROUTES.TENANT_DETAILS, {
              tenantId: 'sample-tenant-01',
              tenantName: 'Aarav Sharma',
            }),
        },
      ]}
    />
  );
}
