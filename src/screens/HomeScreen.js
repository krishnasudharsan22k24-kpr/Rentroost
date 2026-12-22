import PlaceholderScreen from './PlaceholderScreen';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';

/**
 * Placeholder Home tab screen with temporary navigation actions
 * to stack routes (Agreements, Maintenance, Settings).
 */
export default function HomeScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Home"
      subtitle="Dashboard Overview • Upcoming Milestone"
      description="Your RentRoost landlord dashboard will summarize properties, occupancy, monthly INR collections, and upcoming rent reminders here."
      iconName="home-outline"
      routeName={TAB_ROUTES.HOME}
      actions={[
        {
          title: 'Open Agreements',
          variant: 'primary',
          onPress: () => navigation.navigate(STACK_ROUTES.AGREEMENTS),
        },
        {
          title: 'Open Maintenance',
          variant: 'secondary',
          onPress: () => navigation.navigate(STACK_ROUTES.MAINTENANCE),
        },
        {
          title: 'Open Settings',
          variant: 'outlined',
          onPress: () => navigation.navigate(STACK_ROUTES.SETTINGS),
        },
      ]}
    />
  );
}
