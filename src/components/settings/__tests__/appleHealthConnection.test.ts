import { act, renderHook } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Alert, Platform } from 'react-native';
import {
  AppleHealthService,
  AppleHealthUnavailableError,
  AppleHealthEntitlementError,
} from '@/services/health/AppleHealthService';
import { connectAppleHealth } from '../appleHealthConnection';
import { useHealthPermissionDisclosure } from '../useHealthPermissionDisclosure';

jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn().mockResolvedValue(undefined) }));

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
const originalOS = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
});
afterEach(() => {
  jest.useRealTimers();
});
afterAll(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
  alert.mockRestore();
});

it('waits for native modal dismissal before authorizing and activating Apple Health', async () => {
  const requestAuthorization = jest.fn().mockResolvedValue(true);
  const service = new AppleHealthService(
    async () =>
      ({
        isHealthDataAvailable: () => true,
        requestAuthorization,
      }) as never
  );
  const activate = jest.fn().mockResolvedValue(undefined);
  const { result } = renderHook(useHealthPermissionDisclosure);
  let connection!: Promise<boolean>;
  await act(async () => {
    connection = connectAppleHealth(
      service,
      () => result.current.requestHealthPermissionConsent('apple_health'),
      activate
    );
  });
  await act(() => result.current.acceptHealthPermissionDisclosure());
  expect(result.current.healthDisclosureProvider).toBeNull();
  expect(requestAuthorization).not.toHaveBeenCalled();
  expect(activate).not.toHaveBeenCalled();
  await act(async () => {
    result.current.finishHealthPermissionDisclosure();
    await expect(connection).resolves.toBe(true);
  });
  expect(requestAuthorization).toHaveBeenCalledWith({
    toRead: [
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      'HKQuantityTypeIdentifierBasalEnergyBurned',
    ],
  });
  expect(activate).toHaveBeenCalledTimes(1);
});

it('cancel leaves Apple Health disconnected even after modal dismissal', async () => {
  const service = {
    isAvailable: jest.fn().mockResolvedValue(true),
    requestPermissions: jest.fn(),
  } as unknown as AppleHealthService;
  const activate = jest.fn();
  const { result } = renderHook(useHealthPermissionDisclosure);
  let connection!: Promise<boolean>;
  await act(async () => {
    connection = connectAppleHealth(
      service,
      () => result.current.requestHealthPermissionConsent('apple_health'),
      activate
    );
  });
  await act(async () => {
    result.current.dismissHealthPermissionDisclosure();
    result.current.finishHealthPermissionDisclosure();
    await expect(connection).resolves.toBe(false);
  });
  expect(service.requestPermissions).not.toHaveBeenCalled();
  expect(activate).not.toHaveBeenCalled();
});

it('continues Android consent immediately without waiting for Modal.onDismiss', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  const { result } = renderHook(useHealthPermissionDisclosure);
  let consent!: Promise<boolean>;
  act(() => {
    consent = result.current.requestHealthPermissionConsent('health_connect');
  });
  await act(() => result.current.acceptHealthPermissionDisclosure());
  await expect(consent).resolves.toBe(true);
});

it.each([
  [
    new AppleHealthUnavailableError(),
    'Apple Health is unavailable',
    /device that supports HealthKit/,
  ],
  [new AppleHealthEntitlementError(), 'Apple Health capability missing', /freshly signed/],
  [new Error('presentation failed'), 'Unable to connect Apple Health', /presentation failed/],
])('shows actionable authorization error %s', async (error, title, message) => {
  const service = {
    isAvailable: jest.fn().mockResolvedValue(true),
    requestPermissions: jest.fn().mockRejectedValue(error),
  } as unknown as AppleHealthService;
  const activate = jest.fn();
  await expect(connectAppleHealth(service, async () => true, activate)).resolves.toBe(false);
  expect(alert).toHaveBeenCalledWith(title, expect.stringMatching(message));
  expect(activate).not.toHaveBeenCalled();
});

it('shows instructions when authorization resolves false', async () => {
  const service = {
    isAvailable: jest.fn().mockResolvedValue(true),
    requestPermissions: jest.fn().mockResolvedValue(false),
  } as unknown as AppleHealthService;
  await expect(connectAppleHealth(service, async () => true, jest.fn())).resolves.toBe(false);
  expect(alert).toHaveBeenCalledWith(
    'Apple Health permission not granted',
    expect.stringContaining('Data Access & Devices')
  );
});

