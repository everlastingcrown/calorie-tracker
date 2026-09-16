import { requireNativeModule } from 'expo-modules-core';

interface BarcodeImageResult {
  data: string;
}

interface BarcodeImageScannerNativeModule {
  scan(imageUri: string): Promise<BarcodeImageResult[]>;
}

let nativeModule: BarcodeImageScannerNativeModule | null | undefined;

function getNativeModule(): BarcodeImageScannerNativeModule {
  if (nativeModule) return nativeModule;
  if (nativeModule === null) throw new Error('Still-image barcode scanning is unavailable.');

  try {
    nativeModule = requireNativeModule<BarcodeImageScannerNativeModule>('BarcodeImageScanner');
    return nativeModule;
  } catch {
    nativeModule = null;
    throw new Error('Still-image barcode scanning is unavailable.');
  }
}

export async function scanBarcodeImage(imageUri: string): Promise<string[]> {
  if (!imageUri.trim()) throw new Error('A local image is required.');
  const results = await getNativeModule().scan(imageUri);
  return results.map((result) => result.data).filter((data) => data.trim().length > 0);
}
