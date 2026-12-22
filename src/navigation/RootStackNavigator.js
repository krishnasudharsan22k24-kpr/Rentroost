import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AddFlatScreen from '../screens/AddFlatScreen';
import AddPropertyScreen from '../screens/AddPropertyScreen';
import AddTenantScreen from '../screens/AddTenantScreen';
import EditPropertyScreen from '../screens/EditPropertyScreen';
import EditTenantScreen from '../screens/EditTenantScreen';
import FlatManagementScreen from '../screens/FlatManagementScreen';
import FlatSelectionScreen from '../screens/FlatSelectionScreen';
import PropertyDetailsScreen from '../screens/PropertyDetailsScreen';
import PropertySelectionScreen from '../screens/PropertySelectionScreen';
import {
  AgreementsScreen,
  MaintenanceScreen,
  PaymentDetailsScreen,
  SettingsScreen,
} from '../screens/StackPlaceholderScreens';
import TenantDetailsScreen from '../screens/TenantDetailsScreen';
import { COLORS } from '../styles/theme';
import MainTabNavigator from './MainTabNavigator';
import { STACK_ROUTES } from './routes';

const Stack = createNativeStackNavigator();

/**
 * Root native stack navigator hosting MainTabs and secondary workflow screens.
 */
export default function RootStackNavigator() {
  return (
    <Stack.Navigator
      initialRouteName={STACK_ROUTES.MAIN_TABS}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: COLORS.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name={STACK_ROUTES.MAIN_TABS} component={MainTabNavigator} />
      <Stack.Screen
        name={STACK_ROUTES.PROPERTY_DETAILS}
        component={PropertyDetailsScreen}
      />
      <Stack.Screen name={STACK_ROUTES.ADD_PROPERTY} component={AddPropertyScreen} />
      <Stack.Screen name={STACK_ROUTES.EDIT_PROPERTY} component={EditPropertyScreen} />
      <Stack.Screen
        name={STACK_ROUTES.FLAT_MANAGEMENT}
        component={FlatManagementScreen}
      />
      <Stack.Screen name={STACK_ROUTES.ADD_FLAT} component={AddFlatScreen} />
      <Stack.Screen
        name={STACK_ROUTES.TENANT_DETAILS}
        component={TenantDetailsScreen}
      />
      <Stack.Screen name={STACK_ROUTES.ADD_TENANT} component={AddTenantScreen} />
      <Stack.Screen name={STACK_ROUTES.EDIT_TENANT} component={EditTenantScreen} />
      <Stack.Screen
        name={STACK_ROUTES.PROPERTY_SELECTION}
        component={PropertySelectionScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.FLAT_SELECTION}
        component={FlatSelectionScreen}
      />
      <Stack.Screen name={STACK_ROUTES.AGREEMENTS} component={AgreementsScreen} />
      <Stack.Screen name={STACK_ROUTES.MAINTENANCE} component={MaintenanceScreen} />
      <Stack.Screen name={STACK_ROUTES.SETTINGS} component={SettingsScreen} />
      <Stack.Screen
        name={STACK_ROUTES.PAYMENT_DETAILS}
        component={PaymentDetailsScreen}
      />
    </Stack.Navigator>
  );
}