it('cancel during consent storage prevents a later authorization request', async () => {
  let save!: () => void;
  (SecureStore.setItemAsync as jest.Mock).mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        save = resolve;
      })
  );
  const { result } = renderHook(useHealthPermissionDisclosure);
  const authorized = jest.fn();
  let connection!: Promise<unknown>;
  let accepting!: Promise<void>;
  act(() => {
    connection = result.current.requestHealthPermissionConsent('apple_health').then((accepted) => {
      if (accepted) authorized();
    });
  });
  act(() => {
    accepting = result.current.acceptHealthPermissionDisclosure();
  });
  await act(async () => {
    result.current.dismissHealthPermissionDisclosure();
    save();
    await accepting;
    result.current.finishHealthPermissionDisclosure();
    await connection;
  });
  expect(authorized).not.toHaveBeenCalled();
});

it('coalesces repeated Continue taps while consent is being stored', async () => {
  const { result } = renderHook(useHealthPermissionDisclosure);
  act(() => {
    void result.current.requestHealthPermissionConsent('apple_health');
  });
  await act(async () => {
    await Promise.all([
      result.current.acceptHealthPermissionDisclosure(),
      result.current.acceptHealthPermissionDisclosure(),
    ]);
  });
  expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
});

it('checks availability before showing disclosure or recording consent', async () => {
  const requestConsent = jest.fn();
  const service = new AppleHealthService(
    async () =>
      ({
        isHealthDataAvailable: () => false,
        requestAuthorization: jest.fn(),
      }) as never
  );
  await expect(connectAppleHealth(service, requestConsent, jest.fn())).resolves.toBe(false);
  expect(requestConsent).not.toHaveBeenCalled();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledWith(
    'Apple Health is unavailable',
    expect.stringContaining('device that supports HealthKit')
  );
});

it('reports availability check errors without requesting consent', async () => {
  const requestConsent = jest.fn();
  const service = {
    isAvailable: jest.fn().mockRejectedValue(new Error('bridge failed')),
  } as unknown as AppleHealthService;
  await expect(connectAppleHealth(service, requestConsent, jest.fn())).resolves.toBe(false);
  expect(requestConsent).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledWith(
    'Unable to connect Apple Health',
    expect.stringContaining('bridge failed')
  );
});

it('times out missing native dismissal, ignores late events, and allows retry', async () => {
  jest.useFakeTimers();
  const { result } = renderHook(useHealthPermissionDisclosure);
  const service = {
    isAvailable: jest.fn().mockResolvedValue(true),
    requestPermissions: jest.fn().mockResolvedValue(true),
  } as unknown as AppleHealthService;
  const activate = jest.fn().mockResolvedValue(undefined);
  let connection!: Promise<boolean>;
  const connect = () =>
    connectAppleHealth(
      service,
      () => result.current.requestHealthPermissionConsent('apple_health'),
      activate
    );
  await act(async () => {
    connection = connect();
  });
  await act(() => result.current.acceptHealthPermissionDisclosure());
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  await expect(connection).resolves.toBe(false);
  expect(alert).toHaveBeenCalledWith(
    'Unable to open Apple Health',
    expect.stringContaining('try again')
  );
  act(() => result.current.finishHealthPermissionDisclosure());
  expect(service.requestPermissions).not.toHaveBeenCalled();
  await act(async () => {
    connection = connect();
  });
  await act(() => result.current.acceptHealthPermissionDisclosure());
  await act(async () => {
    result.current.finishHealthPermissionDisclosure();
    await expect(connection).resolves.toBe(true);
    jest.advanceTimersByTime(3000);
  });
  expect(service.requestPermissions).toHaveBeenCalledTimes(1);
  expect(activate).toHaveBeenCalledTimes(1);
  expect(alert).toHaveBeenCalledTimes(1);
});

it('clears the dismissal timeout and pending consent on unmount', async () => {
  jest.useFakeTimers();
  const { result, unmount } = renderHook(useHealthPermissionDisclosure);
  let consent!: Promise<boolean>;
  act(() => {
    consent = result.current.requestHealthPermissionConsent('apple_health');
  });
  await act(() => result.current.acceptHealthPermissionDisclosure());
  unmount();
  await expect(consent).resolves.toBe(false);
  act(() => jest.advanceTimersByTime(3000));
  expect(alert).not.toHaveBeenCalled();
});
