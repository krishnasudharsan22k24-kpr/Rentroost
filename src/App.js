import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import ErrorBoundary from './components/ErrorBoundary';
import AppNavigator from './navigation/AppNavigator';

/**
 * Root application component hosting global wrappers and the navigation container.
 */
export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ErrorBoundary>
        <StatusBar style="dark" />
        <AppNavigator />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
