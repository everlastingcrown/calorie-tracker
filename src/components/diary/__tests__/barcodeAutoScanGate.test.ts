import { createBarcodeAutoScanGate } from '../barcodeAutoScanGate';

describe('iOS automated barcode scan gate', () => {
  it('holds a failed lookup until dismissal and ignores the same visible barcode afterward', () => {
    const gate = createBarcodeAutoScanGate();

    expect(gate.accept('123')).toBe(true);
    expect(gate.accept('123')).toBe(false);
    gate.reject('123');
    expect(gate.accept('456')).toBe(false);

    gate.dismiss();
    expect(gate.accept('123')).toBe(false);
    expect(gate.accept('456')).toBe(true);
  });

  it('allows a previously rejected barcode in a new scanner session', () => {
    const gate = createBarcodeAutoScanGate();
    gate.accept('123');
    gate.reject('123');
    gate.reset();
    expect(gate.accept('123')).toBe(true);
  });
});
