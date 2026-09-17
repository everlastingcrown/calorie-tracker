import fs from 'node:fs';
import path from 'node:path';

describe('scanBarcodeImage', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('returns non-empty barcode values from the native scanner', async () => {
    const scan = jest.fn().mockResolvedValue([{ data: '4088700110706' }, { data: '' }]);
    jest.doMock('expo-modules-core', () => ({
      requireNativeModule: jest.fn(() => ({ scan })),
    }));

    const { scanBarcodeImage } =
      require('../BarcodeImageScanner') as typeof import('../BarcodeImageScanner');

    await expect(scanBarcodeImage('file:///barcode.jpg')).resolves.toEqual(['4088700110706']);
    expect(scan).toHaveBeenCalledWith('file:///barcode.jpg');
  });

  it('reports when the native scanner is unavailable', async () => {
    jest.doMock('expo-modules-core', () => ({
      requireNativeModule: jest.fn(() => {
        throw new Error('missing');
      }),
    }));

    const { scanBarcodeImage } =
      require('../BarcodeImageScanner') as typeof import('../BarcodeImageScanner');

    await expect(scanBarcodeImage('file:///barcode.jpg')).rejects.toThrow(
      'Still-image barcode scanning is unavailable.'
    );
  });

  it('rejects an empty image URI before loading the native scanner', async () => {
    const requireNativeModule = jest.fn();
    jest.doMock('expo-modules-core', () => ({ requireNativeModule }));

    const { scanBarcodeImage } =
      require('../BarcodeImageScanner') as typeof import('../BarcodeImageScanner');

    await expect(scanBarcodeImage('  ')).rejects.toThrow('A local image is required.');
    expect(requireNativeModule).not.toHaveBeenCalled();
  });
});

describe('iOS barcode image scanner formats', () => {
  it('uses EAN-13 for UPC-A and a Core Graphics fallback', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'modules/barcode-image-scanner/ios/BarcodeImageScannerModule.swift'),
      'utf8'
    );

    expect(source).toMatch(/private let symbologies:[\s\S]*?\.ean13[,\s]/);
    expect(source).not.toMatch(/\.upca[,\s]/);
    expect(source).toContain('CGImageSourceCreateWithURL');
    expect(source).toContain('CGContext(');
    expect(source).not.toContain('UIGraphicsImageRenderer');
  });
});
