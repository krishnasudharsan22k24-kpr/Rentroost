import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import ErrorBoundary from './components/ErrorBoundary';
import ComponentShowcaseScreen from './screens/ComponentShowcaseScreen';
import WelcomeScreen from './screens/WelcomeScreen';

/**
 * Root application component hosting global wrappers and temporary showcase toggle.
 */
export default function App() {
  const [activeScreen, setActiveScreen] = useState('welcome');

  return (
    <ErrorBoundary>
      <StatusBar style="dark" />
      {activeScreen === 'showcase' ? (
        <ComponentShowcaseScreen onBack={() => setActiveScreen('welcome')} />
      ) : (
        <WelcomeScreen onOpenShowcase={() => setActiveScreen('showcase')} />
      )}
    </ErrorBoundary>
  );
}
