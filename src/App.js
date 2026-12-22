import { StatusBar } from 'expo-status-bar';
import ErrorBoundary from './components/ErrorBoundary';
import WelcomeScreen from './screens/WelcomeScreen';

/**
 * Root application component hosting global wrappers and initial screen.
 */
export default function App() {
  return (
    <ErrorBoundary>
      <StatusBar style="dark" />
      <WelcomeScreen />
    </ErrorBoundary>
  );
}
