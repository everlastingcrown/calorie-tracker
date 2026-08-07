describe('native gzip decompression', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  afterEach(() => {
    jest.dontMock('react-native');
    jest.dontMock('expo-modules-core');
  });

  it('uses the Android native module and forwards cancellation', async () => {
    const decompressGzip = jest.fn(async () => ({
      uri: 'file:///cache/decompressed.json',
      byteLength: 123,
    }));
    const cancelGzipDecompression = jest.fn();
    jest.doMock('expo-modules-core', () => ({
      requireNativeModule: jest.fn(() => ({ decompressGzip, cancelGzipDecompression })),
    }));
    const { decompressGzipFileNative } = require('../nativeGzip') as typeof import('../nativeGzip');
    const controller = new AbortController();

    const pending = decompressGzipFileNative('file:///cache/input.json.gz', 300, controller.signal);
    controller.abort();

    await expect(pending).resolves.toEqual({
      uri: 'file:///cache/decompressed.json',
      byteLength: 123,
    });
    expect(decompressGzip).toHaveBeenCalledWith(
      'file:///cache/input.json.gz',
      300,
      expect.any(String)
    );
    expect(cancelGzipDecompression).toHaveBeenCalledWith(expect.any(String));
  });

  it('falls back when the module is unavailable at runtime', async () => {
    const requireNativeModule = jest.fn(() => {
      throw new Error('not linked');
    });
    jest.doMock('expo-modules-core', () => ({ requireNativeModule }));
    const { decompressGzipFileNative } = require('../nativeGzip') as typeof import('../nativeGzip');

    await expect(decompressGzipFileNative('file:///cache/input.json.gz', 300)).resolves.toBeNull();
    expect(requireNativeModule).toHaveBeenCalledWith('BrandedFoodDatabase');
  });
});
