import {
  DefaultTheme,
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { COLORS } from '../styles/theme';
import RootStackNavigator from './RootStackNavigator';
import { STACK_ROUTES } from './routes';

export const navigationRef = createNavigationContainerRef();
let pendingNotificationData = null;

function dispatchNotificationNavigation(data) {
  if (!data || !navigationRef.isReady()) return false;

  if (data.rentRecordId) {
    navigationRef.navigate(STACK_ROUTES.PAYMENT_DETAILS, {
      rentRecordId: data.rentRecordId,
    });
    return true;
  }

  if (data.tenantId) {
    navigationRef.navigate(STACK_ROUTES.TENANT_DETAILS, {
      tenantId: data.tenantId,
    });
    return true;
  }

  navigationRef.navigate(STACK_ROUTES.NOTIFICATION_HISTORY);
  return true;
}

/**
 * Navigates safely to the target rent/tenant screen when a local notification is tapped
 * in foreground, background, or cold-start launch states.
 */
export function navigateFromNotification(data) {
  if (!data) return false;
  if (navigationRef.isReady()) {
    pendingNotificationData = null;
    return dispatchNotificationNavigation(data);
  }
  pendingNotificationData = data;
  return false;
}

const RENTROOST_NAV_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: COLORS.secondaryEmerald,
    background: COLORS.background,
    card: COLORS.white,
    text: COLORS.primaryText,
    border: COLORS.border,
    notification: COLORS.error,
  },
};

/**
 * Top-level navigation container for the RentRoost application.
 * Keep exactly one NavigationContainer mounted in the entire app.
 */
export default function AppNavigator() {
  const handleContainerReady = () => {
    if (pendingNotificationData) {
      const nextData = pendingNotificationData;
      pendingNotificationData = null;
      dispatchNotificationNavigation(nextData);
    }
  };

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={handleContainerReady}
      theme={RENTROOST_NAV_THEME}
    >
      <RootStackNavigator />
    </NavigationContainer>
  );
}
