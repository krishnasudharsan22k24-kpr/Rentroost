import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { COLORS } from '../styles/theme';
import RootStackNavigator from './RootStackNavigator';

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
  return (
    <NavigationContainer theme={RENTROOST_NAV_THEME}>
      <RootStackNavigator />
    </NavigationContainer>
  );
}
