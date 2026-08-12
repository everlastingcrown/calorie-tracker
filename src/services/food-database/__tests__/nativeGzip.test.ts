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

  it('streams bounded native JSON chunks and closes the reader', async () => {
    const openFoodJsonStream = jest.fn(async () => undefined);
    const readFoodJsonChunk = jest
      .fn()
      .mockResolvedValueOnce({ foodsJson: '[{"id":"one"}]', done: false })
      .mockResolvedValueOnce({ foodsJson: '[{"id":"two"}]', done: true });
    const closeFoodJsonStream = jest.fn();
    jest.doMock('expo-modules-core', () => ({
      requireNativeModule: jest.fn(() => ({
        openFoodJsonStream,
        readFoodJsonChunk,
        closeFoodJsonStream,
      })),
    }));
    const { streamFoodJsonFileNative } = require('../nativeGzip') as typeof import('../nativeGzip');
    const chunks: (readonly unknown[])[] = [];

    for await (const chunk of streamFoodJsonFileNative('file:///cache/foods.json', 2_000)) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual([[{ id: 'one' }], [{ id: 'two' }]]);
    expect(openFoodJsonStream).toHaveBeenCalledWith('file:///cache/foods.json', expect.any(String));
    expect(readFoodJsonChunk).toHaveBeenCalledTimes(2);
    expect(closeFoodJsonStream).toHaveBeenCalledWith(expect.any(String));
  });
});
