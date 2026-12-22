import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  COLORS,
  COMPONENT_STYLES,
  SPACING,
  TYPOGRAPHY,
} from '../styles/theme';

/**
 * Catches unexpected JavaScript render errors and offers a clean recovery action.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error) {
    if (__DEV__) {
      console.error('RentRoost ErrorBoundary caught an error:', error);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.eyebrow}>RENTROOST</Text>
            <Text style={styles.title}>Something went wrong</Text>
            <Text style={styles.message}>{this.state.errorMessage}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={this.handleReset}
              activeOpacity={0.85}
            >
              <Text style={styles.retryText}>Reload Screen</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    ...COMPONENT_STYLES.screenContainer,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XXL,
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    width: '100%',
    padding: SPACING.XXL,
    alignItems: 'center',
  },
  eyebrow: {
    ...TYPOGRAPHY.label,
    color: COLORS.error,
    marginBottom: SPACING.XS,
  },
  title: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryText,
    marginBottom: SPACING.SM,
    textAlign: 'center',
  },
  message: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    marginBottom: SPACING.LG,
  },
  retryButton: {
    ...COMPONENT_STYLES.primaryButton,
  },
  retryText: {
    ...COMPONENT_STYLES.primaryButtonText,
  },
});
