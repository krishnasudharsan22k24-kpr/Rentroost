import PlaceholderScreen from './PlaceholderScreen';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';

/**
 * Placeholder Properties tab screen with temporary navigation actions
 * to AddProperty and PropertyDetails stack routes.
 */
export default function PropertiesScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Properties"
      subtitle="Buildings & Flats • Upcoming Milestone"
      description="Manage residential buildings, individual flats, occupancy status, and unit-level rent configurations from this section."
      iconName="business-outline"
      routeName={TAB_ROUTES.PROPERTIES}
      actions={[
        {
          title: 'Add Property',
          variant: 'primary',
          onPress: () => navigation.navigate(STACK_ROUTES.ADD_PROPERTY),
        },
        {
          title: 'View Property Details',
          variant: 'outlined',
          onPress: () =>
            navigation.navigate(STACK_ROUTES.PROPERTY_DETAILS, {
              propertyId: 'sample-prop-01',
              propertyName: 'Sunrise Residency',
            }),
        },
      ]}
    />
  );
}
