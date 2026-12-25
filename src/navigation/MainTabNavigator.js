import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DashboardScreen from '../screens/DashboardScreen';
import PaymentsScreen from '../screens/PaymentsScreen';
import PropertiesScreen from '../screens/PropertiesScreen';
import ReportsScreen from '../screens/ReportsScreen';
import TenantsScreen from '../screens/TenantsScreen';
import { useAppTheme } from '../context/ThemeContext';
import { SPACING, TYPOGRAPHY } from '../styles/theme';
import { TAB_ROUTES } from './routes';

const Tab = createBottomTabNavigator();

const TAB_ICON_MAP = {
  [TAB_ROUTES.HOME]: 'home-outline',
  [TAB_ROUTES.PROPERTIES]: 'business-outline',
  [TAB_ROUTES.TENANTS]: 'people-outline',
  [TAB_ROUTES.PAYMENTS]: 'wallet-outline',
  [TAB_ROUTES.REPORTS]: 'bar-chart-outline',
};

/**
 * Primary 5-tab bottom navigator for RentRoost core landlord workflows.
 */
export default function MainTabNavigator() {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const bottomPadding = Math.max(insets.bottom, SPACING.SM);

  return (
    <Tab.Navigator
      initialRouteName={TAB_ROUTES.HOME}
      backBehavior="initialRoute"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.secondaryEmerald,
        tabBarInactiveTintColor: colors.secondaryText,
        tabBarStyle: {
          backgroundColor: colors.cardBg,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: SPACING.XS + 2,
          paddingBottom: bottomPadding,
          height: 58 + bottomPadding,
          elevation: 4,
        },
        tabBarItemStyle: {
          minHeight: 48,
          paddingVertical: 2,
        },
        tabBarLabelStyle: {
          ...TYPOGRAPHY.caption,
          fontSize: 11,
          fontWeight: '600',
          lineHeight: 14,
          marginBottom: 2,
        },
        tabBarIcon: ({ color, size }) => {
          const iconName = TAB_ICON_MAP[route.name] || 'ellipse-outline';
          return <Ionicons name={iconName} size={size || 22} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name={TAB_ROUTES.HOME}
        component={DashboardScreen}
        options={{ tabBarLabel: 'Home', tabBarAccessibilityLabel: 'Home tab' }}
      />
      <Tab.Screen
        name={TAB_ROUTES.PROPERTIES}
        component={PropertiesScreen}
        options={{ tabBarLabel: 'Properties', tabBarAccessibilityLabel: 'Properties tab' }}
      />
      <Tab.Screen
        name={TAB_ROUTES.TENANTS}
        component={TenantsScreen}
        options={{ tabBarLabel: 'Tenants', tabBarAccessibilityLabel: 'Tenants tab' }}
      />
      <Tab.Screen
        name={TAB_ROUTES.PAYMENTS}
        component={PaymentsScreen}
        options={{ tabBarLabel: 'Payments', tabBarAccessibilityLabel: 'Payments tab' }}
      />
      <Tab.Screen
        name={TAB_ROUTES.REPORTS}
        component={ReportsScreen}
        options={{ tabBarLabel: 'Reports', tabBarAccessibilityLabel: 'Reports tab' }}
      />
    </Tab.Navigator>
  );
}
