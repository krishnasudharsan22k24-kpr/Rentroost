import PlaceholderScreen from './PlaceholderScreen';
import { STACK_ROUTES, TAB_ROUTES } from '../navigation/routes';

/**
 * Placeholder Payments tab screen with temporary navigation action
 * to PaymentDetails stack route.
 */
export default function PaymentsScreen({ navigation }) {
  return (
    <PlaceholderScreen
      title="Payments"
      subtitle="Monthly Rent & Receipts • Upcoming Milestone"
      description="Track monthly rent dues in Indian Rupees (₹), mark payments received, generate PDF digital receipts, and send rent reminders."
      iconName="wallet-outline"
      routeName={TAB_ROUTES.PAYMENTS}
      actions={[
        {
          title: 'View Payment Details',
          variant: 'primary',
          onPress: () =>
            navigation.navigate(STACK_ROUTES.PAYMENT_DETAILS, {
              paymentId: 'RR-PAY-001',
              amount: '₹18,500',
              status: 'Paid',
            }),
        },
      ]}
    />
  );
}
