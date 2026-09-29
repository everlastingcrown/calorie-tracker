import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { DevSettings, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface ErrorBoundaryProps {
  children: ReactNode;
  restartApp?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

function restartApp() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.assign('/');
    return;
  }

  DevSettings.reload();
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(error, errorInfo);
  }

  handleRestart = () => {
    (this.props.restartApp ?? restartApp)();
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.container} accessibilityRole="alert">
        <Text style={styles.title}>Something went wrong</Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={this.handleRestart}
          style={styles.restartButton}
        >
          <Text style={styles.restartButtonText}>Restart app</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  restartButton: {
    alignItems: 'center',
    backgroundColor: '#047857',
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 144,
    paddingHorizontal: 20,
  },
  restartButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    color: '#111827',
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 16,
    textAlign: 'center',
  },
});

export const errorBoundaryStyles = styles;
