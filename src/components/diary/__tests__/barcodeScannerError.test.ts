import { barcodeLookupFailure, barcodeScanFailure } from '../barcodeScannerError';

describe('barcode scanner errors', () => {
  it('directs users without a branded database to install one', () => {
    expect(barcodeLookupFailure(0)).toEqual({
      kind: 'no_database',
      title: 'Install a branded database',
      message:
        'Barcode scanning needs an installed branded food database. Install one to match packaged foods on this device.',
    });
  });

  it('explains that installed branded databases did not contain the barcode', () => {
    expect(barcodeLookupFailure(2)).toEqual({
      kind: 'not_found',
      title: 'Barcode not found',
      message:
        "This barcode wasn't found in any of your installed branded databases. Try again or search for the food by name.",
    });
  });

  it('preserves actionable scan failure details', () => {
    expect(barcodeScanFailure('No barcode was visible. Try again in brighter light.')).toEqual({
      kind: 'scan_error',
      title: 'Barcode scan failed',
      message: 'No barcode was visible. Try again in brighter light.',
    });
  });
});
