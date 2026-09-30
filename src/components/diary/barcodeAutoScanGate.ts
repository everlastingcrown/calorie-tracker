/** Keeps an iOS camera callback from reopening a lookup error for the same visible code. */
export function createBarcodeAutoScanGate() {
  let pending = false;
  let rejectedCode: string | null = null;

  return {
    accept(code: string) {
      if (pending || code === rejectedCode) return false;
      pending = true;
      return true;
    },
    reject(code: string) {
      rejectedCode = code;
      // Keep the camera paused until the user dismisses the popup.
    },
    dismiss() {
      pending = false;
    },
    reset() {
      pending = false;
      rejectedCode = null;
    },
  };
}
