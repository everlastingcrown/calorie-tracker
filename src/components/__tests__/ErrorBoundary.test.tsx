import React from 'react';
import { Text } from 'react-native';

import { ErrorBoundary } from '../ErrorBoundary';

function ThrowingChild(): React.JSX.Element {
  throw new Error('render failed');
}

describe('ErrorBoundary', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('renders children when no render error is thrown', () => {
    const child = <Text>Diary</Text>;
    const boundary = new ErrorBoundary({ children: child });

    expect(boundary.render()).toBe(child);
  });

  it('shows a friendly recovery screen and logs error details', () => {
    const boundary = new ErrorBoundary({ children: <ThrowingChild /> });
    boundary.state = ErrorBoundary.getDerivedStateFromError();
    boundary.componentDidCatch(new Error('render failed'), { componentStack: 'ThrowingChild' });

    const fallback = boundary.render() as React.ReactElement<{ children: React.ReactNode[] }>;
    const [title, restartButton] = fallback.props.children;

    expect((title as React.ReactElement<{ children: string }>).props.children).toBe(
      'Something went wrong'
    );
    expect(
      (
        (
          restartButton as React.ReactElement<{
            children: React.ReactElement<{ children: string }>;
          }>
        ).props.children as React.ReactElement<{ children: string }>
      ).props.children
    ).toBe('Restart app');
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('clears the error state and calls the restart action', () => {
    const restartApp = jest.fn();
    const boundary = new ErrorBoundary({ children: <ThrowingChild />, restartApp });
    boundary.state = { hasError: true };
    boundary.setState = jest.fn((nextState: { hasError: boolean }) => {
      boundary.state = nextState;
    });

    const fallback = boundary.render() as React.ReactElement<{ children: React.ReactNode[] }>;
    const restartButton = fallback.props.children[1] as React.ReactElement<{
      onPress: () => void;
    }>;

    restartButton.props.onPress();

    expect(boundary.state.hasError).toBe(false);
    expect(restartApp).toHaveBeenCalledTimes(1);
  });

  it('runs recovery before rendering children again', () => {
    const boundary = new ErrorBoundary({
      children: <Text>Diary</Text>,
      restartApp: () => expect(boundary.state.hasError).toBe(true),
    });
    boundary.state = { hasError: true };
    boundary.setState = jest.fn((nextState: { hasError: boolean }) => {
      boundary.state = nextState;
    });

    boundary.handleRestart();

    expect(boundary.state.hasError).toBe(false);
  });
});
