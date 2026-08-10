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
  return Boolean(module?.sha256File && module.decompressGzip);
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
