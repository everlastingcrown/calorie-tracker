export type BarcodeScannerPopup = {
  kind: 'no_database' | 'not_found' | 'scan_error';
  title: string;
  message: string;
};

export function barcodeLookupFailure(installedDatabaseCount: number): BarcodeScannerPopup {
  if (installedDatabaseCount === 0) {
    return {
      kind: 'no_database',
      title: 'Install a branded database',
      message:
        'Barcode scanning needs an installed branded food database. Install one to match packaged foods on this device.',
    };
  }

  return {
    kind: 'not_found',
    title: 'Barcode not found',
    message:
      "This barcode wasn't found in any of your installed branded databases. Try again or search for the food by name.",
  };
}

export function barcodeScanFailure(message: string): BarcodeScannerPopup {
  return { kind: 'scan_error', title: 'Barcode scan failed', message };
}
