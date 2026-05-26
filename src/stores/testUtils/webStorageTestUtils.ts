export function installMockLocalStorage(): void {
  const storage = new Map<string, string>();

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      clear: jest.fn(() => storage.clear()),
      getItem: jest.fn((key: string) => storage.get(key) ?? null),
      removeItem: jest.fn((key: string) => {
        storage.delete(key);
      }),
      setItem: jest.fn((key: string, value: string) => {
        storage.set(key, value);
      }),
    },
  });
}
