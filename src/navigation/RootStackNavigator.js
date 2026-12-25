import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AboutScreen from '../screens/AboutScreen';
import AddAgreementScreen from '../screens/AddAgreementScreen';
import AddExpenseScreen from '../screens/AddExpenseScreen';
import AddFlatScreen from '../screens/AddFlatScreen';
import AddMaintenanceScreen from '../screens/AddMaintenanceScreen';
import AddPropertyScreen from '../screens/AddPropertyScreen';
import AddTenantScreen from '../screens/AddTenantScreen';
import AgreementDetailsScreen from '../screens/AgreementDetailsScreen';
import AgreementsScreen from '../screens/AgreementsScreen';
import AppearanceSettingsScreen from '../screens/AppearanceSettingsScreen';
import BackupRestoreScreen from '../screens/BackupRestoreScreen';
import BusinessInfoScreen from '../screens/BusinessInfoScreen';
import DepositDetailsScreen from '../screens/DepositDetailsScreen';
import DepositsScreen from '../screens/DepositsScreen';
import EditAgreementScreen from '../screens/EditAgreementScreen';
import EditFlatScreen from '../screens/EditFlatScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import EditPropertyScreen from '../screens/EditPropertyScreen';
import EditTenantScreen from '../screens/EditTenantScreen';
import ExpenseDetailsScreen from '../screens/ExpenseDetailsScreen';
import ExpensesScreen from '../screens/ExpensesScreen';
import FlatManagementScreen from '../screens/FlatManagementScreen';
import FlatSelectionScreen from '../screens/FlatSelectionScreen';
import LandlordProfileScreen from '../screens/LandlordProfileScreen';
import MaintenanceDetailsScreen from '../screens/MaintenanceDetailsScreen';
import MaintenanceHistoryScreen from '../screens/MaintenanceHistoryScreen';
import MaintenanceScreen from '../screens/MaintenanceScreen';
import NotificationHistoryScreen from '../screens/NotificationHistoryScreen';
import NotificationSettingsScreen from '../screens/NotificationSettingsScreen';
import PaymentDetailsScreen from '../screens/PaymentDetailsScreen';
import PaymentHistoryScreen from '../screens/PaymentHistoryScreen';
import PaymentSuccessScreen from '../screens/PaymentSuccessScreen';
import PropertyDetailsScreen from '../screens/PropertyDetailsScreen';
import PropertySelectionScreen from '../screens/PropertySelectionScreen';
import ReceiptDetailsScreen from '../screens/ReceiptDetailsScreen';
import ReceiptHistoryScreen from '../screens/ReceiptHistoryScreen';
import RecordPaymentScreen from '../screens/RecordPaymentScreen';
import RefundDepositScreen from '../screens/RefundDepositScreen';
import ServiceProvidersScreen from '../screens/ServiceProvidersScreen';
import SettingsScreen from '../screens/SettingsScreen';
import TenantDetailsScreen from '../screens/TenantDetailsScreen';
import { useAppTheme } from '../context/ThemeContext';
import MainTabNavigator from './MainTabNavigator';
import { STACK_ROUTES } from './routes';

const Stack = createNativeStackNavigator();

/**
 * Root native stack navigator hosting MainTabs and secondary workflow screens.
 */
export default function RootStackNavigator() {
  const { colors } = useAppTheme();

  return (
    <Stack.Navigator
      initialRouteName={STACK_ROUTES.MAIN_TABS}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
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
      <Stack.Screen name={STACK_ROUTES.EDIT_FLAT} component={EditFlatScreen} />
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
      <Stack.Screen
        name={STACK_ROUTES.RECORD_PAYMENT}
        component={RecordPaymentScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.PAYMENT_DETAILS}
        component={PaymentDetailsScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.PAYMENT_HISTORY}
        component={PaymentHistoryScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.PAYMENT_SUCCESS}
        component={PaymentSuccessScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.RECEIPT_HISTORY}
        component={ReceiptHistoryScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.RECEIPT_DETAILS}
        component={ReceiptDetailsScreen}
      />
      <Stack.Screen name={STACK_ROUTES.AGREEMENTS} component={AgreementsScreen} />
      <Stack.Screen
        name={STACK_ROUTES.ADD_AGREEMENT}
        component={AddAgreementScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.EDIT_AGREEMENT}
        component={EditAgreementScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.AGREEMENT_DETAILS}
        component={AgreementDetailsScreen}
      />
      <Stack.Screen name={STACK_ROUTES.DEPOSITS} component={DepositsScreen} />
      <Stack.Screen
        name={STACK_ROUTES.DEPOSIT_DETAILS}
        component={DepositDetailsScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.REFUND_DEPOSIT}
        component={RefundDepositScreen}
      />
      <Stack.Screen name={STACK_ROUTES.MAINTENANCE} component={MaintenanceScreen} />
      <Stack.Screen
        name={STACK_ROUTES.ADD_MAINTENANCE}
        component={AddMaintenanceScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.MAINTENANCE_DETAILS}
        component={MaintenanceDetailsScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.MAINTENANCE_HISTORY}
        component={MaintenanceHistoryScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.SERVICE_PROVIDERS}
        component={ServiceProvidersScreen}
      />
      <Stack.Screen name={STACK_ROUTES.EXPENSES} component={ExpensesScreen} />
      <Stack.Screen name={STACK_ROUTES.ADD_EXPENSE} component={AddExpenseScreen} />
      <Stack.Screen
        name={STACK_ROUTES.EXPENSE_DETAILS}
        component={ExpenseDetailsScreen}
      />
      <Stack.Screen name={STACK_ROUTES.SETTINGS} component={SettingsScreen} />
      <Stack.Screen
        name={STACK_ROUTES.NOTIFICATION_SETTINGS}
        component={NotificationSettingsScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.NOTIFICATION_HISTORY}
        component={NotificationHistoryScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.LANDLORD_PROFILE}
        component={LandlordProfileScreen}
      />
      <Stack.Screen name={STACK_ROUTES.EDIT_PROFILE} component={EditProfileScreen} />
      <Stack.Screen
        name={STACK_ROUTES.BUSINESS_INFO}
        component={BusinessInfoScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.APPEARANCE_SETTINGS}
        component={AppearanceSettingsScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.BACKUP_RESTORE}
        component={BackupRestoreScreen}
      />
      <Stack.Screen
        name={STACK_ROUTES.ABOUT_RENTROOST}
        component={AboutScreen}
      />
    </Stack.Navigator>
  );
}
