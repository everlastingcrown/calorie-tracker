import { requireNativeModule } from 'expo-modules-core';

interface NativeGzipResult {
  uri: string;
  byteLength: number;
}

interface BrandedFoodDatabaseNativeModule {
  decompressGzip(
    inputUri: string,
    maxOutputBytes: number,
    operationId: string
  ): Promise<NativeGzipResult>;
  cancelGzipDecompression(operationId: string): void;
  sha256File?: (inputUri: string) => Promise<string>;
  openFoodJsonStream?: (inputUri: string, operationId: string) => Promise<void>;
  readFoodJsonChunk?: (
    operationId: string,
    maxChunkSize: number
  ) => Promise<{ foodsJson: string; done: boolean }>;
  closeFoodJsonStream?: (operationId: string) => void;
}

export async function matchesSha256FileNative(
  inputUri: string,
  expectedSha256: string
): Promise<boolean | null> {
  const module = getNativeModule();
  if (!module?.sha256File) return null;
  return (await module.sha256File(inputUri)) === expectedSha256.toLowerCase();
}

let nativeModule: BrandedFoodDatabaseNativeModule | null | undefined;

function getNativeModule(): BrandedFoodDatabaseNativeModule | null {
  if (nativeModule !== undefined) return nativeModule;

  try {
    nativeModule = requireNativeModule<BrandedFoodDatabaseNativeModule>('BrandedFoodDatabase');
  } catch {
    nativeModule = null;
  }
  return nativeModule;
}

export function canProcessDatabaseFileNative(): boolean {
  const module = getNativeModule();
  return Boolean(
    module?.sha256File &&
    module.openFoodJsonStream &&
    module.readFoodJsonChunk &&
    module.closeFoodJsonStream
  );
}

export async function* streamFoodJsonFileNative(
  inputUri: string,
  maxChunkSize: number,
  signal?: AbortSignal
): AsyncGenerator<readonly unknown[]> {
  const module = getNativeModule();
  if (!module?.openFoodJsonStream || !module.readFoodJsonChunk || !module.closeFoodJsonStream) {
    throw new Error('Native database JSON parsing is unavailable.');
  }

  const operationId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const close = () => module.closeFoodJsonStream?.(operationId);
  signal?.addEventListener('abort', close, { once: true });
  try {
    await module.openFoodJsonStream(inputUri, operationId);
    while (true) {
      if (signal?.aborted) throw new Error('Database install cancelled.');
      const chunk = await module.readFoodJsonChunk(operationId, maxChunkSize);
      let foods: unknown;
      try {
        foods = JSON.parse(chunk.foodsJson) as unknown;
      } catch {
        throw new Error('Branded food database is invalid.');
      }
      if (!Array.isArray(foods)) throw new Error('Branded food database is invalid.');
      if (foods.length > 0) yield foods;
      if (chunk.done) return;
    }
  } finally {
    signal?.removeEventListener('abort', close);
    close();
  }
}

export async function decompressGzipFileNative(
  inputUri: string,
  maxOutputBytes: number,
  signal?: AbortSignal
): Promise<NativeGzipResult | null> {
  const module = getNativeModule();
  if (!module) return null;

  const operationId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const cancel = () => module.cancelGzipDecompression(operationId);
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();

  try {
    return await module.decompressGzip(inputUri, maxOutputBytes, operationId);
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
