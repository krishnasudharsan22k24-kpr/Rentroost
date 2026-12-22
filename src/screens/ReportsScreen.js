import PlaceholderScreen from './PlaceholderScreen';
import { TAB_ROUTES } from '../navigation/routes';

/**
 * Placeholder Reports tab screen for upcoming financial analytics milestone.
 */
export default function ReportsScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Reports"
      subtitle="Financial Reports • Upcoming Milestone"
      description="Review monthly and annual INR rent collection summaries, pending balances, deposit registers, and maintenance expense breakdowns."
      iconName="bar-chart-outline"
      routeName={TAB_ROUTES.REPORTS}
      actions={[
        {
          title: 'Return to Home Tab',
          variant: 'outlined',
          onPress: () => navigation.navigate(TAB_ROUTES.HOME),
        },
      ]}
    />
  );
}
