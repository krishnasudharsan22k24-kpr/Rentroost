import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { CustomButton, ErrorBoundary, LoadingIndicator } from './components';
import { APP_DISPLAY_NAME } from './constants/appConfig';
import { initializeDatabase } from './database';
import AppNavigator, { navigateFromNotification } from './navigation/AppNavigator';
import {
  configureNotificationRuntime,
  reconcileRentReminders,
  requestNotificationPermissions,
  syncNotificationInteraction,
} from './services/notificationService';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from './styles/theme';

configureNotificationRuntime();

/**
 * Root application component initializing rentroost.db before mounting navigation.
 */
export default function App() {
  const [dbState, setDbState] = useState({
    status: 'initializing',
    errorMessage: '',
  });

  const startDatabase = useCallback(async () => {
    setDbState({ status: 'initializing', errorMessage: '' });
    try {
      await initializeDatabase();
      setDbState({ status: 'ready', errorMessage: '' });
    } catch (error) {
      setDbState({
        status: 'error',
        errorMessage:
          error?.message || 'Unable to initialize local RentRoost storage.',
      });
    }
  }, []);

  useEffect(() => {
    startDatabase();
  }, [startDatabase]);

  useEffect(() => {
    if (dbState.status !== 'ready') {
      return undefined;
    }

    let active = true;

    const bootstrapNotifications = async () => {
      try {
        await requestNotificationPermissions();
        if (!active) return;

        await reconcileRentReminders();
        if (!active) return;

        if (typeof Notifications?.getLastNotificationResponseAsync === 'function') {
          const lastResponse = await Notifications.getLastNotificationResponseAsync();
          const data = lastResponse?.notification?.request?.content?.data;
          if (active && lastResponse && data) {
            await syncNotificationInteraction(lastResponse, { markRead: true });
            navigateFromNotification(data);
            if (typeof Notifications.clearLastNotificationResponseAsync === 'function') {
              await Notifications.clearLastNotificationResponseAsync();
            }
          }
        }
      } catch {
        // Keep app running cleanly if local notifications are restricted on device
      }
    };

    bootstrapNotifications();

    const receivedSub =
      typeof Notifications?.addNotificationReceivedListener === 'function'
        ? Notifications.addNotificationReceivedListener((notification) => {
            syncNotificationInteraction(notification, { markRead: false }).catch(() => {});
          })
        : null;

    const responseSub =
      typeof Notifications?.addNotificationResponseReceivedListener === 'function'
        ? Notifications.addNotificationResponseReceivedListener((response) => {
            const data = response?.notification?.request?.content?.data;
            syncNotificationInteraction(response, { markRead: true }).catch(() => {});
            if (data) {
              navigateFromNotification(data);
            }
          })
        : null;

    const appStateSub =
      typeof AppState?.addEventListener === 'function'
        ? AppState.addEventListener('change', (nextState) => {
            if (nextState === 'active') {
              reconcileRentReminders().catch(() => {});
            }
          })
        : null;

    return () => {
      active = false;
      receivedSub?.remove?.();
      responseSub?.remove?.();
      appStateSub?.remove?.();
    };
  }, [dbState.status]);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ErrorBoundary>
        <StatusBar style="dark" />

        {dbState.status === 'ready' ? (
          <AppNavigator />
        ) : dbState.status === 'error' ? (
          <View style={styles.centerScreen}>
            <View style={styles.errorCard}>
              <Text style={styles.eyebrow}>{APP_DISPLAY_NAME.toUpperCase()}</Text>
              <Text style={styles.title}>Database Initialization Failed</Text>
              <Text style={styles.message}>{dbState.errorMessage}</Text>
              <CustomButton
                title="Retry Initialization"
                variant="primary"
                onPress={startDatabase}
                fullWidth
              />
            </View>
          </View>
        ) : (
          <View style={styles.centerScreen}>
            <LoadingIndicator
              size="large"
              color={COLORS.primaryNavy}
              message="Preparing RentRoost local database..."
            />
          </View>
        )}
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centerScreen: {
    ...COMPONENT_STYLES.screenContainer,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XXL,
  },
  errorCard: {
    ...COMPONENT_STYLES.whiteCard,
    width: '100%',
    maxWidth: 380,
    padding: SPACING.XXL,
    borderRadius: RADIUS.container,
    alignItems: 'center',
  },
  eyebrow: {
    ...TYPOGRAPHY.label,
    color: COLORS.error,
    marginBottom: SPACING.XS,
  },
  title: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryNavy,
    marginBottom: SPACING.SM,
    textAlign: 'center',
  },
  message: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    marginBottom: SPACING.XL,
  },
});
